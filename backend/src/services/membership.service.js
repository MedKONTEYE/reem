import crypto from 'node:crypto';
import { prisma } from '../config/prisma.js';
import { logger } from '../config/logger.js';
import { AppError } from '../utils/AppError.js';
import { recordAudit } from './auth.service.js';

/**
 * Service adhésions & cartes de membre.
 *
 * Règles garanties ici (jamais uniquement côté client) :
 *   - aucune carte n'est émise sans validation administrative explicite ;
 *   - une adhésion validée dure 12 mois, échéance calculée serveur ;
 *   - une seule carte VALID à la fois par adhésion (les précédentes sont
 *     supplantées : supersededAt renseigné, historique conservé) ;
 *   - l'expiration est appliquée paresseusement à chaque accès et par un
 *     balayage quotidien (voir server.js).
 */

export const LEVEL_LABELS = {
  ELEMENTAIRE: 'Élémentaire',
  SIXIEME: '6ème',
  CINQUIEME: '5ème',
  QUATRIEME: '4ème',
  TROISIEME: '3ème',
  SECONDE: 'Seconde (2nde)',
  PREMIERE: 'Première (1ère)',
  TERMINALE: 'Terminale',
  LICENCE_1: 'Licence 1 (L1)',
  LICENCE_2: 'Licence 2 (L2)',
  LICENCE_3: 'Licence 3 (L3)',
  MASTER_1: 'Master 1 (M1)',
  MASTER_2: 'Master 2 (M2)',
  DOCTORAT_1: 'Doctorat 1 (D1)',
  DOCTORAT_2: 'Doctorat 2 (D2)',
  DOCTORAT_3: 'Doctorat 3 (D3)',
  AUTRES_PARCOURS: 'Autres parcours',
};

export const CARD_STATUS_LABELS = {
  VALID: 'Valide',
  EXPIRED: 'Expirée',
  SUSPENDED: 'Suspendue',
  REVOKED: 'Révoquée',
  REPLACED: 'Remplacée',
};

const CARD_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const DAY_MS = 86_400_000;

/** +12 mois calendaires, borné au dernier jour du mois si nécessaire (29 fév.). */
export function addOneYear(date) {
  const result = new Date(date);
  const day = result.getDate();
  result.setFullYear(result.getFullYear() + 1);
  if (result.getDate() !== day) result.setDate(0); // ex. 29 février -> 28 février
  return result;
}

export async function createNotification(client, { userId, type, title, body = null, link = null }) {
  await client.notification.create({
    data: { userId, type, channel: 'IN_APP', title, body, link },
  });
}

function generateCardSuffix() {
  const bytes = crypto.randomBytes(6);
  let suffix = '';
  for (let index = 0; index < bytes.length; index += 1) {
    suffix += CARD_ALPHABET[bytes[index] % CARD_ALPHABET.length];
  }
  return suffix;
}

async function findAvailableCardNumber(tx, year) {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const candidate = `REEM-C-${year}-${generateCardSuffix()}`;
    const existing = await tx.membershipCard.findUnique({
      where: { cardNumber: candidate },
      select: { id: true },
    });
    if (!existing) return candidate;
  }
  throw AppError.internal('Impossible de générer un numéro de carte unique.');
}

function buildSnapshot(member, card) {
  return {
    firstName: member.firstName,
    lastName: member.lastName,
    memberNumber: member.memberNumber,
    cardNumber: card.cardNumber,
    institution: member.institution ?? null,
    level: member.level,
    levelLabel: LEVEL_LABELS[member.level] ?? member.level,
    fieldOfStudy: member.fieldOfStudy ?? null,
    specialty: member.specialty ?? null,
    issuedAt: card.issuedAt.toISOString(),
    expiresAt: card.expiresAt.toISOString(),
  };
}

/**
 * Émet une carte VALID pour l'adhésion donnée, après avoir supplanté toute
 * carte encore présentée comme valide. À appeler dans une transaction.
 */
async function issueCard(tx, { membership, member, issuedById }) {
  const now = new Date();

  await tx.membershipCard.updateMany({
    where: { membershipId: membership.id, supersededAt: null, status: { in: ['VALID', 'SUSPENDED'] } },
    data: { supersededAt: now, status: 'REVOKED', statusReason: 'Carte remplacée par une nouvelle émission.' },
  });

  const last = await tx.membershipCard.findFirst({
    where: { membershipId: membership.id },
    orderBy: { version: 'desc' },
    select: { version: true },
  });

  const card = await tx.membershipCard.create({
    data: {
      membershipId: membership.id,
      memberId: member.id,
      cardNumber: await findAvailableCardNumber(tx, membership.startsAt.getFullYear()),
      version: (last?.version ?? 0) + 1,
      status: 'VALID',
      issuedAt: membership.startsAt,
      expiresAt: membership.expiresAt,
      issuedById,
      snapshot: {},
    },
  });

  const updated = await tx.membershipCard.update({
    where: { id: card.id },
    data: { snapshot: buildSnapshot(member, card) },
  });

  return updated;
}


