import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';
import { hashPassword } from '../src/services/auth.service.js';

/**
 * Administration des comptes utilisateurs (permission users:manage) :
 * création, recherche, modification (email/rôles/statut), blocage avec
 * révocation immédiate des sessions, réinitialisation du mot de passe,
 * suppression logique et auto-protections.
 */
const app = createApp();
const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const password = 'MotDePasseTest!2026';
const resetPassword = 'NouveauMotDePasse!2026';

const adminEmail = `users-admin-${suffix}@reem.test`;
const targetEmail = `users-target-${suffix}@reem.test`;
const memberEmail = `users-member-${suffix}@reem.test`;

const userIds = [];
let adminAgent;
let adminId;
let targetId;
let targetAgent;

describe('Gestion des utilisateurs (admin)', () => {
  beforeAll(async () => {
    await prisma.$queryRaw`SELECT 1`;

    const role = await prisma.role.findUniqueOrThrow({ where: { key: 'SUPER_ADMIN' } });
    const admin = await prisma.user.create({
      data: {
        email: adminEmail,
        passwordHash: await hashPassword(password),
        status: 'ACTIVE',
        userRoles: { create: { roleId: role.id } },
      },
    });
    adminId = admin.id;
    userIds.push(admin.id);

    adminAgent = request.agent(app);
    const login = await adminAgent.post('/api/auth/login').send({ email: adminEmail, password });
    expect(login.status).toBe(200);
  });

  afterAll(async () => {
    if (userIds.length > 0) {
      await prisma.auditLog.deleteMany({ where: { actorId: { in: userIds } } });
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    }
    await prisma.$disconnect();
  });

  it('refuse l’accès à un utilisateur sans la permission', async () => {
    const member = await prisma.user.create({
      data: {
        email: memberEmail,
        passwordHash: await hashPassword(password),
        status: 'ACTIVE',
      },
    });
    userIds.push(member.id);
    const role = await prisma.role.findUniqueOrThrow({ where: { key: 'MEMBRE' } });
    await prisma.userRole.create({ data: { userId: member.id, roleId: role.id } });

    const agent = request.agent(app);
    await agent.post('/api/auth/login').send({ email: memberEmail, password });
    const response = await agent.get('/api/users');
    expect(response.status).toBe(403);
  });

  it('crée un compte avec dossier de membre et demande d’adhésion', async () => {
    const response = await adminAgent.post('/api/users').send({
      email: targetEmail,
      password,
      roles: ['MEMBRE'],
      createMember: true,
      member: {
        firstName: 'Sokhna',
        lastName: 'Ba',
        phone: '+221 77 999 88 77',
        level: 'TERMINALE',
        institution: 'Lycée technique',
        joinedYear: new Date().getFullYear(),
      },
    });

    expect(response.status).toBe(201);
    const { user } = response.body.data;
    targetId = user.id;
    userIds.push(user.id);
    expect(user.status).toBe('ACTIVE');
    expect(user.mustChangePassword).toBe(true);
    expect(user.member.status).toBe('PENDING');
    expect(user.roles.map((role) => role.key)).toContain('MEMBRE');

    const requests = await prisma.membershipRequest.count({ where: { memberId: user.member.id } });
    expect(requests).toBe(1);
  });

  it('refuse un email déjà utilisé et un rôle inconnu', async () => {
    const duplicate = await adminAgent.post('/api/users').send({
      email: targetEmail,
      password,
      roles: ['MEMBRE'],
    });
    expect(duplicate.status).toBe(409);

    const unknownRole = await adminAgent.post('/api/users').send({
      email: `users-x-${suffix}@reem.test`,
      password,
      roles: ['ROLE_INEXISTANT'],
    });
    expect(unknownRole.status).toBe(400);
    expect(unknownRole.body.error.code).toBe('UNKNOWN_ROLE');
  });

  it('retrouve l’utilisateur par recherche et peut le connecter', async () => {
    const list = await adminAgent.get(`/api/users?search=${encodeURIComponent(targetEmail)}`);
    expect(list.status).toBe(200);
    expect(list.body.data.some((user) => user.id === targetId)).toBe(true);

    targetAgent = request.agent(app);
    const login = await targetAgent.post('/api/auth/login').send({ email: targetEmail, password });
    expect(login.status).toBe(200);
    expect(login.body.data.user.mustChangePassword).toBe(true);
  });

  it('modifie les rôles puis bloque le compte (sessions révoquées immédiatement)', async () => {
    const patched = await adminAgent.patch(`/api/users/${targetId}`).send({ roles: ['ADMINISTRATEUR'] });
    expect(patched.status).toBe(200);
    expect(patched.body.data.user.roles.map((role) => role.key)).toContain('ADMINISTRATEUR');

    const blocked = await adminAgent.post(`/api/users/${targetId}/block`).send({ reason: 'Tests — suspension temporaire.' });
    expect(blocked.status).toBe(200);
    expect(blocked.body.data.user.status).toBe('SUSPENDED');

    // Session révoquée + compte suspendu : l'accès est refusé immédiatement.
    const me = await targetAgent.get('/api/auth/me');
    expect(me.status).toBe(403);
    expect(me.body.error.code).toBe('ACCOUNT_SUSPENDED');

    const login = await request(app).post('/api/auth/login').send({ email: targetEmail, password });
    expect(login.status).toBe(403);

    const unblocked = await adminAgent.post(`/api/users/${targetId}/unblock`).send({});
    expect(unblocked.status).toBe(200);
    expect(unblocked.body.data.user.status).toBe('ACTIVE');
  });

  it('réinitialise le mot de passe et ferme les sessions', async () => {
    const login = await targetAgent.post('/api/auth/login').send({ email: targetEmail, password });
    expect(login.status).toBe(200);

    const reset = await adminAgent.post(`/api/users/${targetId}/password`).send({ newPassword: resetPassword });
    expect(reset.status).toBe(200);

    const me = await targetAgent.get('/api/auth/me');
    expect(me.status).toBe(401);

    const oldLogin = await request(app).post('/api/auth/login').send({ email: targetEmail, password });
    expect(oldLogin.status).toBe(401);

    const newLogin = await request(app).post('/api/auth/login').send({ email: targetEmail, password: resetPassword });
    expect(newLogin.status).toBe(200);
    expect(newLogin.body.data.user.mustChangePassword).toBe(true);
  });

  it('interdit à l’administrateur d’agir sur son propre compte', async () => {
    const block = await adminAgent.post(`/api/users/${adminId}/block`).send({});
    expect(block.status).toBe(403);
    expect(block.body.error.code).toBe('SELF_ACTION_FORBIDDEN');

    const remove = await adminAgent.delete(`/api/users/${adminId}`);
    expect(remove.status).toBe(403);

    const patch = await adminAgent.patch(`/api/users/${adminId}`).send({ roles: ['MEMBRE'] });
    expect(patch.status).toBe(403);
  });

  it('supprime logiquement le compte (connexion impossible, absent des listes)', async () => {
    const removed = await adminAgent.delete(`/api/users/${targetId}`);
    expect(removed.status).toBe(200);
    expect(removed.body.data.deleted).toBe(true);

    const login = await request(app).post('/api/auth/login').send({ email: targetEmail, password: resetPassword });
    expect(login.status).toBe(401);

    const detail = await adminAgent.get(`/api/users/${targetId}`);
    expect(detail.status).toBe(404);

    const list = await adminAgent.get(`/api/users?search=${encodeURIComponent(targetEmail)}`);
    expect(list.body.data.some((user) => user.id === targetId)).toBe(false);
  });
});
