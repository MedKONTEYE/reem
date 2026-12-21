import { prisma } from '../config/prisma.js';
import { AppError } from '../utils/AppError.js';
import {
  assertScheduleOrder,
  evaluateEligibility,
  nextElectionStatus,
  parseVoterCsv,
} from '../utils/scrutin.js';
import { recordAudit } from './auth.service.js';

/**
 * Service de paramétrage des élections et du corps électoral.
 *
 * Les transitions de statut sont sérialisées par un verrou de ligne
 * (`SELECT ... FOR UPDATE`) et conditionnelles sur le statut courant : deux
 * administrateurs ne peuvent pas ouvrir/clôturer le scrutin en même temps.
 * Toute action de configuration est journalisée dans `audit_logs`.
 */

const SCHEDULE_FIELDS = ['candidacyOpensAt', 'candidacyClosesAt', 'opensAt', 'closesAt'];
const EDITABLE_FIELDS = [
  'slug',
  'title',
  'description',
  'mode',
  'voterPolicy',
  ...SCHEDULE_FIELDS,
  'eligibilityRules',
  'allowPartialVote',
  'allowBlankVote',
  'maxChoicesPerPosition',
];

const CANDIDATE_PUBLIC_SELECT = {
  id: true,
  positionId: true,
  listId: true,
  headline: true,
  presentation: true,
  program: true,
  vision: true,
  member: { select: { firstName: true, lastName: true } },
};

const POSITION_INCLUDE = {
  orderBy: [{ order: 'asc' }, { createdAt: 'asc' }],
  include: {
    candidates: {
      where: { status: 'VALIDATED', withdrawnAt: null },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: CANDIDATE_PUBLIC_SELECT,
    },
  },
};

const ELECTION_ADMIN_INCLUDE = {
  positions: POSITION_INCLUDE,
};

const AUDIT_ACTIONS = {
  openCandidacies: 'ELECTION_CANDIDACIES_OPENED',
  closeCandidacies: 'ELECTION_CANDIDACIES_CLOSED',
  openVoting: 'ELECTION_VOTING_OPENED',
  closeVoting: 'ELECTION_VOTING_CLOSED',
  archive: 'ELECTION_ARCHIVED',
};

// ---------------------------------------------------------------------------
// Sérialisation
// ---------------------------------------------------------------------------

export function serializeCandidate(candidate) {
  return {
    id: candidate.id,
    positionId: candidate.positionId,
    listId: candidate.listId ?? null,
    headline: candidate.headline ?? null,
    presentation: candidate.presentation ?? null,
    program: candidate.program ?? null,
    vision: candidate.vision ?? null,
    firstName: candidate.member?.firstName ?? null,
    lastName: candidate.member?.lastName ?? null,
  };
}

export function serializePosition(position, { withCandidates = false } = {}) {
  const base = {
    id: position.id,
    electionId: position.electionId,
    title: position.title,
    description: position.description ?? null,
    order: position.order,
    seats: position.seats,
    mode: position.mode ?? null,
    maxChoices: position.maxChoices,
    isActive: position.isActive,
    createdAt: position.createdAt,
  };
  if (withCandidates) {
    base.candidates = (position.candidates ?? []).map(serializeCandidate);
  }
  return base;
}

export function serializeElectionSummary(election) {
  return {
    id: election.id,
    slug: election.slug,
    title: election.title,
    description: election.description ?? null,
    mode: election.mode,
    status: election.status,
    voterPolicy: election.voterPolicy ?? 'VOTER_LIST',
    candidacyOpensAt: election.candidacyOpensAt,
    candidacyClosesAt: election.candidacyClosesAt,
    opensAt: election.opensAt,
    closesAt: election.closesAt,
    resultsPublishedAt: election.resultsPublishedAt ?? null,
    archivedAt: election.archivedAt ?? null,
    createdAt: election.createdAt,
    updatedAt: election.updatedAt,
    ...(typeof election._count?.positions === 'number'
      ? { positionsCount: election._count.positions }
      : {}),
  };
}

