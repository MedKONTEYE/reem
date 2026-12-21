import { prisma } from '../config/prisma.js';
import { AppError } from '../utils/AppError.js';
import {
  assertVotingWindow,
  computeParticipationRate,
  computeTally,
  normalizeReceiptCode,
  roundToTimeSlot,
  validateChoices,
} from '../utils/scrutin.js';
import {
  buildReceiptCode,
  deriveVoteHashes,
  generateVoteToken,
} from '../utils/voteToken.js';
import { recordAudit } from './auth.service.js';
import { findElectionOrThrow, lockElectionForUpdate } from './election.service.js';

/**
 * Service de vote et de dépouillement.
 *
 * Garanties (voir documentation/SECURITE-SCRUTIN.md) :
 *   - un bulletin par membre et par élection (contrainte unique + transaction) ;
 *   - jeton à usage unique créé et consommé dans la même transaction, jamais
 *     exposé ni stocké en clair ; deux empreintes HMAC distinctes ;
 *   - bulletin sans aucune référence au membre ni au jeton en clair ;
 *   - verrouillage de la ligne élection pendant le vote (sérialise avec la
 *     clôture du scrutin) ;
 *   - décompte idempotent, publication conditionnée à la réconciliation
 *     bulletins / participations ;
 *   - aucune route ne retourne le contenu d'un bulletin individuel.
 */

const BALLOT_SELECT = {
  id: true,
  submittedAt: true,
};

function uniqueViolation(error) {
  return error?.code === 'P2002';
}

/** Carte de membre réellement utilisable à l'instant du vote. */
function validMembershipCardWhere(now) {
  return {
    status: 'VALID',
    supersededAt: null,
    expiresAt: { gt: now },
    membership: { status: 'ACTIVE', expiresAt: { gt: now } },
  };
}

/**
 * Contrôle l'accès au vote selon `election.voterPolicy` :
 *   - VOTER_LIST   : membre présent sur la liste électorale au statut APPROVED ;
 *   - ALL_ACCOUNTS : tout compte actif authentifié (même sans dossier de membre) ;
 *   - MEMBER_CARD  : compte dont le membre possède une carte de membre VALID,
 *                    non supplantée, non expirée, rattachée à une adhésion active.
 */
async function assertVoterEligibility(client, election, { userId, memberId }, now) {
  const policy = election.voterPolicy ?? 'VOTER_LIST';

  if (policy === 'ALL_ACCOUNTS') {
    const user = await client.user.findUnique({
      where: { id: userId },
      select: { status: true, deletedAt: true },
    });
    if (!user || user.deletedAt || user.status !== 'ACTIVE') {
      throw AppError.forbidden('Seul un compte actif peut voter à cette élection.', 'NOT_ELIGIBLE');
    }
    return { memberId: memberId ?? null };
  }

  if (!memberId) {
    throw AppError.forbidden(
      policy === 'MEMBER_CARD'
        ? 'Une carte de membre valide est requise pour voter à cette élection.'
        : 'Vous n’êtes pas inscrit sur la liste électorale approuvée pour cette élection.',
      'NOT_ELIGIBLE',
    );
  }

  if (policy === 'MEMBER_CARD') {
    const member = await client.member.findFirst({
      where: {
        id: memberId,
        userId,
        membershipCards: { some: validMembershipCardWhere(now) },
      },
      select: { id: true },
    });
    if (!member) {
      throw AppError.forbidden(
        'Une carte de membre valide est requise pour voter à cette élection.',
        'NOT_ELIGIBLE',
      );
    }
    return { memberId };
  }

  // Politique par défaut : liste électorale approuvée par la commission.
  const voter = await client.voter.findFirst({
    where: {
      electionId: election.id,
      memberId,
      status: 'APPROVED',
      member: { userId },
    },
    select: { id: true },
  });
  if (!voter) {
    throw AppError.forbidden(
      'Vous n’êtes pas inscrit sur la liste électorale approuvée pour cette élection.',
      'NOT_ELIGIBLE',
    );
  }
  return { memberId };
}

// ---------------------------------------------------------------------------
// Bulletin (électeur)
// ---------------------------------------------------------------------------

/**
 * Retourne les postes et candidats validés pour l'électeur connecté.
 * Refuse l'accès si le scrutin n'est pas ouvert, si le membre n'est pas sur
 * la liste approuvée, ou fournit `hasVoted` sans révéler le bulletin.
 */