// ---------------------------------------------------------------------------
// Demandes initiales
// ---------------------------------------------------------------------------

export async function ensureInitialRequest(memberId, client = prisma) {
  const existing = await client.membershipRequest.findFirst({
    where: { memberId, type: 'INITIAL' },
    orderBy: { createdAt: 'desc' },
  });
  if (existing) return existing;

  return client.membershipRequest.create({
    data: { memberId, type: 'INITIAL', status: 'PENDING' },
  });
}

/**
 * Filet de sécurité pour les dossiers créés avant ce module : toute personne
 * en attente sans demande reçoit une demande INITIALE en attente.
 */
export async function syncPendingRequests() {
  const members = await prisma.member.findMany({
    where: { status: 'PENDING', membershipRequests: { none: {} } },
    select: { id: true },
  });
  for (const member of members) {
    await ensureInitialRequest(member.id);
  }
  return members.length;
}

// ---------------------------------------------------------------------------
// Expiration automatique
// ---------------------------------------------------------------------------

async function expireMembership(membershipId) {
  await prisma.$transaction(async (tx) => {
    const membership = await tx.membership.findUnique({
      where: { id: membershipId },
      include: { member: { select: { id: true, userId: true } } },
    });
    if (!membership || membership.status !== 'ACTIVE') return;

    const now = new Date();
    // Transition conditionnelle : un seul balayage concurrent expire l'adhésion.
    const claimed = await tx.membership.updateMany({
      where: { id: membershipId, status: 'ACTIVE' },
      data: { status: 'EXPIRED', endedAt: now },
    });
    if (claimed.count === 0) return;

    await tx.membershipCard.updateMany({
      where: { membershipId, supersededAt: null, status: 'VALID' },
      data: { status: 'EXPIRED' },
    });
    await tx.member.update({ where: { id: membership.memberId }, data: { status: 'EXPIRED' } });
    await createNotification(tx, {
      userId: membership.member.userId,
      type: 'MEMBERSHIP_EXPIRED',
      title: 'Votre carte de membre a expiré',
      body: 'Votre adhésion au REEM est arrivée à échéance. Vous pouvez demander son renouvellement depuis « Ma carte de membre ».',
      link: '/ma-carte',
    });
  });
}

/** Balaye les adhésions actives arrivées à échéance. Retourne le nombre traité. */
export async function expireMemberships({ memberId = null } = {}) {
  const now = new Date();
  const overdue = await prisma.membership.findMany({
    where: {
      status: 'ACTIVE',
      expiresAt: { lte: now },
      ...(memberId ? { memberId } : {}),
    },
    select: { id: true },
  });

  for (const membership of overdue) {
    try {
      await expireMembership(membership.id);
    } catch (error) {
      logger.warn({ err: error, membershipId: membership.id }, 'membership.expire_failed');
    }
  }
  return overdue.length;
}

// ---------------------------------------------------------------------------
// Validation / refus d'une demande initiale
// ---------------------------------------------------------------------------