export function serializeElection(election, { admin = false, includePositions = true } = {}) {
  if (!election) return null;
  const base = {
    ...serializeElectionSummary(election),
    allowPartialVote: election.allowPartialVote,
    allowBlankVote: election.allowBlankVote,
    maxChoicesPerPosition: election.maxChoicesPerPosition,
  };
  if (admin) {
    base.eligibilityRules = election.eligibilityRules ?? null;
    base.configLockedAt = election.configLockedAt ?? null;
    base.createdById = election.createdById ?? null;
  }
  if (includePositions && election.positions) {
    base.positions = election.positions
      .filter((position) => admin || position.isActive)
      .map((position) => serializePosition(position, { withCandidates: true }));
  }
  return base;
}

function serializeVoter(voter) {
  return {
    id: voter.id,
    status: voter.status,
    eligibilityNote: voter.eligibilityNote ?? null,
    approvedAt: voter.approvedAt ?? null,
    revokedAt: voter.revokedAt ?? null,
    createdAt: voter.createdAt,
    member: voter.member
      ? {
          id: voter.member.id,
          memberNumber: voter.member.memberNumber,
          firstName: voter.member.firstName,
          lastName: voter.member.lastName,
          level: voter.member.level,
          joinedYear: voter.member.joinedYear,
          status: voter.member.status,
          email: voter.member.user?.email ?? null,
        }
      : null,
  };
}

// ---------------------------------------------------------------------------
// Verrouillage & lecture
// ---------------------------------------------------------------------------

/**
 * Pose un verrou de ligne sur l'élection dans la transaction courante.
 * Toute transition de statut et tout dépôt de bulletin passent par ce verrou :
 * une clôture ne peut pas se glisser pendant un vote et inversement.
 */
export async function lockElectionForUpdate(tx, electionId) {
  const rows = await tx.$queryRaw`SELECT id FROM elections WHERE id = ${electionId} FOR UPDATE`;
  if (!Array.isArray(rows) || rows.length === 0) {
    throw AppError.notFound('Élection introuvable.', 'ELECTION_NOT_FOUND');
  }
  return true;
}

export async function findElectionOrThrow(electionId, client = prisma) {
  const election = await client.election.findUnique({ where: { id: electionId } });
  if (!election) throw AppError.notFound('Élection introuvable.', 'ELECTION_NOT_FOUND');
  return election;
}

export async function listElections({ query, canReadAll = false }) {
  const page = query.page ?? 1;
  const limit = query.limit ?? 20;

  let where;
  if (!canReadAll) {
    if (query.status === 'DRAFT') {
      return { items: [], total: 0, page, limit };
    }
    where = { status: query.status ?? { notIn: ['DRAFT'] } };
  } else if (query.status) {
    where = { status: query.status };
  } else {
    where = {};
  }

  const [total, elections] = await Promise.all([
    prisma.election.count({ where }),
    prisma.election.findMany({
      where,
      orderBy: [{ opensAt: 'desc' }, { createdAt: 'desc' }],
      skip: (page - 1) * limit,
      take: limit,
      select: {
        id: true,
        slug: true,
        title: true,
        description: true,
        mode: true,
        status: true,
        voterPolicy: true,
        candidacyOpensAt: true,
        candidacyClosesAt: true,
        opensAt: true,
        closesAt: true,
        resultsPublishedAt: true,
        archivedAt: true,
        createdAt: true,
        updatedAt: true,
        _count: { select: { positions: true } },
      },
    }),
  ]);

  return { items: elections.map(serializeElectionSummary), total, page, limit };
}

export async function getElectionDetail(slugOrId, { canReadAll = false } = {}) {
  if (typeof slugOrId !== 'string' || slugOrId.length < 2 || slugOrId.length > 200) {
    throw AppError.notFound('Élection introuvable.', 'ELECTION_NOT_FOUND');
  }

  const election = await prisma.election.findFirst({
    where: { OR: [{ id: slugOrId }, { slug: slugOrId }] },
    include: {
      positions: {
        ...POSITION_INCLUDE,
        ...(canReadAll ? {} : { where: { isActive: true } }),
      },
    },
  });

  if (!election || (!canReadAll && election.status === 'DRAFT')) {
    throw AppError.notFound('Élection introuvable.', 'ELECTION_NOT_FOUND');
  }

  return election;
}