export async function getBallot(electionId, { userId, memberId }) {
  if (!userId) {
    throw AppError.forbidden('Seuls les comptes autorisés peuvent voter.', 'NOT_ELIGIBLE');
  }

  const election = await prisma.election.findUnique({
    where: { id: electionId },
    select: {
      id: true,
      slug: true,
      title: true,
      description: true,
      mode: true,
      status: true,
      voterPolicy: true,
      opensAt: true,
      closesAt: true,
      allowPartialVote: true,
      allowBlankVote: true,
      maxChoicesPerPosition: true,
    },
  });
  if (!election || election.status === 'DRAFT') {
    throw AppError.notFound('Élection introuvable.', 'ELECTION_NOT_FOUND');
  }

  const now = new Date();
  assertVotingWindow(election, now);
  await assertVoterEligibility(prisma, election, { userId, memberId }, now);

  const [positions, participation] = await Promise.all([
    prisma.electionPosition.findMany({
      where: { electionId, isActive: true },
      orderBy: [{ order: 'asc' }, { createdAt: 'asc' }],
      include: {
        candidates: {
          where: { status: 'VALIDATED', withdrawnAt: null },
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
          select: {
            id: true,
            positionId: true,
            listId: true,
            headline: true,
            presentation: true,
            program: true,
            vision: true,
            member: { select: { firstName: true, lastName: true } },
          },
        },
      },
    }),
    prisma.voteParticipation.findUnique({
      where: { electionId_userId: { electionId, userId } },
      select: { createdAt: true },
    }),
  ]);

  return {
    election: {
      id: election.id,
      slug: election.slug,
      title: election.title,
      description: election.description ?? null,
      mode: election.mode,
      status: election.status,
      voterPolicy: election.voterPolicy ?? 'VOTER_LIST',
      opensAt: election.opensAt,
      closesAt: election.closesAt,
      allowPartialVote: election.allowPartialVote,
      allowBlankVote: election.allowBlankVote,
      maxChoicesPerPosition: election.maxChoicesPerPosition,
    },
    hasVoted: Boolean(participation),
    votedAt: participation?.createdAt ?? null,
    positions: positions.map((position) => ({
      id: position.id,
      title: position.title,
      description: position.description ?? null,
      order: position.order,
      seats: position.seats,
      mode: position.mode ?? election.mode,
      maxChoices: position.maxChoices,
      candidates: position.candidates.map((candidate) => ({
        id: candidate.id,
        positionId: candidate.positionId,
        listId: candidate.listId ?? null,
        headline: candidate.headline ?? null,
        presentation: candidate.presentation ?? null,
        program: candidate.program ?? null,
        vision: candidate.vision ?? null,
        firstName: candidate.member?.firstName ?? null,
        lastName: candidate.member?.lastName ?? null,
      })),
    })),
  };
}

// ---------------------------------------------------------------------------
// Dépôt du bulletin (transaction unique)
// ---------------------------------------------------------------------------

/**
 * Dépose un bulletin anonyme.
 *
 * Ordre transactionnel :
 *   1. verrou sur l'élection + statut VOTING_OPEN + fenêtre horaire ;
 *   2. éligibilité selon `voterPolicy` (liste, tout compte, carte de membre) ;
 *   3. refus immédiat si participation existante ;
 *   4. validation des choix contre les postes/candidats validés ;
 *   5. participation (unique election_id, user_id) — réserve le droit de vote ;
 *   6. jeton aléatoire : hachages HMAC dérivés, ligne `voting_tokens` déjà
 *      consommée (le jeton en clair n'est jamais écrit) ;
 *   7. bulletin + lignes, sans aucun lien avec le votant ; code de reçu.
 */