export async function approveMembershipRequest(requestId, adminUserId, req = null) {
  const result = await prisma.$transaction(async (tx) => {
    const request = await tx.membershipRequest.findUnique({
      where: { id: requestId },
      include: { member: true },
    });
    if (!request) throw AppError.notFound('Demande introuvable.', 'MEMBERSHIP_REQUEST_NOT_FOUND');
    if (request.status !== 'PENDING') {
      throw AppError.conflict('Cette demande a déjà été traitée.', 'MEMBERSHIP_REQUEST_ALREADY_DECIDED');
    }

    const active = await tx.membership.findFirst({
      where: { memberId: request.memberId, status: 'ACTIVE' },
      select: { id: true },
    });
    if (active) throw AppError.conflict('Ce membre possède déjà une adhésion active.', 'MEMBERSHIP_ALREADY_ACTIVE');

    const now = new Date();
    // Réservation atomique de la demande : deux validations simultanées ne
    // peuvent pas créer deux adhésions ni deux cartes.
    const claimed = await tx.membershipRequest.updateMany({
      where: { id: request.id, status: 'PENDING' },
      data: { status: 'APPROVED', decidedById: adminUserId, decidedAt: now },
    });
    if (claimed.count === 0) {
      throw AppError.conflict('Cette demande a déjà été traitée.', 'MEMBERSHIP_REQUEST_ALREADY_DECIDED');
    }

    const membership = await tx.membership.create({
      data: {
        memberId: request.memberId,
        requestId: request.id,
        status: 'ACTIVE',
        startsAt: now,
        expiresAt: addOneYear(now),
        approvedById: adminUserId,
        approvedAt: now,
      },
    });

    const card = await issueCard(tx, { membership, member: request.member, issuedById: adminUserId });

    await tx.member.update({
      where: { id: request.memberId },
      data: { status: 'ACTIVE', validatedAt: now, validatedById: adminUserId, rejectionReason: null },
    });

    await createNotification(tx, {
      userId: request.member.userId,
      type: 'MEMBERSHIP_APPROVED',
      title: 'Votre adhésion au REEM est validée',
      body: `Votre carte de membre ${card.cardNumber} est disponible dans votre espace personnel. Elle est valable jusqu'au ${membership.expiresAt.toLocaleDateString('fr-FR')}.`,
      link: '/ma-carte',
    });
    await createNotification(tx, {
      userId: request.member.userId,
      type: 'MEMBERSHIP_CARD_ISSUED',
      title: 'Carte de membre délivrée',
      body: 'Vous pouvez la télécharger en PDF ou l’afficher en plein écran depuis « Ma carte de membre ».',
      link: '/ma-carte',
    });

    return { request, membership, card };
  });

  await recordAudit({
    actorId: adminUserId,
    action: 'MEMBERSHIP_REQUEST_APPROVED',
    entityType: 'membership_request',
    entityId: requestId,
    req,
    metadata: { cardId: result.card.id, cardNumber: result.card.cardNumber },
  });
  return result;
}

export async function rejectMembershipRequest(requestId, adminUserId, reason, req = null) {
  const request = await prisma.$transaction(async (tx) => {
    const found = await tx.membershipRequest.findUnique({
      where: { id: requestId },
      include: { member: { select: { id: true, userId: true } } },
    });
    if (!found) throw AppError.notFound('Demande introuvable.', 'MEMBERSHIP_REQUEST_NOT_FOUND');
    if (found.status !== 'PENDING') {
      throw AppError.conflict('Cette demande a déjà été traitée.', 'MEMBERSHIP_REQUEST_ALREADY_DECIDED');
    }

    const now = new Date();
    const claimed = await tx.membershipRequest.updateMany({
      where: { id: requestId, status: 'PENDING' },
      data: { status: 'REJECTED', decisionReason: reason, decidedById: adminUserId, decidedAt: now },
    });
    if (claimed.count === 0) {
      throw AppError.conflict('Cette demande a déjà été traitée.', 'MEMBERSHIP_REQUEST_ALREADY_DECIDED');
    }
    const updated = await tx.membershipRequest.findUniqueOrThrow({ where: { id: requestId } });
    await tx.member.update({
      where: { id: found.memberId },
      data: { status: 'REJECTED', rejectionReason: reason },
    });
    await createNotification(tx, {
      userId: found.member.userId,
      type: 'MEMBERSHIP_REJECTED',
      title: 'Adhésion non validée',
      body: `Votre demande d’adhésion n’a pas été validée. Motif du bureau : ${reason}`,
      link: '/ma-carte',
    });
    return updated;
  });

  await recordAudit({
    actorId: adminUserId,
    action: 'MEMBERSHIP_REQUEST_REJECTED',
    entityType: 'membership_request',
    entityId: requestId,
    req,
    metadata: { reason },
  });
  return request;
}

/** Nouvelle demande après un refus (l'historique du refus est conservé). */
export async function resubmitMembershipRequest(memberId) {
  return prisma.$transaction(async (tx) => {
    // Verrouille le dossier membre pour sérialiser les soumissions concurrentes.
    await tx.$queryRaw`SELECT id FROM members WHERE id = ${memberId} FOR UPDATE`;
    const member = await tx.member.findUnique({ where: { id: memberId } });
    if (!member) throw AppError.notFound('Dossier de membre introuvable.', 'MEMBER_NOT_FOUND');

    const pending = await tx.membershipRequest.findFirst({
      where: { memberId, status: 'PENDING' },
      select: { id: true },
    });
    if (pending) throw AppError.conflict('Une demande est déjà en cours d’examen.', 'MEMBERSHIP_REQUEST_PENDING');

    const active = await tx.membership.findFirst({
      where: { memberId, status: 'ACTIVE' },
      select: { id: true },
    });
    if (active) throw AppError.conflict('Votre adhésion est déjà active.', 'MEMBERSHIP_ALREADY_ACTIVE');

    const request = await tx.membershipRequest.create({
      data: { memberId, type: 'INITIAL', status: 'PENDING' },
    });
    await tx.member.update({
      where: { id: memberId },
      data: { status: 'PENDING', rejectionReason: null },
    });
    return request;
  });
}