// ---------------------------------------------------------------------------
// Paramétrage (administration)
// ---------------------------------------------------------------------------

export async function createElection(data, { actorId, req }) {
  assertScheduleOrder(data);

  const maxChoices = data.maxChoicesPerPosition ?? 1;
  let created;
  try {
    created = await prisma.$transaction(async (tx) => {
      const positions = (data.positions ?? []).map((position, index) => ({
        title: position.title,
        description: position.description ?? null,
        order: position.order ?? index,
        seats: position.seats ?? 1,
        mode: position.mode ?? null,
        maxChoices: position.maxChoices ?? maxChoices,
        isActive: position.isActive ?? true,
      }));

      return tx.election.create({
        data: {
          slug: data.slug,
          title: data.title,
          description: data.description ?? null,
          mode: data.mode ?? 'UNINOMINAL',
          voterPolicy: data.voterPolicy ?? 'VOTER_LIST',
          candidacyOpensAt: data.candidacyOpensAt,
          candidacyClosesAt: data.candidacyClosesAt,
          opensAt: data.opensAt,
          closesAt: data.closesAt,
          allowPartialVote: data.allowPartialVote ?? true,
          allowBlankVote: data.allowBlankVote ?? false,
          maxChoicesPerPosition: maxChoices,
          ...(data.eligibilityRules ? { eligibilityRules: data.eligibilityRules } : {}),
          createdById: actorId,
          ...(positions.length > 0 ? { positions: { create: positions } } : {}),
        },
        include: ELECTION_ADMIN_INCLUDE,
      });
    });
  } catch (error) {
    if (error?.code === 'P2002') {
      throw AppError.conflict(
        'Une élection avec ce slug ou un poste avec ce titre existe déjà.',
        'ELECTION_ALREADY_EXISTS',
      );
    }
    throw error;
  }

  await recordAudit({
    actorId,
    action: 'ELECTION_CREATED',
    entityType: 'election',
    entityId: created.id,
    req,
    metadata: { slug: created.slug, mode: created.mode },
  });

  return created;
}

export async function updateElection(electionId, data, { actorId, req }) {
  const updated = await prisma.$transaction(async (tx) => {
    await lockElectionForUpdate(tx, electionId);
    const election = await tx.election.findUnique({ where: { id: electionId } });
    if (!election) throw AppError.notFound('Élection introuvable.', 'ELECTION_NOT_FOUND');

    if (election.configLockedAt || election.status !== 'DRAFT') {
      throw AppError.conflict(
        'La configuration est verrouillée depuis l’ouverture des candidatures.',
        'ELECTION_LOCKED',
      );
    }

    const schedule = {
      candidacyOpensAt: data.candidacyOpensAt ?? election.candidacyOpensAt,
      candidacyClosesAt: data.candidacyClosesAt ?? election.candidacyClosesAt,
      opensAt: data.opensAt ?? election.opensAt,
      closesAt: data.closesAt ?? election.closesAt,
    };
    assertScheduleOrder(schedule);

    const updateData = {};
    for (const field of EDITABLE_FIELDS) {
      if (data[field] !== undefined) updateData[field] = data[field];
    }

    try {
      return await tx.election.update({
        where: { id: electionId },
        data: updateData,
        include: ELECTION_ADMIN_INCLUDE,
      });
    } catch (error) {
      if (error?.code === 'P2002') {
        throw AppError.conflict('Une élection avec ce slug existe déjà.', 'ELECTION_ALREADY_EXISTS');
      }
      throw error;
    }
  });

  await recordAudit({
    actorId,
    action: 'ELECTION_UPDATED',
    entityType: 'election',
    entityId: electionId,
    req,
    metadata: { fields: Object.keys(data) },
  });

  return updated;
}