export async function castVote({ electionId, userId, memberId, choices, req }) {
  if (!userId) {
    throw AppError.forbidden('Seuls les comptes autorisés peuvent voter.', 'NOT_ELIGIBLE');
  }

  const outcome = await prisma.$transaction(async (tx) => {
    await lockElectionForUpdate(tx, electionId);

    const election = await tx.election.findUnique({
      where: { id: electionId },
      include: {
        positions: {
          where: { isActive: true },
          orderBy: [{ order: 'asc' }, { createdAt: 'asc' }],
        },
      },
    });
    if (!election) throw AppError.notFound('Élection introuvable.', 'ELECTION_NOT_FOUND');

    const now = new Date();
    assertVotingWindow(election, now);

    // Horodatage commun arrondi à un créneau de 15 minutes : empêche de relier
    // une participation, un jeton et un bulletin par égalité à la milliseconde.
    const recordedAt = roundToTimeSlot(now, 15, election.opensAt);

    const eligibility = await assertVoterEligibility(
      tx,
      election,
      { userId, memberId },
      now,
    );

    const existing = await tx.voteParticipation.findUnique({
      where: { electionId_userId: { electionId, userId } },
      select: { id: true },
    });
    if (existing) {
      throw AppError.conflict('Vous avez déjà voté pour cette élection.', 'ALREADY_VOTED');
    }

    const candidates = await tx.candidate.findMany({
      where: { electionId, status: 'VALIDATED', withdrawnAt: null },
      select: { id: true, positionId: true, listId: true, status: true, withdrawnAt: true },
    });

    const lines = validateChoices(election, election.positions, candidates, choices);

    const token = generateVoteToken();
    const { tokenHash, ballotDigest } = deriveVoteHashes(token);
    const receiptCode = buildReceiptCode(ballotDigest);

    try {
      await tx.voteParticipation.create({
        data: {
          electionId,
          userId,
          memberId: eligibility.memberId ?? null,
          createdAt: recordedAt,
        },
      });
    } catch (error) {
      if (uniqueViolation(error)) {
        throw AppError.conflict('Vous avez déjà voté pour cette élection.', 'ALREADY_VOTED');
      }
      throw error;
    }

    try {
      await tx.votingToken.create({
        data: {
          electionId,
          tokenHash,
          issuedAt: recordedAt,
          consumedAt: recordedAt,
          expiresAt: election.closesAt,
        },
      });
    } catch (error) {
      if (uniqueViolation(error)) {
        throw AppError.conflict('Jeton de vote invalide.', 'VOTE_TOKEN_INVALID');
      }
      throw error;
    }

    let ballot;
    try {
      ballot = await tx.ballot.create({
        data: {
          electionId,
          tokenDigest: ballotDigest,
          receiptCode,
          submittedAt: recordedAt,
          ...(lines.length > 0 ? { lines: { create: lines } } : {}),
        },
        select: BALLOT_SELECT,
      });
    } catch (error) {
      if (uniqueViolation(error)) {
        throw AppError.conflict('Jeton de vote invalide.', 'VOTE_TOKEN_INVALID');
      }
      throw error;
    }

    return {
      ballotId: ballot.id,
      receiptCode,
      submittedAt: ballot.submittedAt,
    };
  });

  // Trace anonyme : jamais l'identité du votant, jamais le choix, jamais le reçu.
  await recordAudit({
    action: 'BALLOT_CAST',
    entityType: 'election',
    entityId: electionId,
    req,
  });

  return outcome;
}

// ---------------------------------------------------------------------------
// Participation & vérification du reçu (sans jamais lire un bulletin)
// ---------------------------------------------------------------------------

export async function getParticipationCounts(electionId) {
  const election = await findElectionOrThrow(electionId);
  const now = new Date();

  let eligibleCount;
  if (election.voterPolicy === 'ALL_ACCOUNTS') {
    eligibleCount = await prisma.user.count({
      where: { status: 'ACTIVE', deletedAt: null },
    });
  } else if (election.voterPolicy === 'MEMBER_CARD') {
    eligibleCount = await prisma.member.count({
      where: {
        user: { status: 'ACTIVE', deletedAt: null },
        membershipCards: { some: validMembershipCardWhere(now) },
      },
    });
  } else {
    eligibleCount = await prisma.voter.count({ where: { electionId, status: 'APPROVED' } });
  }

  const [votesCast, ballotsCount] = await Promise.all([
    prisma.voteParticipation.count({ where: { electionId } }),
    prisma.ballot.count({ where: { electionId } }),
  ]);
  return {
    eligibleCount,
    votesCast,
    ballotsCount,
    participationRate: computeParticipationRate(votesCast, eligibleCount),
    reconciled: ballotsCount === votesCast,
  };
}

export async function getParticipation(electionId) {
  return getParticipationCounts(electionId);
}

/**
 * Vérifie la présence d'un bulletin à partir du code de reçu.
 * Ne retourne jamais le contenu du bulletin.
 */
export async function verifyReceipt(electionId, rawReceiptCode) {
  await findElectionOrThrow(electionId);

  const receiptCode = normalizeReceiptCode(rawReceiptCode);
  if (!receiptCode) return { valid: false };

  const ballot = await prisma.ballot.findUnique({
    where: { receiptCode },
    select: { id: true, electionId: true, submittedAt: true },
  });
  if (!ballot || ballot.electionId !== electionId) return { valid: false };

  return {
    valid: true,
    ballotId: ballot.id,
    submittedAt: ballot.submittedAt,
  };
}