// ---------------------------------------------------------------------------
// Suspension / réactivation / révocation d'une adhésion
// ---------------------------------------------------------------------------

async function latestMembership(tx, memberId) {
  return tx.membership.findFirst({
    where: { memberId },
    orderBy: { createdAt: 'desc' },
    include: { member: { select: { id: true, userId: true } } },
  });
}

export async function suspendMembership(memberId, adminUserId, reason, req = null) {
  const membership = await prisma.$transaction(async (tx) => {
    const found = await latestMembership(tx, memberId);
    if (!found) throw AppError.notFound('Aucune adhésion pour ce membre.', 'MEMBERSHIP_NOT_FOUND');
    if (found.status !== 'ACTIVE') {
      throw AppError.conflict('Seule une adhésion active peut être suspendue.', 'MEMBERSHIP_NOT_ACTIVE');
    }

    const now = new Date();
    await tx.membershipCard.updateMany({
      where: { membershipId: found.id, supersededAt: null, status: 'VALID' },
      data: { status: 'SUSPENDED', suspendedAt: now, statusReason: reason },
    });
    const updated = await tx.membership.update({
      where: { id: found.id },
      data: { status: 'SUSPENDED', statusReason: reason },
    });
    await tx.member.update({ where: { id: memberId }, data: { status: 'SUSPENDED' } });
    await createNotification(tx, {
      userId: found.member.userId,
      type: 'MEMBERSHIP_SUSPENDED',
      title: 'Adhésion suspendue',
      body: `Votre adhésion et votre carte ont été suspendues. Motif : ${reason} Contactez le secrétariat général.`,
      link: '/ma-carte',
    });
    return updated;
  });

  await recordAudit({ actorId: adminUserId, action: 'MEMBERSHIP_SUSPENDED', entityType: 'membership', entityId: membership.id, req, metadata: { reason, memberId } });
  return membership;
}

export async function reactivateMembership(memberId, adminUserId, req = null) {
  const membership = await prisma.$transaction(async (tx) => {
    const found = await latestMembership(tx, memberId);
    if (!found) throw AppError.notFound('Aucune adhésion pour ce membre.', 'MEMBERSHIP_NOT_FOUND');
    if (found.status !== 'SUSPENDED') {
      throw AppError.conflict('Seule une adhésion suspendue peut être réactivée.', 'MEMBERSHIP_NOT_SUSPENDED');
    }
    if (found.expiresAt <= new Date()) {
      throw AppError.conflict('Cette adhésion est arrivée à échéance : un renouvellement est requis.', 'MEMBERSHIP_EXPIRED');
    }

    await tx.membershipCard.updateMany({
      where: { membershipId: found.id, supersededAt: null, status: 'SUSPENDED' },
      data: { status: 'VALID', suspendedAt: null, statusReason: null },
    });
    const updated = await tx.membership.update({
      where: { id: found.id },
      data: { status: 'ACTIVE', statusReason: null },
    });
    await tx.member.update({ where: { id: memberId }, data: { status: 'ACTIVE' } });
    await createNotification(tx, {
      userId: found.member.userId,
      type: 'MEMBERSHIP_APPROVED',
      title: 'Adhésion réactivée',
      body: 'Votre adhésion et votre carte de membre sont de nouveau valides.',
      link: '/ma-carte',
    });
    return updated;
  });

  await recordAudit({ actorId: adminUserId, action: 'MEMBERSHIP_REACTIVATED', entityType: 'membership', entityId: membership.id, req, metadata: { memberId } });
  return membership;
}