async function assertElectionEditable(tx, electionId) {
  await lockElectionForUpdate(tx, electionId);
  const election = await tx.election.findUnique({ where: { id: electionId } });
  if (!election) throw AppError.notFound('Élection introuvable.', 'ELECTION_NOT_FOUND');
  if (election.configLockedAt || election.status !== 'DRAFT') {
    throw AppError.conflict(
      'La configuration est verrouillée depuis l’ouverture des candidatures.',
      'ELECTION_LOCKED',
    );
  }
  return election;
}

export async function createPosition(electionId, data, { actorId, req }) {
  let position;
  try {
    position = await prisma.$transaction(async (tx) => {
      const election = await assertElectionEditable(tx, electionId);
      return tx.electionPosition.create({
        data: {
          electionId,
          title: data.title,
          description: data.description ?? null,
          order: data.order ?? 0,
          seats: data.seats ?? 1,
          mode: data.mode ?? null,
          maxChoices: data.maxChoices ?? election.maxChoicesPerPosition,
          isActive: data.isActive ?? true,
        },
      });
    });
  } catch (error) {
    if (error?.code === 'P2002') {
      throw AppError.conflict('Un poste avec ce titre existe déjà pour cette élection.', 'POSITION_ALREADY_EXISTS');
    }
    throw error;
  }

  await recordAudit({
    actorId,
    action: 'ELECTION_POSITION_CREATED',
    entityType: 'election',
    entityId: electionId,
    req,
    metadata: { positionId: position.id, title: position.title },
  });

  return serializePosition(position);
}

export async function updatePosition(electionId, positionId, data, { actorId, req }) {
  const position = await prisma.$transaction(async (tx) => {
    await assertElectionEditable(tx, electionId);
    const existing = await tx.electionPosition.findFirst({
      where: { id: positionId, electionId },
      select: { id: true },
    });
    if (!existing) {
      throw AppError.notFound('Poste introuvable pour cette élection.', 'POSITION_NOT_FOUND');
    }

    const updateData = {};
    for (const field of ['title', 'description', 'order', 'seats', 'mode', 'maxChoices', 'isActive']) {
      if (data[field] !== undefined) updateData[field] = data[field];
    }

    try {
      return await tx.electionPosition.update({ where: { id: positionId }, data: updateData });
    } catch (error) {
      if (error?.code === 'P2002') {
        throw AppError.conflict('Un poste avec ce titre existe déjà pour cette élection.', 'POSITION_ALREADY_EXISTS');
      }
      throw error;
    }
  });

  await recordAudit({
    actorId,
    action: 'ELECTION_POSITION_UPDATED',
    entityType: 'election',
    entityId: electionId,
    req,
    metadata: { positionId, fields: Object.keys(data) },
  });

  return serializePosition(position);
}

// ---------------------------------------------------------------------------
// Transitions de statut
// ---------------------------------------------------------------------------

export async function transitionElection(electionId, action, { actorId, req }) {
  const updated = await prisma.$transaction(async (tx) => {
    await lockElectionForUpdate(tx, electionId);
    const election = await tx.election.findUnique({ where: { id: electionId } });
    if (!election) throw AppError.notFound('Élection introuvable.', 'ELECTION_NOT_FOUND');

    const targetStatus = nextElectionStatus(action, election.status);
    const now = new Date();
    const data = { status: targetStatus };

    if (action === 'openCandidacies') {
      const positionsCount = await tx.electionPosition.count({
        where: { electionId, isActive: true },
      });
      if (positionsCount === 0) {
        throw AppError.conflict(
          'Configurez au moins un poste avant d’ouvrir les candidatures.',
          'NO_POSITION_CONFIGURED',
        );
      }
      data.configLockedAt = election.configLockedAt ?? now;
    }

    if (action === 'openVoting') {
      const validatedCount = await tx.candidate.count({
        where: { electionId, status: 'VALIDATED', withdrawnAt: null },
      });
      if (validatedCount === 0) {
        throw AppError.conflict(
          'Aucun candidat validé : le scrutin ne peut pas être ouvert.',
          'NO_VALIDATED_CANDIDATE',
        );
      }
    }

    if (action === 'closeCandidacies') {
      // Après la clôture, plus aucune candidature déposée ne peut être modifiée.
      await tx.candidate.updateMany({
        where: { electionId, status: { not: 'DRAFT' }, lockedAt: null },
        data: { lockedAt: now },
      });
    }

    if (action === 'archive') data.archivedAt = now;

    const result = await tx.election.update({
      where: { id: electionId },
      data,
      include: ELECTION_ADMIN_INCLUDE,
    });
    return result;
  });

  await recordAudit({
    actorId,
    action: AUDIT_ACTIONS[action],
    entityType: 'election',
    entityId: electionId,
    req,
    metadata: { status: updated.status },
  });

  return updated;
}

