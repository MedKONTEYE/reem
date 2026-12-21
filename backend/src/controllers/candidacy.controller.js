import { asyncHandler } from '../utils/asyncHandler.js';
import { created, ok } from '../utils/http.js';
import {
  listElectionCandidates,
  listMyCandidacies,
  rejectCandidacy,
  submitCandidacy,
  submitCandidacyApplication,
  updateCandidacy,
  validateCandidacy,
} from '../services/candidacy.service.js';

/** POST /elections/:id/candidacies — créer un brouillon de candidature. */
export const createCandidacyController = asyncHandler(async (req, res) => {
  const candidacy = await submitCandidacy(req.params.id, req.body, {
    userId: req.auth.userId,
    memberId: req.auth.memberId,
    req,
  });
  return created(res, { candidacy });
});

/** GET /elections/:id/candidacies/me — suivre ses propres candidatures. */
export const listMyCandidaciesController = asyncHandler(async (req, res) => {
  const candidacies = await listMyCandidacies(req.params.id, req.auth.userId);
  return ok(res, { candidacies });
});

/** PATCH /candidacies/:id — modifier un brouillon ou une candidature rejetée. */
export const updateCandidacyController = asyncHandler(async (req, res) => {
  const candidacy = await updateCandidacy(req.params.id, req.body, {
    userId: req.auth.userId,
    req,
  });
  return ok(res, { candidacy });
});

/** POST /candidacies/:id/submit — soumettre sa candidature à la commission. */
export const submitCandidacyController = asyncHandler(async (req, res) => {
  const candidacy = await submitCandidacyApplication(req.params.id, {
    userId: req.auth.userId,
    req,
  });
  return ok(res, { candidacy });
});

/** GET /elections/:id/candidates — candidats validés, lecture publique. */
export const listCandidatesController = asyncHandler(async (req, res) => {
  const result = await listElectionCandidates(req.params.id);
  return ok(res, result);
});

/** POST /candidacies/:id/validate — validation par la commission. */
export const validateCandidacyController = asyncHandler(async (req, res) => {
  const candidacy = await validateCandidacy(req.params.id, {
    actorId: req.auth.userId,
    req,
  });
  return ok(res, { candidacy });
});

/** POST /candidacies/:id/reject — rejet motivé par la commission. */
export const rejectCandidacyController = asyncHandler(async (req, res) => {
  const candidacy = await rejectCandidacy(req.params.id, req.body.reason, {
    actorId: req.auth.userId,
    req,
  });
  return ok(res, { candidacy });
});
