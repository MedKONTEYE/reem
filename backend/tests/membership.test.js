import { promises as fs } from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import sharp from 'sharp';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';
import { hashPassword } from '../src/services/auth.service.js';

/**
 * Tests d'intégration adhésions & cartes de membre (base reem_test).
 * Le parcours couvre : inscription -> photo -> refus motivé -> nouvelle
 * demande -> validation -> carte JPG -> suspension/réactivation ->
 * réémission -> expiration -> renouvellement -> révocation.
 */
const app = createApp();
const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const password = 'MotDePasseTest!2026';

const adminEmail = `card-admin-${suffix}@reem.test`;
const memberEmail = `card-member-${suffix}@reem.test`;
const member2Email = `card-member2-${suffix}@reem.test`;

const userIds = [];
const memberIds = [];

let memberAgent;
let member2Agent;
let adminAgent;
let memberId;
let member2Id;
let requestId;

function registerPayload(email, overrides = {}) {
  return {
    firstName: 'Awa',
    lastName: 'Ndiaye',
    email,
    phone: '+221 77 555 01 02',
    level: 'MASTER_1',
    institution: 'Université Cheikh Anta Diop',
    fieldOfStudy: 'Informatique',
    academicYear: '2026-2027',
    locationType: 'DAKAR',
    city: 'Dakar',
    country: 'Sénégal',
    joinedYear: new Date().getFullYear(),
    password,
    acceptTerms: true,
    ...overrides,
  };
}

async function myMembership(agent) {
  const response = await agent.get('/api/memberships/me');
  expect(response.status).toBe(200);
  return response.body.data.membership;
}

