import { asyncHandler } from '../utils/asyncHandler.js';
import { AppError } from '../utils/AppError.js';
import { ok, paginated } from '../utils/http.js';
import { prisma } from '../config/prisma.js';
import { sendImage } from '../utils/storage.js';
import {
  LEVEL_LABELS,
  approveMembershipRequest,
  decideRenewal,
  expireMemberships,
  getMemberMembershipView,
  loadCardForImage,
  reactivateCard,
  reactivateMembership,
  reissueCard,
  rejectMembershipRequest,
  revokeCard,
  revokeMembership,
  serializeCard,
  serializeMembershipView,
  suspendCard,
  suspendMembership,
  syncPendingRequests,
} from '../services/membership.service.js';
import { readMemberPhoto } from '../services/photo.service.js';
import { sendCardImage } from './membership.controller.js';

function serializeMemberSummary(member) {
  if (!member) return null;
  return {
    id: member.id,
    memberNumber: member.memberNumber,
    firstName: member.firstName,
    lastName: member.lastName,
    level: member.level,
    levelLabel: LEVEL_LABELS[member.level] ?? member.level,
    institution: member.institution,
    fieldOfStudy: member.fieldOfStudy,
    specialty: member.specialty,
    phone: member.phone,
    whatsapp: member.whatsapp,
    city: member.city,
    country: member.country,
    status: member.status,
    rejectionReason: member.rejectionReason,
    validatedAt: member.validatedAt,
    hasPhoto: Boolean(member.photoFileId),
    photoUpdatedAt: member.photoUpdatedAt,
    email: member.user?.email ?? null,
  };
}

const memberSummaryInclude = { user: { select: { email: true } } };

// ---------------------------------------------------------------------------
// Demandes d'adhésion (administration)
// ---------------------------------------------------------------------------

