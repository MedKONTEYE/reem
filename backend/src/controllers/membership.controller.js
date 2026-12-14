import { asyncHandler } from '../utils/asyncHandler.js';
import { AppError } from '../utils/AppError.js';
import { ok, created } from '../utils/http.js';
import { sendImage } from '../utils/storage.js';
import {
  currentCardOf,
  ensureInitialRequest,
  getMemberMembershipView,
  loadCardForImage,
  requestRenewal,
  resubmitMembershipRequest,
  serializeMembershipView,
} from '../services/membership.service.js';
import { generateCardImage, cardImageFilename } from '../services/cardImage.service.js';
import { processProfilePhoto, readMemberPhoto } from '../services/photo.service.js';

function requireMemberId(req) {
  if (!req.auth?.memberId) {
    throw AppError.notFound('Aucun dossier de membre associé à ce compte.', 'MEMBER_NOT_FOUND');
  }
  return req.auth.memberId;
}

/** Envoie la carte générée en image JPG (téléchargement). */
export async function sendCardImage(res, card) {
  const buffer = await generateCardImage(card);
  res.set('Content-Type', 'image/jpeg');
  res.set('Content-Length', String(buffer.length));
  res.set('Content-Disposition', `attachment; filename="${cardImageFilename(card)}"`);
  res.set('Cache-Control', 'private, max-age=60');
  res.set('X-Content-Type-Options', 'nosniff');
  return res.status(200).send(buffer);
}

// ---------------------------------------------------------------------------
// Espace membre
// ---------------------------------------------------------------------------

/** GET /memberships/me — dossier adhésion complet de l'utilisateur connecté. */
export const getMyMembership = asyncHandler(async (req, res) => {
  const memberId = requireMemberId(req);
  await ensureInitialRequest(memberId);
  const view = await getMemberMembershipView(memberId);
  return ok(res, { membership: serializeMembershipView(view) });
});

/** POST /memberships/me/requests — (re)soumettre une demande initiale. */
export const submitMyRequest = asyncHandler(async (req, res) => {
  const memberId = requireMemberId(req);
  const existing = await ensureInitialRequest(memberId);
  if (existing.status === 'PENDING') {
    return ok(res, { request: existing });
  }
  const request = await resubmitMembershipRequest(memberId);
  return created(res, { request });
});

/** POST /memberships/me/renewals — demander le renouvellement de l'adhésion. */
export const submitMyRenewal = asyncHandler(async (req, res) => {
  const memberId = requireMemberId(req);
  const renewal = await requestRenewal(memberId);
  return created(res, { renewal });
});

/** POST /memberships/me/photo — téléverser sa photo de profil (multipart). */
export const uploadMyPhoto = asyncHandler(async (req, res) => {
  const memberId = requireMemberId(req);
  const { fileObject } = await processProfilePhoto(memberId, req.file.buffer, req.auth.userId, req);
  const view = await getMemberMembershipView(memberId);
  return ok(res, {
    photo: { id: fileObject.id, mimeType: fileObject.mimeType, sizeBytes: fileObject.sizeBytes },
    membership: serializeMembershipView(view),
  });
});

/** GET /memberships/me/photo — sa propre photo (après contrôle d'accès). */
export const getMyPhoto = asyncHandler(async (req, res) => {
  const memberId = requireMemberId(req);
  const { buffer, mimeType } = await readMemberPhoto(memberId);
  return sendImage(res, { buffer, mimeType });
});

/** GET /memberships/me/card/image — télécharger sa carte en JPG. */
export const downloadMyCardImage = asyncHandler(async (req, res) => {
  const memberId = requireMemberId(req);
  const view = await getMemberMembershipView(memberId);
  const { card } = currentCardOf(view);
  if (!card) {
    throw AppError.notFound('Aucune carte délivrée pour le moment.', 'CARD_NOT_FOUND');
  }
  const fullCard = await loadCardForImage(card.id);
  return sendCardImage(res, fullCard);
});
