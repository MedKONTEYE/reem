import { asyncHandler } from '../utils/asyncHandler.js';
import { created, ok, paginated } from '../utils/http.js';
import { hasPermission } from '../middlewares/authorize.js';
import {
  createElection,
  createPosition,
  decideVoter,
  getElectionDetail,
  importVoters,
  listElections,
  listVoters,
  serializeElection,
  transitionElection,
  updateElection,
  updatePosition,
} from '../services/election.service.js';

// ---------------------------------------------------------------------------
// Lecture (publique ou commission)
// ---------------------------------------------------------------------------

export const listElectionsController = asyncHandler(async (req, res) => {
  const canReadAll = hasPermission(req, 'elections:read');
  const result = await listElections({ query: req.query, canReadAll });
  return paginated(res, result);
});

export const getElectionController = asyncHandler(async (req, res) => {
  const canReadAll = hasPermission(req, 'elections:read');
  const election = await getElectionDetail(req.params.slug, { canReadAll });
  return ok(res, { election: serializeElection(election, { admin: canReadAll }) });
});

// ---------------------------------------------------------------------------
// Paramétrage
// ---------------------------------------------------------------------------

export const createElectionController = asyncHandler(async (req, res) => {
  const election = await createElection(req.body, { actorId: req.auth.userId, req });
  return created(res, { election: serializeElection(election, { admin: true }) });
});

export const updateElectionController = asyncHandler(async (req, res) => {
  const election = await updateElection(req.params.id, req.body, {
    actorId: req.auth.userId,
    req,
  });
  return ok(res, { election: serializeElection(election, { admin: true }) });
});

export const createPositionController = asyncHandler(async (req, res) => {
  const position = await createPosition(req.params.id, req.body, {
    actorId: req.auth.userId,
    req,
  });
  return created(res, { position });
});

export const updatePositionController = asyncHandler(async (req, res) => {
  const position = await updatePosition(req.params.id, req.params.positionId, req.body, {
    actorId: req.auth.userId,
    req,
  });
  return ok(res, { position });
});

// ---------------------------------------------------------------------------
// Transitions de statut
// ---------------------------------------------------------------------------

export function transitionElectionController(action) {
  return asyncHandler(async (req, res) => {
    const election = await transitionElection(req.params.id, action, {
      actorId: req.auth.userId,
      req,
    });
    return ok(res, { election: serializeElection(election, { admin: true }) });
  });
}

// ---------------------------------------------------------------------------
// Corps électoral
// ---------------------------------------------------------------------------

export const listVotersController = asyncHandler(async (req, res) => {
  const result = await listVoters(req.params.id, req.query);
  return paginated(res, result);
});

export const importVotersController = asyncHandler(async (req, res) => {
  const result = await importVoters(req.params.id, req.body, {
    actorId: req.auth.userId,
    req,
  });
  return ok(res, result);
});

function serializeVoterDecision(voter) {
  return {
    id: voter.id,
    status: voter.status,
    approvedAt: voter.approvedAt ?? null,
    revokedAt: voter.revokedAt ?? null,
  };
}

export const approveVoterController = asyncHandler(async (req, res) => {
  const voter = await decideVoter(req.params.id, req.params.voterId, 'approve', {
    actorId: req.auth.userId,
    req,
  });
  return ok(res, { voter: serializeVoterDecision(voter) });
});

export const revokeVoterController = asyncHandler(async (req, res) => {
  const voter = await decideVoter(req.params.id, req.params.voterId, 'revoke', {
    actorId: req.auth.userId,
    req,
  });
  return ok(res, { voter: serializeVoterDecision(voter) });
});