export async function revokeMembership(memberId, adminUserId, reason, req = null) {
  const membership = await prisma.$transaction(async (tx) => {
    const found = await latestMembership(tx, memberId);
    if (!found) throw AppError.notFound('Aucune adhésion pour ce membre.', 'MEMBERSHIP_NOT_FOUND');
    if (found.status === 'REVOKED') {
      throw AppError.conflict('Cette adhésion est déjà révoquée.', 'MEMBERSHIP_ALREADY_REVOKED');
    }

    const now = new Date();
    await tx.membershipCard.updateMany({
      where: { membershipId: found.id, supersededAt: null, status: { in: ['VALID', 'SUSPENDED'] } },
      data: { status: 'REVOKED', revokedAt: now, statusReason: reason },
    });
    const updated = await tx.membership.update({
      where: { id: found.id },
      data: { status: 'REVOKED', endedAt: now, statusReason: reason },
    });
    await tx.member.update({ where: { id: memberId }, data: { status: 'REVOKED' } });
    await createNotification(tx, {
      userId: found.member.userId,
      type: 'MEMBERSHIP_REVOKED',
      title: 'Adhésion révoquée',
      body: `Votre adhésion au REEM a été révoquée. Motif : ${reason} Contactez le secrétariat général pour toute réclamation.`,
      link: '/ma-carte',
    });
    return updated;
  });

  await recordAudit({ actorId: adminUserId, action: 'MEMBERSHIP_REVOKED', entityType: 'membership', entityId: membership.id, req, metadata: { reason, memberId } });
  return membership;
}

// ---------------------------------------------------------------------------
// Actions au niveau d'une carte (administration des cartes)
// ---------------------------------------------------------------------------

export async function suspendCard(cardId, adminUserId, reason, req = null) {
  const card = await prisma.$transaction(async (tx) => {
    const found = await tx.membershipCard.findUnique({
      where: { id: cardId },
      include: { member: { select: { id: true, userId: true } } },
    });
    if (!found) throw AppError.notFound('Carte introuvable.', 'MEMBERSHIP_CARD_NOT_FOUND');
    if (found.supersededAt) throw AppError.conflict('Cette carte a été remplacée.', 'CARD_SUPERSEDED');
    if (found.status !== 'VALID') throw AppError.conflict('Seule une carte valide peut être suspendue.', 'CARD_NOT_VALID');

    const now = new Date();
    const claimed = await tx.membershipCard.updateMany({
      where: { id: cardId, supersededAt: null, status: 'VALID' },
      data: { status: 'SUSPENDED', suspendedAt: now, statusReason: reason },
    });
    if (claimed.count === 0) {
      throw AppError.conflict('Seule une carte valide peut être suspendue.', 'CARD_NOT_VALID');
    }
    const updated = await tx.membershipCard.findUniqueOrThrow({ where: { id: cardId } });
    await tx.member.update({ where: { id: found.memberId }, data: { status: 'SUSPENDED' } });
    await createNotification(tx, {
      userId: found.member.userId,
      type: 'MEMBERSHIP_CARD_SUSPENDED',
      title: 'Carte de membre suspendue',
      body: `Votre carte a été suspendue. Motif : ${reason}`,
      link: '/ma-carte',
    });
    return updated;
  });

  await recordAudit({ actorId: adminUserId, action: 'MEMBERSHIP_CARD_SUSPENDED', entityType: 'membership_card', entityId: cardId, req, metadata: { reason } });
  return card;
}

export async function revokeCard(cardId, adminUserId, reason, req = null) {
  const card = await prisma.$transaction(async (tx) => {
    const found = await tx.membershipCard.findUnique({
      where: { id: cardId },
      include: { member: { select: { id: true, userId: true } } },
    });
    if (!found) throw AppError.notFound('Carte introuvable.', 'MEMBERSHIP_CARD_NOT_FOUND');
    if (found.supersededAt) throw AppError.conflict('Cette carte a été remplacée.', 'CARD_SUPERSEDED');
    if (found.status === 'REVOKED') throw AppError.conflict('Cette carte est déjà révoquée.', 'CARD_ALREADY_REVOKED');

    const now = new Date();
    const claimed = await tx.membershipCard.updateMany({
      where: { id: cardId, supersededAt: null, status: { not: 'REVOKED' } },
      data: { status: 'REVOKED', revokedAt: now, statusReason: reason },
    });
    if (claimed.count === 0) {
      throw AppError.conflict('Cette carte est déjà révoquée.', 'CARD_ALREADY_REVOKED');
    }
    const updated = await tx.membershipCard.findUniqueOrThrow({ where: { id: cardId } });
    await tx.member.update({ where: { id: found.memberId }, data: { status: 'REVOKED' } });
    await createNotification(tx, {
      userId: found.member.userId,
      type: 'MEMBERSHIP_CARD_REVOKED',
      title: 'Carte de membre révoquée',
      body: `Votre carte a été révoquée et ne peut plus être présentée comme valide. Motif : ${reason}`,
      link: '/ma-carte',
    });
    return updated;
  });

  await recordAudit({ actorId: adminUserId, action: 'MEMBERSHIP_CARD_REVOKED', entityType: 'membership_card', entityId: cardId, req, metadata: { reason } });
  return card;
}