// ---------------------------------------------------------------------------
// Décompte, publication, audit
// ---------------------------------------------------------------------------

/**
 * Calcule et enregistre le décompte (idempotent) après clôture.
 * Supprime puis réinsère `election_results` dans une seule transaction.
 */
export async function computeAndStoreTally(electionId, { actorId, req }) {
  const outcome = await prisma.$transaction(async (tx) => {
    await lockElectionForUpdate(tx, electionId);

    const election = await tx.election.findUnique({
      where: { id: electionId },
      include: { positions: true },
    });
    if (!election) throw AppError.notFound('Élection introuvable.', 'ELECTION_NOT_FOUND');

    if (election.status === 'RESULTS_PUBLISHED') {
      throw AppError.conflict(
        'Les résultats sont déjà publiés et ne peuvent plus être recalculés.',
        'RESULTS_ALREADY_PUBLISHED',
      );
    }
    if (election.status !== 'CLOSED') {
      throw AppError.conflict(
        'Le décompte n’est possible qu’après la clôture du scrutin.',
        'ELECTION_NOT_CLOSED',
      );
    }

    const [candidates, ballotLines, ballotsCount, participationsCount] = await Promise.all([
      tx.candidate.findMany({
        where: { electionId, status: 'VALIDATED', withdrawnAt: null },
        select: { id: true, positionId: true, listId: true, status: true, withdrawnAt: true },
      }),
      tx.ballotLine.findMany({
        where: { ballot: { electionId } },
        select: { positionId: true, candidateId: true, rank: true },
      }),
      tx.ballot.count({ where: { electionId } }),
      tx.voteParticipation.count({ where: { electionId } }),
    ]);

    const rows = computeTally({
      positions: election.positions,
      candidates,
      ballotLines,
    });

    const computedAt = new Date();
    await tx.electionResult.deleteMany({ where: { electionId } });
    if (rows.length > 0) {
      await tx.electionResult.createMany({
        data: rows.map((row) => ({
          electionId,
          ...row,
          computedAt,
          publishedAt: null,
        })),
      });
    }

    return {
      rows,
      ballotsCount,
      participationsCount,
      reconciled: ballotsCount === participationsCount,
    };
  });

  await recordAudit({
    actorId,
    action: 'ELECTION_TALLY_COMPUTED',
    entityType: 'election',
    entityId: electionId,
    req,
    metadata: {
      results: outcome.rows.length,
      ballotsCount: outcome.ballotsCount,
      participationsCount: outcome.participationsCount,
      reconciled: outcome.reconciled,
    },
  });

  return outcome;
}

/**
 * Publie les résultats figés. Refuse si le décompte n'a pas été calculé ou si
 * le nombre de bulletins diffère du nombre de participations.
 */
export async function publishResults(electionId, { actorId, req }) {
  const publishedAt = await prisma.$transaction(async (tx) => {
    await lockElectionForUpdate(tx, electionId);

    const election = await tx.election.findUnique({ where: { id: electionId } });
    if (!election) throw AppError.notFound('Élection introuvable.', 'ELECTION_NOT_FOUND');

    if (election.status === 'RESULTS_PUBLISHED' || election.resultsPublishedAt) {
      throw AppError.conflict('Les résultats de cette élection sont déjà publiés.', 'RESULTS_ALREADY_PUBLISHED');
    }

    const targetStatus = 'CLOSED';
    const nextStatus = 'RESULTS_PUBLISHED';
    if (election.status !== targetStatus) {
      throw AppError.conflict(
        'Seuls les résultats d’un scrutin clôturé peuvent être publiés.',
        'INVALID_ELECTION_STATUS',
      );
    }

    const resultsCount = await tx.electionResult.count({ where: { electionId } });
    if (resultsCount === 0) {
      throw AppError.conflict(
        'Le décompte doit être calculé avant la publication des résultats.',
        'RESULTS_NOT_COMPUTED',
      );
    }

    const [ballotsCount, participationsCount] = await Promise.all([
      tx.ballot.count({ where: { electionId } }),
      tx.voteParticipation.count({ where: { electionId } }),
    ]);
    if (ballotsCount !== participationsCount) {
      throw AppError.conflict(
        'Publication impossible : le nombre de bulletins diffère du nombre de participations.',
        'ELECTION_NOT_RECONCILED',
      );
    }

    const now = new Date();
    await tx.election.update({
      where: { id: electionId },
      data: { status: nextStatus, resultsPublishedAt: now },
    });
    await tx.electionResult.updateMany({
      where: { electionId },
      data: { publishedAt: now },
    });
    return now;
  });

  await recordAudit({
    actorId,
    action: 'ELECTION_RESULTS_PUBLISHED',
    entityType: 'election',
    entityId: electionId,
    req,
    metadata: { publishedAt: publishedAt.toISOString() },
  });

  return publishedAt;
}