describe('Adhésions et cartes de membre', () => {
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
    userIds.push(admin.id);

    adminAgent = request.agent(app);
    const login = await adminAgent.post('/api/auth/login').send({ email: adminEmail, password });
    expect(login.status).toBe(200);
  });

  afterAll(async () => {
    for (const id of memberIds) {
      await fs.rm(path.join(process.cwd(), 'uploads', 'members', id), { recursive: true, force: true }).catch(() => {});
    }
    if (userIds.length > 0) {
      await prisma.auditLog.deleteMany({ where: { actorId: { in: userIds } } });
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    }
    await prisma.$disconnect();
  });

  it('crée une demande en attente à l’inscription, sans carte', async () => {
    memberAgent = request.agent(app);
    const registered = await memberAgent.post('/api/auth/register').send(registerPayload(memberEmail));
    expect(registered.status).toBe(201);
    userIds.push(registered.body.data.user.id);
    memberId = registered.body.data.user.member.id;
    memberIds.push(memberId);

    const view = await myMembership(memberAgent);
    expect(view.member.status).toBe('PENDING');
    expect(view.currentCard).toBeNull();
    expect(view.requests).toHaveLength(1);
    expect(view.requests[0].status).toBe('PENDING');
    expect(view.requests[0].type).toBe('INITIAL');
    requestId = view.requests[0].id;

    const image = await memberAgent.get('/api/memberships/me/card/image');
    expect(image.status).toBe(404);
    expect(image.body.error.code).toBe('CARD_NOT_FOUND');
  });

  it('interdit au membre de valider sa propre demande', async () => {
    const response = await memberAgent.post(`/api/memberships/admin/requests/${requestId}/approve`).send({});
    expect(response.status).toBe(403);
  });

  it('accepte une photo, la recadre et la ressert en JPEG', async () => {
    const photo = await sharp({
      create: { width: 400, height: 300, channels: 3, background: { r: 18, g: 110, b: 70 } },
    }).jpeg().toBuffer();

    const upload = await memberAgent.post('/api/memberships/me/photo').attach('photo', photo, 'photo.jpg');
    expect(upload.status).toBe(200);
    expect(upload.body.data.membership.member.hasPhoto).toBe(true);

    const served = await memberAgent.get('/api/memberships/me/photo');
    expect(served.status).toBe(200);
    expect(served.headers['content-type']).toContain('image/jpeg');
    expect(served.body.length).toBeGreaterThan(0);
  });

  it('refuse une demande avec un motif transmis au membre', async () => {
    const list = await adminAgent.get('/api/memberships/admin/requests?status=PENDING');
    expect(list.status).toBe(200);
    expect(list.body.data.some((item) => item.id === requestId)).toBe(true);

    const rejected = await adminAgent
      .post(`/api/memberships/admin/requests/${requestId}/reject`)
      .send({ reason: 'Attestation de scolarité manquante dans le dossier.' });
    expect(rejected.status).toBe(200);

    const view = await myMembership(memberAgent);
    expect(view.member.status).toBe('REJECTED');
    expect(view.member.rejectionReason).toContain('Attestation');

    const notifications = await prisma.notification.findMany({
      where: { userId: view.member.userId, type: 'MEMBERSHIP_REJECTED' },
    });
    expect(notifications).toHaveLength(1);
  });

  it('valide une nouvelle demande et délivre une carte d’un an', async () => {
    const resubmitted = await memberAgent.post('/api/memberships/me/requests').send({});
    expect(resubmitted.status).toBe(201);
    const newRequestId = resubmitted.body.data.request.id;

    const approved = await adminAgent.post(`/api/memberships/admin/requests/${newRequestId}/approve`).send({});
    expect(approved.status).toBe(200);
    const { card } = approved.body.data;
    expect(card.status).toBe('VALID');
    expect(card.version).toBe(1);
    expect(card.cardNumber).toMatch(/^REEM-C-\d{4}-[A-Z2-9]{6}$/);

    const validityDays = (new Date(card.expiresAt) - new Date(card.issuedAt)) / 86_400_000;
    expect(validityDays).toBeGreaterThan(364);
    expect(validityDays).toBeLessThan(366);

    // Double validation refusée.
    const again = await adminAgent.post(`/api/memberships/admin/requests/${newRequestId}/approve`).send({});
    expect(again.status).toBe(409);
  });

  it('génère la carte en JPG', async () => {
    const view = await myMembership(memberAgent);
    expect(view.currentCardStatus).toBe('VALID');
    expect(view.currentCard.cardNumber).toMatch(/^REEM-C-\d{4}-/);
    expect(view.currentCard).not.toHaveProperty('verifyUrl');

    const image = await memberAgent.get('/api/memberships/me/card/image');
    expect(image.status).toBe(200);
    expect(image.headers['content-type']).toContain('image/jpeg');
    expect(image.headers['content-disposition']).toContain('.jpg');
    // Signature JPEG (FF D8 FF…)
    expect(image.body[0]).toBe(0xff);
    expect(image.body[1]).toBe(0xd8);
    expect(image.body[2]).toBe(0xff);
  });

  it('suspend puis réactive l’adhésion (carte synchronisée)', async () => {
    const suspended = await adminAgent
      .post(`/api/memberships/admin/members/${memberId}/suspend`)
      .send({ reason: 'Cotisation en retard, régularisation en cours.' });
    expect(suspended.status).toBe(200);
    expect(suspended.body.data.membership.currentCardStatus).toBe('SUSPENDED');

    const suspendedView = await myMembership(memberAgent);
    expect(suspendedView.member.status).toBe('SUSPENDED');
    expect(suspendedView.currentCardStatus).toBe('SUSPENDED');

    const reactivated = await adminAgent.post(`/api/memberships/admin/members/${memberId}/reactivate`).send({});
    expect(reactivated.status).toBe(200);
    expect(reactivated.body.data.membership.currentCardStatus).toBe('VALID');
  });

  it('réémet la carte : l’ancienne version est supplantée', async () => {
    const view = await myMembership(memberAgent);
    const oldCardId = view.currentCard.id;

    const reissued = await adminAgent.post(`/api/memberships/admin/cards/${oldCardId}/reissue`).send({});
    expect(reissued.status).toBe(200);
    expect(reissued.body.data.card.version).toBe(2);
    expect(reissued.body.data.card.status).toBe('VALID');

    const refreshed = await myMembership(memberAgent);
    expect(refreshed.currentCard.version).toBe(2);
    expect(refreshed.currentCardStatus).toBe('VALID');
    const oldCard = refreshed.memberships.flatMap((item) => item.cards).find((card) => card.id === oldCardId);
    expect(oldCard.status).toBe('REPLACED');
    expect(oldCard.supersededAt).toBeTruthy();
  });

  it('expire automatiquement puis renouvelle après validation admin', async () => {
    const past = new Date(Date.now() - 86_400_000);
    await prisma.membership.updateMany({ where: { memberId, status: 'ACTIVE' }, data: { expiresAt: past } });
    await prisma.membershipCard.updateMany({ where: { memberId, supersededAt: null }, data: { expiresAt: past } });

    const expired = await myMembership(memberAgent);
    expect(expired.member.status).toBe('EXPIRED');
    expect(expired.currentCardStatus).toBe('EXPIRED');

    const renewal = await memberAgent.post('/api/memberships/me/renewals').send({});
    expect(renewal.status).toBe(201);

    const duplicate = await memberAgent.post('/api/memberships/me/renewals').send({});
    expect(duplicate.status).toBe(409);

    const renewals = await adminAgent.get('/api/memberships/admin/renewals?status=PENDING');
    expect(renewals.body.data.some((item) => item.member.id === memberId)).toBe(true);
    const renewalId = renewals.body.data.find((item) => item.member.id === memberId).id;

    const badDecision = await adminAgent.post(`/api/memberships/admin/renewals/${renewalId}/decide`).send({ action: 'REJECT' });
    expect(badDecision.status).toBe(422);

    const approved = await adminAgent.post(`/api/memberships/admin/renewals/${renewalId}/decide`).send({ action: 'APPROVE' });
    expect(approved.status).toBe(200);

    const renewed = await myMembership(memberAgent);
    expect(renewed.member.status).toBe('ACTIVE');
    expect(renewed.currentCardStatus).toBe('VALID');
    expect(renewed.currentCard.version).toBe(1);
    // L’ancienne adhésion expirée est conservée dans l’historique.
    expect(renewed.memberships).toHaveLength(2);
    expect(renewed.memberships.some((item) => item.status === 'EXPIRED')).toBe(true);
  });

  it('révoque une carte', async () => {
    const view = await myMembership(memberAgent);

    const revoked = await adminAgent
      .post(`/api/memberships/admin/cards/${view.currentCard.id}/revoke`)
      .send({ reason: 'Carte déclarée perdue par le membre.' });
    expect(revoked.status).toBe(200);

    const after = await myMembership(memberAgent);
    expect(after.currentCardStatus).toBe('REVOKED');
  });

  it('révoque l’adhésion complète d’un second membre', async () => {
    member2Agent = request.agent(app);
    const registered = await member2Agent
      .post('/api/auth/register')
      .send(registerPayload(member2Email, { firstName: 'Moussa', lastName: 'Fall', phone: '+221 76 111 22 33' }));
    expect(registered.status).toBe(201);
    userIds.push(registered.body.data.user.id);
    member2Id = registered.body.data.user.member.id;
    memberIds.push(member2Id);

    const view = await myMembership(member2Agent);
    const approved = await adminAgent.post(`/api/memberships/admin/requests/${view.requests[0].id}/approve`).send({});
    expect(approved.status).toBe(200);

    const revoked = await adminAgent
      .post(`/api/memberships/admin/members/${member2Id}/revoke`)
      .send({ reason: 'Décision du bureau après examen du dossier.' });
    expect(revoked.status).toBe(200);

    const after = await myMembership(member2Agent);
    expect(after.member.status).toBe('REVOKED');
    expect(after.currentCardStatus).toBe('REVOKED');

    // Recherche admin par nom sur les cartes délivrées.
    const cards = await adminAgent.get('/api/memberships/admin/cards?search=Fall');
    expect(cards.status).toBe(200);
    expect(cards.body.data.some((card) => card.member.id === member2Id)).toBe(true);

    const cardId = cards.body.data.find((card) => card.member.id === member2Id).id;
    const image = await adminAgent.get(`/api/memberships/admin/cards/${cardId}/image`);
    expect(image.status).toBe(200);
    expect(image.headers['content-type']).toContain('image/jpeg');
    expect(image.body[0]).toBe(0xff);
    expect(image.body[1]).toBe(0xd8);
  });

  it('n’expose plus aucun endpoint de vérification publique', async () => {
    const response = await request(app).get('/api/memberships/verify/quelque-chose');
    expect(response.status).toBe(404);
  });
});