export async function reactivateCard(cardId, adminUserId, req = null) {
  const card = await prisma.$transaction(async (tx) => {
    const found = await tx.membershipCard.findUnique({
      where: { id: cardId },
      include: {
        member: { select: { id: true, userId: true } },
        membership: { select: { id: true, status: true, expiresAt: true } },
      },
    });
    if (!found) throw AppError.notFound('Carte introuvable.', 'MEMBERSHIP_CARD_NOT_FOUND');
    if (found.supersededAt || found.status !== 'SUSPENDED') {
      throw AppError.conflict('Seule une carte suspendue (non remplacée) peut être réactivée.', 'CARD_NOT_SUSPENDED');
    }
    if (found.membership.status !== 'ACTIVE' || found.membership.expiresAt <= new Date()) {
      throw AppError.conflict('L’adhésion associée ne permet pas de réactiver cette carte.', 'MEMBERSHIP_NOT_ACTIVE');
    }

    const claimed = await tx.membershipCard.updateMany({
      where: { id: cardId, supersededAt: null, status: 'SUSPENDED' },
      data: { status: 'VALID', suspendedAt: null, statusReason: null },
    });
    if (claimed.count === 0) {
      throw AppError.conflict('Seule une carte suspendue (non remplacée) peut être réactivée.', 'CARD_NOT_SUSPENDED');
    }
    const updated = await tx.membershipCard.findUniqueOrThrow({ where: { id: cardId } });
    await tx.member.update({ where: { id: found.memberId }, data: { status: 'ACTIVE' } });
    return updated;
  });

  await recordAudit({ actorId: adminUserId, action: 'MEMBERSHIP_CARD_REACTIVATED', entityType: 'membership_card', entityId: cardId, req });
  return card;
}

/** Réémission : nouvelle version VALID, l'ancienne est supplantée (historique conservé). */
export async function reissueCard(cardId, adminUserId, req = null) {
  const result = await prisma.$transaction(async (tx) => {
    const found = await tx.membershipCard.findUnique({
      where: { id: cardId },
      include: {
        member: true,
        membership: true,
      },
    });
    if (!found) throw AppError.notFound('Carte introuvable.', 'MEMBERSHIP_CARD_NOT_FOUND');
    if (found.membership.status !== 'ACTIVE' || found.membership.expiresAt <= new Date()) {
      throw AppError.conflict('Une nouvelle carte exige une adhésion active non échue.', 'MEMBERSHIP_NOT_ACTIVE');
    }

    const card = await issueCard(tx, {
      membership: found.membership,
      member: found.member,
      issuedById: adminUserId,
    });
    await tx.member.update({ where: { id: found.memberId }, data: { status: 'ACTIVE' } });
    await createNotification(tx, {
      userId: found.member.userId,
      type: 'MEMBERSHIP_CARD_REISSUED',
      title: 'Nouvelle carte de membre émise',
      body: `Votre nouvelle carte ${card.cardNumber} remplace la précédente. Téléchargez-la depuis « Ma carte de membre ».`,
      link: '/ma-carte',
    });
    return card;
  });

  await recordAudit({ actorId: adminUserId, action: 'MEMBERSHIP_CARD_REISSUED', entityType: 'membership_card', entityId: result.id, req, metadata: { previousCardId: cardId } });
  return result;
}

// ---------------------------------------------------------------------------
// Renouvellements
// ---------------------------------------------------------------------------

export async function requestRenewal(memberId) {
  await expireMemberships({ memberId });

  return prisma.$transaction(async (tx) => {
    // Sérialise les demandes de renouvellement concurrentes pour un membre.
    await tx.$queryRaw`SELECT id FROM members WHERE id = ${memberId} FOR UPDATE`;
    const membership = await latestMembership(tx, memberId);
    if (!membership) throw AppError.notFound('Aucune adhésion à renouveler.', 'MEMBERSHIP_NOT_FOUND');

    const pending = await tx.membershipRenewal.findFirst({
      where: { memberId, status: 'PENDING' },
      select: { id: true },
    });
    if (pending) throw AppError.conflict('Une demande de renouvellement est déjà en cours d’examen.', 'RENEWAL_ALREADY_PENDING');

    const expiresSoon = membership.expiresAt.getTime() - Date.now() <= 30 * DAY_MS;
    const eligible =
      membership.status === 'EXPIRED' ||
      (membership.status === 'ACTIVE' && expiresSoon);
    if (!eligible) {
      throw AppError.conflict(
        'Le renouvellement s’ouvre à l’échéance de l’adhésion (ou 30 jours avant).',
        'RENEWAL_NOT_ELIGIBLE',
      );
    }

    const renewal = await tx.membershipRenewal.create({
      data: { memberId, previousMembershipId: membership.id, status: 'PENDING' },
    });
    await createNotification(tx, {
      userId: membership.member.userId,
      type: 'MEMBERSHIP_RENEWAL_SUBMITTED',
      title: 'Demande de renouvellement envoyée',
      body: 'Le secrétariat général va examiner votre demande. Vous serez informé de la décision.',
      link: '/ma-carte',
    });
    return renewal;
  });
}

