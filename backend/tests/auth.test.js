import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';

/**
 * Tests d'intégration de l'authentification.
 * Ils nécessitent la base configurée dans backend/.env (seed exécuté).
 */
const app = createApp();

const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const email = `auth-test-${suffix}@reem.test`;
const password = 'MotDePasseTest!2026';
const newPassword = 'NouveauMotDePasse!2026';

const registerPayload = {
  firstName: 'Aminata',
  lastName: 'Diop',
  email,
  phone: '+221 77 123 45 67',
  level: 'LICENCE_3',
  institution: 'Université Cheikh Anta Diop',
  fieldOfStudy: 'Informatique',
  academicYear: '2026-2027',
  locationType: 'DAKAR',
  city: 'Dakar',
  country: 'Sénégal',
  joinedYear: new Date().getFullYear(),
  password,
  acceptTerms: true,
};

const createdUserIds = [];

/** Session la plus récente (non révoquée) du compte de test. */
async function latestSession() {
  return prisma.session.findFirst({
    where: { userId: createdUserIds[0], revokedAt: null },
    orderBy: { createdAt: 'desc' },
  });
}

/** Vieillit l'horloge d'inactivité de la session (dernier usage il y a N minutes). */
async function ageLatestSession(minutesAgo) {
  const session = await latestSession();
  const agedLastUsedAt = new Date(Date.now() - minutesAgo * 60_000);
  await prisma.session.update({ where: { id: session.id }, data: { lastUsedAt: agedLastUsedAt } });
  return { id: session.id, lastUsedAt: agedLastUsedAt };
}

function refreshCookieFrom(response) {
  const cookies = response.headers['set-cookie'] ?? [];
  const cookie = cookies.find((value) => value.startsWith('reem_rt='));
  return cookie ? cookie.split(';')[0] : null;
}

function accessCookieFrom(response) {
  const cookies = response.headers['set-cookie'] ?? [];
  const cookie = cookies.find((value) => value.startsWith('reem_at='));
  return cookie ? cookie.split(';')[0] : null;
}