/** GET /memberships/admin/requests */
export const listRequests = asyncHandler(async (req, res) => {
  await syncPendingRequests();
  await expireMemberships();

  const { status, search, page, limit } = req.query;

  let memberIds = null;
  if (search) {
    const matches = await prisma.member.findMany({
      where: {
        OR: [
          { firstName: { contains: search, mode: 'insensitive' } },
          { lastName: { contains: search, mode: 'insensitive' } },
          { memberNumber: { contains: search, mode: 'insensitive' } },
          { user: { email: { contains: search, mode: 'insensitive' } } },
        ],
      },
      select: { id: true },
    });
    memberIds = matches.map((member) => member.id);
  }

  const finalWhere = {
    ...(status ? { status } : {}),
    ...(memberIds ? { memberId: { in: memberIds } } : {}),
  };

  const [total, items] = await Promise.all([
    prisma.membershipRequest.count({ where: finalWhere }),
    prisma.membershipRequest.findMany({
      where: finalWhere,
      include: { member: { include: memberSummaryInclude } },
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
  ]);

  return paginated(res, {
    items: items.map((request) => ({
      id: request.id,
      type: request.type,
      status: request.status,
      message: request.message,
      decisionReason: request.decisionReason,
      decidedAt: request.decidedAt,
      createdAt: request.createdAt,
      member: serializeMemberSummary(request.member),
    })),
    total,
    page,
    limit,
  });
});

/** GET /memberships/admin/requests/:id */
export const getRequest = asyncHandler(async (req, res) => {
  const request = await prisma.membershipRequest.findUnique({
    where: { id: req.params.id },
    include: { member: { include: memberSummaryInclude } },
  });
  if (!request) throw AppError.notFound('Demande introuvable.', 'MEMBERSHIP_REQUEST_NOT_FOUND');

  const view = await getMemberMembershipView(request.memberId);
  return ok(res, {
    request: {
      id: request.id,
      type: request.type,
      status: request.status,
      decisionReason: request.decisionReason,
      decidedAt: request.decidedAt,
      createdAt: request.createdAt,
    },
    member: serializeMemberSummary(request.member),
    membership: serializeMembershipView(view),
  });
});

/** POST /memberships/admin/requests/:id/approve */
export const approveRequest = asyncHandler(async (req, res) => {
  const { card, membership } = await approveMembershipRequest(req.params.id, req.auth.userId, req);
  return ok(res, { membershipId: membership.id, card: serializeCard(card, membership) });
});

/** POST /memberships/admin/requests/:id/reject */
export const rejectRequest = asyncHandler(async (req, res) => {
  const request = await rejectMembershipRequest(req.params.id, req.auth.userId, req.body.reason, req);
  return ok(res, { request });
});

// ---------------------------------------------------------------------------
// Cartes de membre (administration)
// ---------------------------------------------------------------------------

/** GET /memberships/admin/cards */
export const listCards = asyncHandler(async (req, res) => {
  await expireMemberships();
  const { status, search, page, limit } = req.query;

  const matches = search
    ? await prisma.member.findMany({
        where: {
          OR: [
            { firstName: { contains: search, mode: 'insensitive' } },
            { lastName: { contains: search, mode: 'insensitive' } },
            { memberNumber: { contains: search, mode: 'insensitive' } },
            { user: { email: { contains: search, mode: 'insensitive' } } },
          ],
        },
        select: { id: true },
      })
    : null;

  const finalWhere = {
    ...(status ? { status } : {}),
    ...(search
      ? {
          OR: [
            { cardNumber: { contains: search, mode: 'insensitive' } },
            { memberId: { in: matches.map((member) => member.id) } },
          ],
        }
      : {}),
  };

  const [total, items] = await Promise.all([
    prisma.membershipCard.count({ where: finalWhere }),
    prisma.membershipCard.findMany({
      where: finalWhere,
      include: {
        member: { include: memberSummaryInclude },
        membership: { select: { status: true } },
      },
      orderBy: { issuedAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
  ]);

  return paginated(res, {
    items: items.map((card) => ({
      ...serializeCard(card, card.membership),
      member: serializeMemberSummary(card.member),
      membershipStatus: card.membership.status,
    })),
    total,
    page,
    limit,
  });
});

/** GET /memberships/admin/cards/:id */
export const getCard = asyncHandler(async (req, res) => {
  const card = await prisma.membershipCard.findUnique({
    where: { id: req.params.id },
    include: {
      member: { include: memberSummaryInclude },
      membership: { select: { id: true, status: true, startsAt: true, expiresAt: true, statusReason: true } },
    },
  });
  if (!card) throw AppError.notFound('Carte introuvable.', 'MEMBERSHIP_CARD_NOT_FOUND');

  const view = await getMemberMembershipView(card.memberId);
  return ok(res, {
    card: serializeCard(card, card.membership),
    member: serializeMemberSummary(card.member),
    membership: serializeMembershipView(view),
  });
});

/** GET /memberships/admin/cards/:id/image */
export const downloadCardImage = asyncHandler(async (req, res) => {
  const card = await loadCardForImage(req.params.id);
  return sendCardImage(res, card);
});

/** POST /memberships/admin/cards/:id/suspend */
export const suspendCardAdmin = asyncHandler(async (req, res) => {
  const card = await suspendCard(req.params.id, req.auth.userId, req.body.reason, req);
  return ok(res, { card: serializeCard(card) });
});

/** POST /memberships/admin/cards/:id/revoke */
export const revokeCardAdmin = asyncHandler(async (req, res) => {
  const card = await revokeCard(req.params.id, req.auth.userId, req.body.reason, req);
  return ok(res, { card: serializeCard(card) });
});

/** POST /memberships/admin/cards/:id/reactivate */
export const reactivateCardAdmin = asyncHandler(async (req, res) => {
  const card = await reactivateCard(req.params.id, req.auth.userId, req);
  return ok(res, { card: serializeCard(card) });
});

/** POST /memberships/admin/cards/:id/reissue */
export const reissueCardAdmin = asyncHandler(async (req, res) => {
  const card = await reissueCard(req.params.id, req.auth.userId, req);
  return ok(res, { card: serializeCard(card) });
});

// ---------------------------------------------------------------------------
// Renouvellements (administration)
// ---------------------------------------------------------------------------

/** GET /memberships/admin/renewals */
export const listRenewals = asyncHandler(async (req, res) => {
  await expireMemberships();
  const { status, page, limit } = req.query;
  const where = status ? { status } : {};

  const [total, items] = await Promise.all([
    prisma.membershipRenewal.count({ where }),
    prisma.membershipRenewal.findMany({
      where,
      include: { member: { include: memberSummaryInclude } },
      orderBy: { requestedAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
  ]);

  return paginated(res, {
    items: items.map((renewal) => ({
      id: renewal.id,
      status: renewal.status,
      requestedAt: renewal.requestedAt,
      decidedAt: renewal.decidedAt,
      decisionReason: renewal.decisionReason,
      previousMembershipId: renewal.previousMembershipId,
      newMembershipId: renewal.newMembershipId,
      member: serializeMemberSummary(renewal.member),
    })),
    total,
    page,
    limit,
  });
});

/** POST /memberships/admin/renewals/:id/decide */
export const decideRenewalAdmin = asyncHandler(async (req, res) => {
  const renewal = await decideRenewal(
    req.params.id,
    req.auth.userId,
    { approve: req.body.action === 'APPROVE', reason: req.body.reason ?? null },
    req,
  );
  return ok(res, { renewal });
});

// ---------------------------------------------------------------------------
// Adhésion d'un membre (suspension, réactivation, révocation, historique, photo)
// ---------------------------------------------------------------------------

async function membershipResponse(memberId) {
  const view = await getMemberMembershipView(memberId);
  return serializeMembershipView(view);
}

/** POST /memberships/admin/members/:memberId/suspend */
export const suspendMember = asyncHandler(async (req, res) => {
  await suspendMembership(req.params.memberId, req.auth.userId, req.body.reason, req);
  return ok(res, { membership: await membershipResponse(req.params.memberId) });
});

/** POST /memberships/admin/members/:memberId/reactivate */
export const reactivateMember = asyncHandler(async (req, res) => {
  await reactivateMembership(req.params.memberId, req.auth.userId, req);
  return ok(res, { membership: await membershipResponse(req.params.memberId) });
});

/** POST /memberships/admin/members/:memberId/revoke */
export const revokeMember = asyncHandler(async (req, res) => {
  await revokeMembership(req.params.memberId, req.auth.userId, req.body.reason, req);
  return ok(res, { membership: await membershipResponse(req.params.memberId) });
});

/** GET /memberships/admin/members/:memberId/history */
export const getMemberHistory = asyncHandler(async (req, res) => {
  const view = await getMemberMembershipView(req.params.memberId);
  if (!view) throw AppError.notFound('Membre introuvable.', 'MEMBER_NOT_FOUND');
  return ok(res, { membership: serializeMembershipView(view) });
});

/** GET /memberships/admin/members/:memberId/photo */
export const getMemberPhotoAdmin = asyncHandler(async (req, res) => {
  const { buffer, mimeType } = await readMemberPhoto(req.params.memberId);
  return sendImage(res, { buffer, mimeType });
});

