import { Router } from 'express';
import { authenticate, optionalAuthenticate } from '../middlewares/authenticate.js';
import { authorize } from '../middlewares/authorize.js';
import { csrfGuard } from '../middlewares/csrf.js';
import { validate, requireParam } from '../middlewares/validate.js';
import { voteLimiter } from '../middlewares/rateLimits.js';
import {
  createElectionSchema,
  updateElectionSchema,
  createPositionSchema,
  updatePositionSchema,
  listElectionsQuerySchema,
  listVotersQuerySchema,
  importVotersSchema,
  castVoteSchema,
  verifyReceiptSchema,
  auditQuerySchema,
  createCandidacySchema,
} from '../validators/elections.js';
import {
  listElectionsController,
  getElectionController,
  createElectionController,
  updateElectionController,
  createPositionController,
  updatePositionController,
  transitionElectionController,
  listVotersController,
  importVotersController,
  approveVoterController,
  revokeVoterController,
} from '../controllers/election.controller.js';
import {
  getBallotController,
  castVoteController,
  getParticipationController,
  verifyReceiptController,
  computeTallyController,
  getResultsController,
  publishResultsController,
  listAuditController,
} from '../controllers/vote.controller.js';
import {
  createCandidacyController,
  listCandidatesController,
  listMyCandidaciesController,
} from '../controllers/candidacy.controller.js';

const router = Router();

router.use(csrfGuard);

// ---------------------------------------------------------------------------
// Lecture publique (enrichie pour la commission avec elections:read)
// ---------------------------------------------------------------------------
router.get(
  '/',
  optionalAuthenticate,
  validate({ query: listElectionsQuerySchema }),
  listElectionsController,
);
router.get('/:slug', optionalAuthenticate, getElectionController);
router.get('/:id/candidates', requireParam('id'), listCandidatesController);

// ---------------------------------------------------------------------------
// Paramétrage (commission électorale)
// ---------------------------------------------------------------------------
router.post(
  '/',
  authenticate,
  authorize('elections:manage'),
  validate({ body: createElectionSchema }),
  createElectionController,
);
router.patch(
  '/:id',
  authenticate,
  authorize('elections:manage'),
  requireParam('id'),
  validate({ body: updateElectionSchema }),
  updateElectionController,
);
router.post(
  '/:id/positions',
  authenticate,
  authorize('elections:manage'),
  requireParam('id'),
  validate({ body: createPositionSchema }),
  createPositionController,
);
router.patch(
  '/:id/positions/:positionId',
  authenticate,
  authorize('elections:manage'),
  requireParam('id'),
  requireParam('positionId'),
  validate({ body: updatePositionSchema }),
  updatePositionController,
);

// ---------------------------------------------------------------------------
// Candidatures (dépôt par le candidat)
// ---------------------------------------------------------------------------
router.post(
  '/:id/candidacies',
  authenticate,
  authorize('candidacies:submit'),
  requireParam('id'),
  validate({ body: createCandidacySchema }),
  createCandidacyController,
);
router.get(
  '/:id/candidacies/me',
  authenticate,
  requireParam('id'),
  listMyCandidaciesController,
);

// ---------------------------------------------------------------------------
// Transitions de statut
// ---------------------------------------------------------------------------
router.post(
  '/:id/open-candidacies',
  authenticate,
  authorize('elections:open'),
  requireParam('id'),
  transitionElectionController('openCandidacies'),
);
router.post(
  '/:id/close-candidacies',
  authenticate,
  authorize('elections:open'),
  requireParam('id'),
  transitionElectionController('closeCandidacies'),
);
router.post(
  '/:id/open-voting',
  authenticate,
  authorize('elections:open'),
  requireParam('id'),
  transitionElectionController('openVoting'),
);
router.post(
  '/:id/close-voting',
  authenticate,
  authorize('elections:close'),
  requireParam('id'),
  transitionElectionController('closeVoting'),
);
router.post(
  '/:id/archive',
  authenticate,
  authorize('elections:manage'),
  requireParam('id'),
  transitionElectionController('archive'),
);

// ---------------------------------------------------------------------------
// Corps électoral
// ---------------------------------------------------------------------------
router.get(
  '/:id/voters',
  authenticate,
  authorize('elections:voters_manage'),
  requireParam('id'),
  validate({ query: listVotersQuerySchema }),
  listVotersController,
);
router.post(
  '/:id/voters/import',
  authenticate,
  authorize('elections:voters_manage'),
  requireParam('id'),
  validate({ body: importVotersSchema }),
  importVotersController,
);
router.post(
  '/:id/voters/:voterId/approve',
  authenticate,
  authorize('elections:voters_manage'),
  requireParam('id'),
  requireParam('voterId'),
  approveVoterController,
);
router.post(
  '/:id/voters/:voterId/revoke',
  authenticate,
  authorize('elections:voters_manage'),
  requireParam('id'),
  requireParam('voterId'),
  revokeVoterController,
);

// ---------------------------------------------------------------------------
// Vote (électeur approuvé)
// ---------------------------------------------------------------------------
router.get(
  '/:id/ballot',
  authenticate,
  requireParam('id'),
  getBallotController,
);
router.post(
  '/:id/vote',
  authenticate,
  voteLimiter,
  requireParam('id'),
  validate({ body: castVoteSchema }),
  castVoteController,
);
router.get(
  '/:id/participation',
  authenticate,
  authorize('elections:read'),
  requireParam('id'),
  getParticipationController,
);
router.post(
  '/:id/receipts/verify',
  voteLimiter,
  requireParam('id'),
  validate({ body: verifyReceiptSchema }),
  verifyReceiptController,
);

// ---------------------------------------------------------------------------
// Décompte, résultats, audit
// ---------------------------------------------------------------------------
router.post(
  '/:id/tally',
  authenticate,
  authorize('elections:close'),
  requireParam('id'),
  computeTallyController,
);
router.get(
  '/:id/results',
  optionalAuthenticate,
  requireParam('id'),
  getResultsController,
);
router.post(
  '/:id/results/publish',
  authenticate,
  authorize('elections:results_publish'),
  requireParam('id'),
  publishResultsController,
);
router.get(
  '/:id/audit',
  authenticate,
  authorize('elections:results_audit'),
  requireParam('id'),
  validate({ query: auditQuerySchema }),
  listAuditController,
);

export default router;