export async function decideRenewal(renewalId, adminUserId, { approve, reason = null }, req = null) {
  const renewal = await prisma.$transaction(async (tx) => {
    const found = await tx.membershipRenewal.findUnique({
      where: { id: renewalId },
      include: { member: true },
    });
    if (!found) throw AppError.notFound('Demande de renouvellement introuvable.', 'RENEWAL_NOT_FOUND');
    if (found.status !== 'PENDING') {
      throw AppError.conflict('Cette demande de renouvellement a déjà été traitée.', 'RENEWAL_ALREADY_DECIDED');
    }

    const now = new Date();

    // Réservation atomique de la décision (transition PENDING -> décidé).
    const claimed = await tx.membershipRenewal.updateMany({
      where: { id: renewalId, status: 'PENDING' },
      data: approve
        ? { status: 'APPROVED', decisionReason: reason, decidedById: adminUserId, decidedAt: now }
        : { status: 'REJECTED', decisionReason: reason, decidedById: adminUserId, decidedAt: now },
    });
    if (claimed.count === 0) {
      throw AppError.conflict('Cette demande de renouvellement a déjà été traitée.', 'RENEWAL_ALREADY_DECIDED');
    }

    if (!approve) {
      const updated = await tx.membershipRenewal.findUniqueOrThrow({ where: { id: renewalId } });
      await createNotification(tx, {
        userId: found.member.userId,
        type: 'MEMBERSHIP_REJECTED',
        title: 'Renouvellement non validé',
        body: `Votre demande de renouvellement n’a pas été validée. Motif : ${reason}`,
        link: '/ma-carte',
      });
      return updated;
    }

    // Renouvellement anticipé : l'ancienne adhésion encore active et ses
    // cartes sont closes pour ne conserver qu'une seule adhésion active.
    const previousActive = await tx.membership.findMany({
      where: { memberId: found.memberId, status: 'ACTIVE' },
      select: { id: true },
    });
    for (const previous of previousActive) {
      await tx.membershipCard.updateMany({
        where: {
          membershipId: previous.id,
          supersededAt: null,
          status: { in: ['VALID', 'SUSPENDED'] },
        },
        data: {
          supersededAt: now,
          status: 'REVOKED',
          statusReason: 'Adhésion renouvelée.',
        },
      });
      await tx.membership.update({
        where: { id: previous.id },
        data: { status: 'EXPIRED', endedAt: now, statusReason: 'Adhésion renouvelée.' },
      });
    }

    const membership = await tx.membership.create({
      data: {
        memberId: found.memberId,
        status: 'ACTIVE',
        startsAt: now,
        expiresAt: addOneYear(now),
        approvedById: adminUserId,
        approvedAt: now,
      },
    });
    const card = await issueCard(tx, { membership, member: found.member, issuedById: adminUserId });

    const updated = await tx.membershipRenewal.update({
      where: { id: renewalId },
      data: { newMembershipId: membership.id },
    });
    await tx.member.update({
      where: { id: found.memberId },
      data: { status: 'ACTIVE', validatedAt: now, validatedById: adminUserId, rejectionReason: null },
    });
    await createNotification(tx, {
      userId: found.member.userId,
      type: 'MEMBERSHIP_RENEWED',
      title: 'Adhésion renouvelée',
      body: `Votre nouvelle carte ${card.cardNumber} est valable jusqu’au ${membership.expiresAt.toLocaleDateString('fr-FR')}.`,
      link: '/ma-carte',
    });
    return updated;
  });

  await recordAudit({
    actorId: adminUserId,
    action: approve ? 'MEMBERSHIP_RENEWAL_APPROVED' : 'MEMBERSHIP_RENEWAL_REJECTED',
    entityType: 'membership_renewal',
    entityId: renewalId,
    req,
    metadata: { reason },
  });
  return renewal;
}

// ---------------------------------------------------------------------------
// Vues & vérification publique
// ---------------------------------------------------------------------------

