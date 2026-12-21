import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';
import { hashPassword } from '../src/services/auth.service.js';
import { resolveStoragePath } from '../src/utils/storage.js';

/**
 * Tests de non-régression sécurité :
 *   - réutilisation d'un ancien refresh token => session révoquée ;
 *   - mustChangePassword appliqué côté serveur ;
 *   - un administrateur non SUPER_ADMIN ne peut pas s'élever ;
 *   - traversée de chemin refusée pour le stockage privé.
 */
const app = createApp();
const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const password = 'MotDePasseTest!2026';

const userIds = [];
const roleIds = [];

function cookieFrom(response, name) {
  const cookies = response.headers['set-cookie'] ?? [];
  const cookie = cookies.find((value) => value.startsWith(`${name}=`));
  return cookie ? cookie.split(';')[0] : null;
}

describe('Sécurité', () => {
  beforeAll(async () => {
    await prisma.$queryRaw`SELECT 1`;
  });

  afterAll(async () => {
    if (userIds.length > 0) {
      await prisma.auditLog.deleteMany({ where: { actorId: { in: userIds } } });
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    }
    if (roleIds.length > 0) {
      await prisma.role.deleteMany({ where: { id: { in: roleIds } } });
    }
    await prisma.$disconnect();
  });

  it('révoque la session lorsque qu’un ancien refresh token est rejoué', async () => {
    const email = `sec-reuse-${suffix}@reem.test`;
    const agent = request.agent(app);
    const registration = await agent.post('/api/auth/register').send({
      firstName: 'Fatou',
      lastName: 'Sow',
      email,
      phone: '+221 77 222 33 44',
      level: 'LICENCE_3',
      locationType: 'DAKAR',
      joinedYear: new Date().getFullYear(),
      password,
      acceptTerms: true,
    });
    expect(registration.status).toBe(201);
    userIds.push(registration.body.data.user.id);

    const login = await agent.post('/api/auth/login').send({ email, password });
    expect(login.status).toBe(200);
    const firstRefresh = cookieFrom(login, 'reem_rt');
    expect(firstRefresh).toBeTruthy();

    const refreshed = await agent.post('/api/auth/refresh');
    expect(refreshed.status).toBe(200);
    const secondRefresh = cookieFrom(refreshed, 'reem_rt');
    expect(secondRefresh).toBeTruthy();

    // Rejeu de l'ancien jeton : refusé et la session est révoquée.
    const replay = await request(app).post('/api/auth/refresh').set('Cookie', firstRefresh);
    expect(replay.status).toBe(401);
    expect(replay.body.error.code).toBe('SESSION_EXPIRED');

    // Le jeton courant ne peut plus relancer la session compromise.
    const afterReuse = await request(app).post('/api/auth/refresh').set('Cookie', secondRefresh);
    expect(afterReuse.status).toBe(401);
    expect(afterReuse.body.error.code).toBe('SESSION_EXPIRED');
  });

  it('bloque les routes métier tant que le mot de passe doit être changé', async () => {
    const email = `sec-mustchange-${suffix}@reem.test`;
    const role = await prisma.role.findUniqueOrThrow({ where: { key: 'MEMBRE' } });
    const user = await prisma.user.create({
      data: {
        email,
        passwordHash: await hashPassword(password),
        status: 'ACTIVE',
        mustChangePassword: true,
        userRoles: { create: { roleId: role.id } },
      },
    });
    userIds.push(user.id);

    const agent = request.agent(app);
    const login = await agent.post('/api/auth/login').send({ email, password });
    expect(login.status).toBe(200);

    const blocked = await agent.get('/api/memberships/me');
    expect(blocked.status).toBe(403);
    expect(blocked.body.error.code).toBe('PASSWORD_CHANGE_REQUIRED');

    const changed = await agent.post('/api/auth/change-password').send({
      currentPassword: password,
      newPassword: 'NouveauMotDePasse!2026',
    });
    expect(changed.status).toBe(200);

    const me = await agent.get('/api/auth/me');
    expect(me.status).toBe(200);
    expect(me.body.data.user.mustChangePassword).toBe(false);
  });

  it('empêche un gestionnaire non SUPER_ADMIN de créer ou gérer un Super administrateur', async () => {
    const usersManage = await prisma.permission.findUniqueOrThrow({ where: { key: 'users:manage' } });
    const managerRole = await prisma.role.create({
      data: {
        key: `SEC_MGR_${suffix}`.slice(0, 50),
        label: 'Gestionnaire de test',
        permissions: { create: [{ permissionId: usersManage.id }] },
      },
    });
    roleIds.push(managerRole.id);

    const superRole = await prisma.role.findUniqueOrThrow({ where: { key: 'SUPER_ADMIN' } });
    const manager = await prisma.user.create({
      data: {
        email: `sec-manager-${suffix}@reem.test`,
        passwordHash: await hashPassword(password),
        status: 'ACTIVE',
        userRoles: { create: { roleId: managerRole.id } },
      },
    });
    const superTarget = await prisma.user.create({
      data: {
        email: `sec-super-target-${suffix}@reem.test`,
        passwordHash: await hashPassword(password),
        status: 'ACTIVE',
        userRoles: { create: { roleId: superRole.id } },
      },
    });
    userIds.push(manager.id, superTarget.id);

    const agent = request.agent(app);
    const login = await agent.post('/api/auth/login').send({
      email: manager.email,
      password,
    });
    expect(login.status).toBe(200);

    const escalate = await agent.post('/api/users').send({
      email: `sec-escalate-${suffix}@reem.test`,
      password,
      roles: ['SUPER_ADMIN'],
    });
    expect(escalate.status).toBe(403);
    expect(escalate.body.error.code).toBe('SUPER_ADMIN_REQUIRED');

    const blockSuper = await agent.post(`/api/users/${superTarget.id}/block`).send({});
    expect(blockSuper.status).toBe(403);
    expect(blockSuper.body.error.code).toBe('SUPER_ADMIN_REQUIRED');

    const resetSuper = await agent
      .post(`/api/users/${superTarget.id}/password`)
      .send({ newPassword: 'AutreMotDePasse!2026' });
    expect(resetSuper.status).toBe(403);
    expect(resetSuper.body.error.code).toBe('SUPER_ADMIN_REQUIRED');
  });

  it('refuse les chemins de stockage hors racine', () => {
    expect(() => resolveStoragePath('../secret.txt')).toThrow();
    expect(() => resolveStoragePath('members/../../secret.txt')).toThrow();
    expect(() => resolveStoragePath('/etc/passwd')).toThrow();
    expect(() => resolveStoragePath('members/a\0.jpg')).toThrow();
    expect(resolveStoragePath('members/abc/photo.jpg')).toContain('members');
  });
});