// ---------------------------------------------------------------------------
// Corps électoral
// ---------------------------------------------------------------------------

function assertVotersEditable(election) {
  if (['CLOSED', 'RESULTS_PUBLISHED', 'ARCHIVED', 'CANCELLED'].includes(election.status)) {
    throw AppError.conflict(
      'Le corps électoral ne peut plus être modifié après la clôture du scrutin.',
      'ELECTION_LOCKED',
    );
  }
}

export async function listVoters(electionId, query) {
  await findElectionOrThrow(electionId);
  const page = query.page ?? 1;
  const limit = query.limit ?? 20;
  const where = { electionId, ...(query.status ? { status: query.status } : {}) };

  const [total, voters] = await Promise.all([
    prisma.voter.count({ where }),
    prisma.voter.findMany({
      where,
      orderBy: [{ status: 'asc' }, { createdAt: 'asc' }],
      skip: (page - 1) * limit,
      take: limit,
      include: {
        member: {
          select: {
            id: true,
            memberNumber: true,
            firstName: true,
            lastName: true,
            level: true,
            joinedYear: true,
            status: true,
            user: { select: { email: true } },
          },
        },
      },
    }),
  ]);

  return { items: voters.map(serializeVoter), total, page, limit };
}

export async function importVoters(electionId, { csv, memberNumbers }, { actorId, req }) {
  const election = await findElectionOrThrow(electionId);
  assertVotersEditable(election);

  const entries = [];
  if (Array.isArray(memberNumbers)) {
    for (const value of memberNumbers) {
      entries.push({ line: null, memberNumber: String(value).trim() });
    }
  }
  if (csv) entries.push(...parseVoterCsv(csv));

  if (entries.length === 0) {
    throw AppError.badRequest('Aucun numéro de membre à importer.', 'EMPTY_IMPORT');
  }
  if (entries.length > 2000) {
    throw AppError.badRequest('Import limité à 2 000 lignes par requête.', 'IMPORT_TOO_LARGE');
  }

  const rejected = [];
  const seen = new Set();
  const uniqueEntries = [];
  for (const entry of entries) {
    const memberNumber = entry.memberNumber?.trim();
    if (!memberNumber || memberNumber.length > 40) {
      rejected.push({ line: entry.line, memberNumber: entry.memberNumber ?? '', reason: 'INVALID_MEMBER_NUMBER' });
      continue;
    }
    if (seen.has(memberNumber)) {
      rejected.push({ line: entry.line, memberNumber, reason: 'DUPLICATE_IN_IMPORT' });
      continue;
    }
    seen.add(memberNumber);
    uniqueEntries.push({ ...entry, memberNumber });
  }

  const electionYear = new Date(election.opensAt).getFullYear();
  const members = uniqueEntries.length
    ? await prisma.member.findMany({
        where: { memberNumber: { in: uniqueEntries.map((entry) => entry.memberNumber) } },
        include: {
          contributions: {
            where: { year: electionYear },
            select: { status: true },
          },
        },
      })
    : [];
  const memberByNumber = new Map(members.map((member) => [member.memberNumber, member]));

  const existingVoters = members.length
    ? await prisma.voter.findMany({
        where: { electionId, memberId: { in: members.map((member) => member.id) } },
        select: { memberId: true },
      })
    : [];
  const existingMemberIds = new Set(existingVoters.map((voter) => voter.memberId));

  const accepted = [];
  for (const entry of uniqueEntries) {
    const member = memberByNumber.get(entry.memberNumber);
    if (!member) {
      rejected.push({ line: entry.line, memberNumber: entry.memberNumber, reason: 'MEMBER_NOT_FOUND' });
      continue;
    }
    if (existingMemberIds.has(member.id)) {
      rejected.push({
        line: entry.line,
        memberNumber: entry.memberNumber,
        memberId: member.id,
        reason: 'ALREADY_LISTED',
      });
      continue;
    }

    const hasValidContribution = member.contributions.some(
      (contribution) => contribution.status === 'PAID' || contribution.status === 'WAIVED',
    );
    const { eligible, reasons } = evaluateEligibility(member, election.eligibilityRules, {
      hasValidContribution,
    });
    if (!eligible) {
      rejected.push({
        line: entry.line,
        memberNumber: entry.memberNumber,
        memberId: member.id,
        reason: reasons[0],
        reasons,
      });
      continue;
    }

    accepted.push({ member, note: entry.note ?? null });
  }

  if (accepted.length > 0) {
    await prisma.voter.createMany({
      data: accepted.map(({ member, note }) => ({
        electionId,
        memberId: member.id,
        status: 'PROPOSED',
        eligibilityNote: note,
      })),
      skipDuplicates: true,
    });
  }

  const createdVoters = accepted.length
    ? await prisma.voter.findMany({
        where: { electionId, memberId: { in: accepted.map(({ member }) => member.id) } },
        select: { id: true, memberId: true, status: true },
      })
    : [];
  const voterByMemberId = new Map(createdVoters.map((voter) => [voter.memberId, voter]));

  const acceptedView = accepted.map(({ member }) => {
    const voter = voterByMemberId.get(member.id);
    return {
      memberNumber: member.memberNumber,
      memberId: member.id,
      voterId: voter?.id ?? null,
      status: voter?.status ?? 'PROPOSED',
    };
  });

  await recordAudit({
    actorId,
    action: 'ELECTORS_IMPORTED',
    entityType: 'election',
    entityId: electionId,
    req,
    metadata: { accepted: acceptedView.length, rejected: rejected.length },
  });

  return {
    accepted: acceptedView,
    rejected,
    counts: { accepted: acceptedView.length, rejected: rejected.length },
  };
}