const memberViewInclude = {
  user: { select: { id: true, email: true } },
  membershipRequests: { orderBy: { createdAt: 'desc' } },
  memberships: {
    orderBy: { createdAt: 'desc' },
    include: { cards: { orderBy: { version: 'desc' } } },
  },
  membershipRenewals: { orderBy: { createdAt: 'desc' } },
};

/** Vue complète du dossier adhésion d'un membre (déclenche l'expiration paresseuse). */
export async function getMemberMembershipView(memberId) {
  await expireMemberships({ memberId });
  return prisma.member.findUnique({ where: { id: memberId }, include: memberViewInclude });
}

export function currentCardOf(view) {
  const memberships = view?.memberships ?? [];
  for (const membership of memberships) {
    const current = (membership.cards ?? []).find((card) => !card.supersededAt);
    if (current) return { membership, card: current };
  }
  const latest = memberships[0];
  return { membership: latest ?? null, card: latest?.cards?.[0] ?? null };
}

export function derivedCardStatus(card, membership) {
  if (!card) return null;
  if (card.supersededAt) return 'REPLACED';
  if (card.status === 'REVOKED') return 'REVOKED';
  if (card.status === 'SUSPENDED') return 'SUSPENDED';
  if (membership?.status === 'EXPIRED' || card.status === 'EXPIRED' || new Date(card.expiresAt) <= new Date()) {
    return 'EXPIRED';
  }
  if (membership?.status === 'REVOKED') return 'REVOKED';
  if (membership?.status === 'SUSPENDED') return 'SUSPENDED';
  return card.status;
}

export function serializeMembershipView(view) {
  if (!view) return null;
  const { membership, card } = currentCardOf(view);
  const status = derivedCardStatus(card, membership);

  return {
    member: {
      id: view.id,
      userId: view.userId,
      email: view.user?.email ?? null,
      memberNumber: view.memberNumber,
      firstName: view.firstName,
      lastName: view.lastName,
      level: view.level,
      levelLabel: LEVEL_LABELS[view.level] ?? view.level,
      institution: view.institution,
      fieldOfStudy: view.fieldOfStudy,
      specialty: view.specialty,
      phone: view.phone,
      status: view.status,
      rejectionReason: view.rejectionReason,
      validatedAt: view.validatedAt,
      hasPhoto: Boolean(view.photoFileId),
      photoVisible: view.photoVisible,
      photoUpdatedAt: view.photoUpdatedAt,
    },
    requests: view.membershipRequests.map((request) => ({
      id: request.id,
      type: request.type,
      status: request.status,
      message: request.message,
      decisionReason: request.decisionReason,
      decidedAt: request.decidedAt,
      createdAt: request.createdAt,
    })),
    memberships: view.memberships.map((item) => ({
      id: item.id,
      status: item.status,
      startsAt: item.startsAt,
      expiresAt: item.expiresAt,
      approvedAt: item.approvedAt,
      endedAt: item.endedAt,
      statusReason: item.statusReason,
      cards: item.cards.map((itemCard) => serializeCard(itemCard, item)),
    })),
    renewals: view.membershipRenewals.map((renewal) => ({
      id: renewal.id,
      status: renewal.status,
      requestedAt: renewal.requestedAt,
      decidedAt: renewal.decidedAt,
      decisionReason: renewal.decisionReason,
      previousMembershipId: renewal.previousMembershipId,
      newMembershipId: renewal.newMembershipId,
    })),
    currentMembership: membership
      ? {
          id: membership.id,
          status: membership.status,
          startsAt: membership.startsAt,
          expiresAt: membership.expiresAt,
          statusReason: membership.statusReason,
        }
      : null,
    currentCard: card ? serializeCard(card, membership) : null,
    currentCardStatus: status,
  };
}

export function serializeCard(card, membership = null) {
  const status = derivedCardStatus(card, membership);
  return {
    id: card.id,
    cardNumber: card.cardNumber,
    version: card.version,
    status,
    rawStatus: card.status,
    issuedAt: card.issuedAt,
    expiresAt: card.expiresAt,
    supersededAt: card.supersededAt,
    statusReason: card.statusReason,
    snapshot: card.snapshot ?? null,
  };
}

export async function loadCardForImage(cardId) {
  const card = await prisma.membershipCard.findUnique({
    where: { id: cardId },
    include: {
      member: {
        include: { profilePhoto: true },
      },
      membership: { select: { status: true, startsAt: true, expiresAt: true } },
    },
  });
  if (!card) throw AppError.notFound('Carte introuvable.', 'MEMBERSHIP_CARD_NOT_FOUND');
  return card;
}