/**
 * Retourne les résultats agrégés (jamais les bulletins individuels).
 * En lecture publique, seuls les résultats publiés sont accessibles.
 */
export async function getElectionResults(electionId, { viewerCanRead = false } = {}) {
  const election = await prisma.election.findUnique({
    where: { id: electionId },
    select: {
      id: true,
      slug: true,
      title: true,
      description: true,
      mode: true,
      status: true,
      voterPolicy: true,
      opensAt: true,
      closesAt: true,
      resultsPublishedAt: true,
      archivedAt: true,
    },
  });
  if (!election) throw AppError.notFound('Élection introuvable.', 'ELECTION_NOT_FOUND');

  const published = Boolean(election.resultsPublishedAt);
  if (!viewerCanRead) {
    if (election.status === 'DRAFT') {
      throw AppError.notFound('Élection introuvable.', 'ELECTION_NOT_FOUND');
    }
    if (!published) {
      throw AppError.forbidden('Les résultats de cette élection ne sont pas encore publiés.', 'RESULTS_NOT_PUBLISHED');
    }
  }

  const results = await prisma.electionResult.findMany({
    where: {
      electionId,
      ...(!viewerCanRead ? { publishedAt: { not: null } } : {}),
    },
    orderBy: [{ positionId: 'asc' }, { rank: 'asc' }],
    include: {
      position: { select: { id: true, title: true, seats: true, mode: true, order: true } },
      candidate: {
        select: {
          id: true,
          headline: true,
          listId: true,
          member: { select: { firstName: true, lastName: true } },
        },
      },
    },
  });

  const grouped = new Map();
  for (const row of results) {
    if (!grouped.has(row.positionId)) {
      grouped.set(row.positionId, {
        position: {
          id: row.position.id,
          title: row.position.title,
          seats: row.position.seats,
          mode: row.position.mode,
          order: row.position.order,
        },
        candidates: [],
      });
    }
    grouped.get(row.positionId).candidates.push({
      candidateId: row.candidateId,
      listId: row.candidate.listId ?? row.listId ?? null,
      headline: row.candidate.headline ?? null,
      firstName: row.candidate.member?.firstName ?? null,
      lastName: row.candidate.member?.lastName ?? null,
      votes: row.votes,
      percentage: Number(row.percentage),
      rank: row.rank,
      isElected: row.isElected,
      publishedAt: row.publishedAt ?? null,
      computedAt: row.computedAt,
    });
  }

  const positions = [...grouped.values()].sort(
    (a, b) => (a.position.order ?? 0) - (b.position.order ?? 0) || String(a.position.id).localeCompare(String(b.position.id)),
  );
  for (const position of positions) {
    position.candidates.sort((a, b) => a.rank - b.rank);
  }

  const participation = await getParticipationCounts(electionId);

  return {
    election: {
      id: election.id,
      slug: election.slug,
      title: election.title,
      description: election.description ?? null,
      mode: election.mode,
      status: election.status,
      voterPolicy: election.voterPolicy ?? 'VOTER_LIST',
      opensAt: election.opensAt,
      closesAt: election.closesAt,
      resultsPublishedAt: election.resultsPublishedAt ?? null,
      archivedAt: election.archivedAt ?? null,
    },
    published,
    computed: results.length > 0,
    positions,
    participation,
  };
}

export async function listElectionAudit(electionId, query) {
  await findElectionOrThrow(electionId);
  const page = query.page ?? 1;
  const limit = query.limit ?? 50;
  const where = { entityType: 'election', entityId: electionId };

  const [total, logs] = await Promise.all([
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: (page - 1) * limit,
      take: limit,
      include: { actor: { select: { id: true, email: true } } },
    }),
  ]);

  return {
    items: logs.map((log) => ({
      id: log.id,
      action: log.action,
      actorId: log.actorId ?? null,
      actorEmail: log.actor?.email ?? null,
      metadata: log.metadata ?? null,
      createdAt: log.createdAt,
    })),
    total,
    page,
    limit,
  };
}