describe('Authentification', () => {
  beforeAll(async () => {
    await prisma.$queryRaw`SELECT 1`;
  });

  afterAll(async () => {
    if (createdUserIds.length > 0) {
      await prisma.auditLog.deleteMany({ where: { actorId: { in: createdUserIds } } });
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }
    await prisma.$disconnect();
  });

  it('refuse une inscription invalide avec un détail par champ', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .send({ ...registerPayload, email: 'auth-test-invalid@reem.test', password: 'court' });

    expect(response.status).toBe(422);
    expect(response.body.success).toBe(false);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    const fields = response.body.error.details.map((detail) => detail.field);
    expect(fields).toContain('password');
  });

  it('refuse une requête mutante venant d’une origine inconnue (CSRF)', async () => {
    const response = await request(app)
      .post('/api/auth/login')
      .set('Origin', 'https://attaquant.example')
      .send({ email, password });

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('CSRF_ORIGIN_FORBIDDEN');
  });

  it('inscrit un membre, ouvre une session et pose les cookies httpOnly', async () => {
    const agent = request.agent(app);
    const response = await agent.post('/api/auth/register').send(registerPayload);

    expect(response.status).toBe(201);
    expect(response.body.success).toBe(true);
    const { user } = response.body.data;
    createdUserIds.push(user.id);

    expect(user.email).toBe(email);
    expect(user.status).toBe('ACTIVE');
    expect(user.mustChangePassword).toBe(false);
    expect(user.member.status).toBe('PENDING');
    expect(user.member.memberNumber).toMatch(/^REEM-\d{4}-[A-Z2-9]{6}$/);
    expect(user.roles.map((role) => role.key)).toContain('MEMBRE');
    expect(user).not.toHaveProperty('passwordHash');

    const cookies = response.headers['set-cookie'] ?? [];
    const access = cookies.find((value) => value.startsWith('reem_at='));
    const refresh = cookies.find((value) => value.startsWith('reem_rt='));
    expect(access).toMatch(/HttpOnly/i);
    expect(access).toMatch(/SameSite=Lax/i);
    expect(refresh).toMatch(/HttpOnly/i);
    expect(refresh).toMatch(/Path=\/api\/auth/i);

    const me = await agent.get('/api/auth/me');
    expect(me.status).toBe(200);
    expect(me.body.data.user.email).toBe(email);
  });

  it('refuse une seconde inscription avec la même adresse', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .send({ ...registerPayload, phone: '+221 70 000 00 00' });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('EMAIL_ALREADY_USED');
  });

  it('refuse l’accès à /auth/me sans session', async () => {
    const response = await request(app).get('/api/auth/me');
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHORIZED');
  });

  it('refuse un mauvais mot de passe avec un message générique', async () => {
    const response = await request(app)
      .post('/api/auth/login')
      .send({ email, password: 'MauvaisMotDePasse!2026' });

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('INVALID_CREDENTIALS');
    expect(response.body.error.message).toBe('Adresse électronique ou mot de passe incorrect.');
  });

  it('connecte, rafraîchit avec rotation du jeton et déconnecte', async () => {
    const agent = request.agent(app);
    const login = await agent.post('/api/auth/login').send({ email, password });

    expect(login.status).toBe(200);
    expect(login.body.data.user.lastLoginAt).toBeTruthy();
    const oldRefresh = refreshCookieFrom(login);
    const oldAccess = accessCookieFrom(login);
    expect(oldRefresh).toBeTruthy();
    expect(oldAccess).toBeTruthy();

    const refreshed = await agent.post('/api/auth/refresh');
    expect(refreshed.status).toBe(200);
    expect(refreshed.body.data.user.email).toBe(email);

    // Un ancien refresh token rejoué est refusé (rotation).
    const replay = await request(app).post('/api/auth/refresh').set('Cookie', oldRefresh);
    expect(replay.status).toBe(401);
    expect(replay.body.error.code).toBe('SESSION_EXPIRED');

    const logout = await agent.post('/api/auth/logout');
    expect(logout.status).toBe(204);

    const meAfterLogout = await agent.get('/api/auth/me');
    expect(meAfterLogout.status).toBe(401);

    // Un jeton d'accès encore valide est refusé dès que la session est révoquée.
    const revokedAccess = await request(app).get('/api/auth/me').set('Cookie', oldAccess);
    expect(revokedAccess.status).toBe(401);
    expect(revokedAccess.body.error.code).toBe('SESSION_EXPIRED');
  });

  it('garde la session active quand l’utilisateur signale une activité', async () => {
    const agent = request.agent(app);
    const login = await agent.post('/api/auth/login').send({ email, password });
    expect(login.status).toBe(200);
    expect(login.body.data.session.idleTimeoutMinutes).toBe(15);

    // Encore sous le délai d'inactivité : le signal d'activité rouvre le délai.
    const aged = await ageLatestSession(14);
    const activity = await agent.post('/api/auth/activity');
    expect(activity.status).toBe(200);
    expect(activity.body.data.session.idleTimeoutMinutes).toBe(15);
    expect(activity.body.data.session.lastActivityAt).toBeTruthy();

    const session = await prisma.session.findUnique({ where: { id: aged.id } });
    expect(session.revokedAt).toBeNull();
    expect(session.lastUsedAt.getTime()).toBeGreaterThan(aged.lastUsedAt.getTime());

    const me = await agent.get('/api/auth/me');
    expect(me.status).toBe(200);
  });

  it('déconnecte après 15 minutes d’inactivité sur une requête authentifiée', async () => {
    const agent = request.agent(app);
    const login = await agent.post('/api/auth/login').send({ email, password });
    expect(login.status).toBe(200);

    const aged = await ageLatestSession(16);
    const me = await agent.get('/api/auth/me');
    expect(me.status).toBe(401);
    expect(me.body.error.code).toBe('SESSION_IDLE_TIMEOUT');

    // La session est révoquée : elle ne peut plus être relancée.
    const session = await prisma.session.findUnique({ where: { id: aged.id } });
    expect(session.revokedAt).toBeInstanceOf(Date);

    const refresh = await agent.post('/api/auth/refresh');
    expect(refresh.status).toBe(401);
  });

  it('refuse le renouvellement d’une session inactive depuis plus de 15 minutes', async () => {
    const agent = request.agent(app);
    const login = await agent.post('/api/auth/login').send({ email, password });
    expect(login.status).toBe(200);

    const aged = await ageLatestSession(16);
    const refresh = await agent.post('/api/auth/refresh');
    expect(refresh.status).toBe(401);
    expect(refresh.body.error.code).toBe('SESSION_IDLE_TIMEOUT');

    const session = await prisma.session.findUnique({ where: { id: aged.id } });
    expect(session.revokedAt).toBeInstanceOf(Date);

    const cookies = refresh.headers['set-cookie'] ?? [];
    expect(cookies.some((value) => /^reem_rt=;/.test(value))).toBe(true);
    expect(cookies.some((value) => /^reem_at=;/.test(value))).toBe(true);
  });

  it('change le mot de passe et invalide l’ancien', async () => {
    const agent = request.agent(app);
    await agent.post('/api/auth/login').send({ email, password });

    // Autre appareil connecté simultanément : sa session doit être révoquée.
    const otherDevice = request.agent(app);
    const otherLogin = await otherDevice.post('/api/auth/login').send({ email, password });
    expect(otherLogin.status).toBe(200);

    const wrong = await agent
      .post('/api/auth/change-password')
      .send({ currentPassword: 'MauvaisMotDePasse!2026', newPassword });
    expect(wrong.status).toBe(400);
    expect(wrong.body.error.code).toBe('INVALID_CURRENT_PASSWORD');

    const changed = await agent
      .post('/api/auth/change-password')
      .send({ currentPassword: password, newPassword });
    expect(changed.status).toBe(200);

    const otherSession = await otherDevice.get('/api/auth/me');
    expect(otherSession.status).toBe(401);
    expect(otherSession.body.error.code).toBe('SESSION_EXPIRED');

    await agent.post('/api/auth/logout');

    const oldLogin = await request(app).post('/api/auth/login').send({ email, password });
    expect(oldLogin.status).toBe(401);

    const newLogin = await request(app).post('/api/auth/login').send({ email, password: newPassword });
    expect(newLogin.status).toBe(200);
  });

  it('verrouille temporairement le compte après 5 échecs consécutifs', async () => {
    let lastStatus = 0;
    let lastBody;
    for (let attempt = 1; attempt <= 5; attempt += 1) {
      const response = await request(app)
        .post('/api/auth/login')
        .send({ email, password: 'MauvaisMotDePasse!2026' });
      lastStatus = response.status;
      lastBody = response.body;
    }

    expect(lastStatus).toBe(423);
    expect(lastBody.error.code).toBe('ACCOUNT_LOCKED');

    const locked = await prisma.user.findUnique({ where: { email }, select: { lockedUntil: true } });
    expect(locked.lockedUntil).toBeInstanceOf(Date);
    expect(locked.lockedUntil.getTime()).toBeGreaterThan(Date.now());

    // Même avec le bon mot de passe, le compte reste verrouillé.
    const goodPassword = await request(app).post('/api/auth/login').send({ email, password: newPassword });
    expect(goodPassword.status).toBe(423);
  });
});
