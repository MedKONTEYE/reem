import { asyncHandler } from '../utils/asyncHandler.js';
import { created, ok, paginated } from '../utils/http.js';
import { hasPermission } from '../middlewares/authorize.js';
import {
  castVote,
  computeAndStoreTally,
  getBallot,
  getElectionResults,
  getParticipation,
  listElectionAudit,
  publishResults,
  verifyReceipt,
} from '../services/vote.service.js';

/** GET /elections/:id/ballot — postes et candidats pour l'électeur connecté. */
export const getBallotController = asyncHandler(async (req, res) => {
  const ballot = await getBallot(req.params.id, {
    userId: req.auth.userId,
    memberId: req.auth.memberId,
  });
  res.set('Cache-Control', 'private, no-store');
  return ok(res, ballot);
});

/** POST /elections/:id/vote — dépôt anonyme et transactionnel du bulletin. */
export const castVoteController = asyncHandler(async (req, res) => {
  const outcome = await castVote({
    electionId: req.params.id,
    userId: req.auth.userId,
    memberId: req.auth.memberId,
    choices: req.body.choices,
    req,
  });
  res.set('Cache-Control', 'private, no-store');
  return created(res, outcome);
});

/** GET /elections/:id/participation — compteur global, jamais les bulletins. */
export const getParticipationController = asyncHandler(async (req, res) => {
  const participation = await getParticipation(req.params.id);
  res.set('Cache-Control', 'private, no-store');
  return ok(res, participation);
});

/** POST /elections/:id/receipts/verify — vérifie la présence d'un bulletin. */
export const verifyReceiptController = asyncHandler(async (req, res) => {
  const result = await verifyReceipt(req.params.id, req.body.receiptCode);
  res.set('Cache-Control', 'private, no-store');
  return ok(res, result);
});

/** POST /elections/:id/tally — calcule et enregistre le décompte (non publié). */
export const computeTallyController = asyncHandler(async (req, res) => {
  const outcome = await computeAndStoreTally(req.params.id, {
    actorId: req.auth.userId,
    req,
  });
  const results = await getElectionResults(req.params.id, { viewerCanRead: true });
  return ok(res, {
    ...results,
    reconciliation: {
      ballotsCount: outcome.ballotsCount,
      participationsCount: outcome.participationsCount,
      reconciled: outcome.reconciled,
    },
  });
});

/** GET /elections/:id/results — publiés en public, ou lecture commission. */
export const getResultsController = asyncHandler(async (req, res) => {
  const viewerCanRead = hasPermission(req, 'elections:read');
  const results = await getElectionResults(req.params.id, { viewerCanRead });
  return ok(res, results);
});

/** POST /elections/:id/results/publish — fige et publie les résultats. */
export const publishResultsController = asyncHandler(async (req, res) => {
  await publishResults(req.params.id, { actorId: req.auth.userId, req });
  const results = await getElectionResults(req.params.id, { viewerCanRead: true });
  return ok(res, results);
});

/** GET /elections/:id/audit — journal d'audit de l'élection. */
export const listAuditController = asyncHandler(async (req, res) => {
  const result = await listElectionAudit(req.params.id, req.query);
  return paginated(res, result);
});