export async function decideVoter(electionId, voterId, decision, { actorId, req }) {
  const voter = await prisma.voter.findFirst({
    where: { id: voterId, electionId },
    include: { member: { select: { memberNumber: true } } },
  });
  if (!voter) {
    throw AppError.notFound('Électeur introuvable pour cette élection.', 'VOTER_NOT_FOUND');
  }

  const election = await prisma.election.findUnique({
    where: { id: electionId },
    select: { status: true },
  });
  if (!election) throw AppError.notFound('Élection introuvable.', 'ELECTION_NOT_FOUND');
  assertVotersEditable(election);

  const now = new Date();
  if (decision === 'approve') {
    if (voter.status === 'APPROVED') return voter;

    const updated = await prisma.voter.update({
      where: { id: voter.id },
      data: { status: 'APPROVED', approvedById: actorId, approvedAt: now, revokedAt: null },
    });

    await recordAudit({
      actorId,
      action: 'VOTER_APPROVED',
      entityType: 'election',
      entityId: electionId,
      req,
      metadata: { voterId: voter.id, memberNumber: voter.member?.memberNumber ?? null },
    });
    return updated;
  }

  if (voter.status === 'REVOKED') return voter;
  const updated = await prisma.voter.update({
    where: { id: voter.id },
    data: { status: 'REVOKED', revokedAt: now },
  });

  await recordAudit({
    actorId,
    action: 'VOTER_REVOKED',
    entityType: 'election',
    entityId: electionId,
    req,
    metadata: { voterId: voter.id, memberNumber: voter.member?.memberNumber ?? null },
  });
  return updated;
}
