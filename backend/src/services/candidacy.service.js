import { prisma } from '../config/prisma.js';
import { AppError } from '../utils/AppError.js';
import { assertCandidacyWindow } from '../utils/scrutin.js';
import { recordAudit } from './auth.service.js';

/**
 * Service des candidatures.
 *
 * Cycle : DRAFT -> SUBMITTED -> VALIDATED | REJECTED.
 * Une candidature REJECTED peut être corrigée (retour DRAFT) puis resoumise
 * tant que la fenêtre de dépôt est ouverte. Après clôture, `lockedAt` est
 * renseigné par la transition `close-candidacies` et plus aucune modification
 * n'est acceptée. La commission instruit les candidatures soumises avant
 * l'ouverture du vote ; une fois le scrutin ouvert, la liste est figée.
 */

const POSITION_BRIEF = {
  select: { id: true, title: true, order: true, seats: true },
};

const CANDIDACY_INCLUDE = { position: POSITION_BRIEF };

const EDITABLE_FIELDS = [
  'headline',
  'presentation',
  'academicPath',
  'associativeExperience',
  'program',
  'vision',
];

export function serializeCandidacy(candidate) {
  if (!candidate) return null;
  return {
    id: candidate.id,
    electionId: candidate.electionId,
    positionId: candidate.positionId,
    listId: candidate.listId ?? null,
    status: candidate.status,
    headline: candidate.headline ?? null,
    presentation: candidate.presentation ?? null,
    academicPath: candidate.academicPath ?? null,
    associativeExperience: candidate.associativeExperience ?? null,
    program: candidate.program ?? null,
    vision: candidate.vision ?? null,
    submittedAt: candidate.submittedAt ?? null,
    lockedAt: candidate.lockedAt ?? null,
    validatedAt: candidate.validatedAt ?? null,
    rejectionReason: candidate.rejectionReason ?? null,
    withdrawnAt: candidate.withdrawnAt ?? null,
    createdAt: candidate.createdAt,
    updatedAt: candidate.updatedAt,
    position: candidate.position
      ? {
          id: candidate.position.id,
          title: candidate.position.title,
          order: candidate.position.order,
          seats: candidate.position.seats,
        }
      : null,
  };
}

async function findElectionWindow(client, electionId) {
  const election = await client.election.findUnique({
    where: { id: electionId },
    select: {
      id: true,
      status: true,
      candidacyOpensAt: true,
      candidacyClosesAt: true,
    },
  });
  if (!election) {
    throw AppError.notFound('Élection introuvable.', 'ELECTION_NOT_FOUND');
  }
  return election;
}

async function activePositionOrThrow(client, electionId, positionId) {
  const position = await client.electionPosition.findFirst({
    where: { id: positionId, electionId, isActive: true },
    select: { id: true, title: true },
  });
  if (!position) {
    throw AppError.badRequest(
      'Le poste sélectionné n’appartient pas à cette élection ou n’est plus actif.',
      'INVALID_POSITION',
    );
  }
  return position;
}

// ---------------------------------------------------------------------------
// Candidat (dépôt et suivi de sa propre candidature)
// ---------------------------------------------------------------------------

export async function submitCandidacy(electionId, data, { userId, memberId, req }) {
  // Le nom public du candidat provient du dossier de membre : sans dossier,
  // la candidature ne pourrait pas être présentée aux électeurs.
  if (!memberId) {
    throw AppError.forbidden(
      'Un dossier de membre est requis pour déposer une candidature.',
      'MEMBER_REQUIRED',
    );
  }

  const candidacy = await prisma.$transaction(async (tx) => {
    const election = await findElectionWindow(tx, electionId);
    assertCandidacyWindow(election, new Date());
    await activePositionOrThrow(tx, electionId, data.positionId);

    try {
      return await tx.candidate.create({
        data: {
          electionId,
          positionId: data.positionId,
          userId,
          memberId,
          headline: data.headline ?? null,
          presentation: data.presentation ?? null,
          academicPath: data.academicPath ?? null,
          associativeExperience: data.associativeExperience ?? null,
          program: data.program ?? null,
          vision: data.vision ?? null,
        },
        include: CANDIDACY_INCLUDE,
      });
    } catch (error) {
      if (error?.code === 'P2002') {
        throw AppError.conflict(
          'Vous avez déjà une candidature pour ce poste dans cette élection.',
          'CANDIDACY_ALREADY_EXISTS',
        );
      }
      throw error;
    }
  });

  await recordAudit({
    actorId: userId,
    action: 'CANDIDACY_DRAFT_CREATED',
    entityType: 'election',
    entityId: electionId,
    req,
    metadata: { candidacyId: candidacy.id, positionId: candidacy.positionId },
  });

  return serializeCandidacy(candidacy);
}

export async function listMyCandidacies(electionId, userId) {
  const election = await prisma.election.findUnique({
    where: { id: electionId },
    select: { id: true },
  });
  if (!election) {
    throw AppError.notFound('Élection introuvable.', 'ELECTION_NOT_FOUND');
  }

  const candidacies = await prisma.candidate.findMany({
    where: { electionId, userId },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    include: CANDIDACY_INCLUDE,
  });
  return candidacies.map(serializeCandidacy);
}

export async function updateCandidacy(candidateId, data, { userId, req }) {
  const candidacy = await prisma.$transaction(async (tx) => {
    const existing = await tx.candidate.findUnique({
      where: { id: candidateId },
      include: CANDIDACY_INCLUDE,
    });
    // Un candidat ne peut pas modifier la candidature d'un autre compte.
    if (!existing || existing.userId !== userId) {
      throw AppError.notFound('Candidature introuvable.', 'CANDIDACY_NOT_FOUND');
    }
    if (existing.lockedAt) {
      throw AppError.conflict(
        'Cette candidature est verrouillée depuis la clôture des dépôts.',
        'CANDIDACY_LOCKED',
      );
    }

    const election = await findElectionWindow(tx, existing.electionId);
    assertCandidacyWindow(election, new Date());

    if (!['DRAFT', 'REJECTED'].includes(existing.status)) {
      throw AppError.conflict(
        'Seule une candidature en brouillon ou rejetée peut être modifiée.',
        'INVALID_CANDIDACY_STATUS',
      );
    }

    if (data.positionId !== undefined && data.positionId !== existing.positionId) {
      await activePositionOrThrow(tx, existing.electionId, data.positionId);
    }

    const updateData = {};
    for (const field of EDITABLE_FIELDS) {
      if (data[field] !== undefined) updateData[field] = data[field];
    }
    if (data.positionId !== undefined) updateData.positionId = data.positionId;

    // Une candidature rejetée redevient un brouillon à corriger avant nouvel envoi.
    if (existing.status === 'REJECTED') {
      updateData.status = 'DRAFT';
      updateData.rejectionReason = null;
      updateData.validatedById = null;
      updateData.validatedAt = null;
      updateData.submittedAt = null;
    }

    try {
      return await tx.candidate.update({
        where: { id: existing.id },
        data: updateData,
        include: CANDIDACY_INCLUDE,
      });
    } catch (error) {
      if (error?.code === 'P2002') {
        throw AppError.conflict(
          'Vous avez déjà une candidature pour ce poste dans cette élection.',
          'CANDIDACY_ALREADY_EXISTS',
        );
      }
      throw error;
    }
  });

  await recordAudit({
    actorId: userId,
    action: 'CANDIDACY_UPDATED',
    entityType: 'election',
    entityId: candidacy.electionId,
    req,
    metadata: { candidacyId: candidacy.id },
  });

  return serializeCandidacy(candidacy);
}

export async function submitCandidacyApplication(candidateId, { userId, req }) {
  const candidacy = await prisma.$transaction(async (tx) => {
    const existing = await tx.candidate.findUnique({
      where: { id: candidateId },
      include: CANDIDACY_INCLUDE,
    });
    if (!existing || existing.userId !== userId) {
      throw AppError.notFound('Candidature introuvable.', 'CANDIDACY_NOT_FOUND');
    }
    if (existing.status === 'SUBMITTED') return existing;

    if (existing.lockedAt) {
      throw AppError.conflict(
        'Cette candidature est verrouillée depuis la clôture des dépôts.',
        'CANDIDACY_LOCKED',
      );
    }
    if (!['DRAFT', 'REJECTED'].includes(existing.status)) {
      throw AppError.conflict(
        'Cette candidature ne peut plus être soumise.',
        'INVALID_CANDIDACY_STATUS',
      );
    }

    const election = await findElectionWindow(tx, existing.electionId);
    assertCandidacyWindow(election, new Date());

    return tx.candidate.update({
      where: { id: existing.id },
      data: {
        status: 'SUBMITTED',
        submittedAt: new Date(),
        rejectionReason: null,
        validatedById: null,
        validatedAt: null,
      },
      include: CANDIDACY_INCLUDE,
    });
  });

  await recordAudit({
    actorId: userId,
    action: 'CANDIDACY_SUBMITTED',
    entityType: 'election',
    entityId: candidacy.electionId,
    req,
    metadata: { candidacyId: candidacy.id, positionId: candidacy.positionId },
  });

  return serializeCandidacy(candidacy);
}

// ---------------------------------------------------------------------------
// Consultation publique des candidats validés
// ---------------------------------------------------------------------------

const PUBLIC_CANDIDATE_SELECT = {
  id: true,
  positionId: true,
  listId: true,
  headline: true,
  presentation: true,
  academicPath: true,
  associativeExperience: true,
  program: true,
  vision: true,
  member: { select: { firstName: true, lastName: true } },
};

export async function listElectionCandidates(electionId) {
  const election = await prisma.election.findUnique({
    where: { id: electionId },
    select: { id: true, status: true },
  });
  if (!election || election.status === 'DRAFT') {
    throw AppError.notFound('Élection introuvable.', 'ELECTION_NOT_FOUND');
  }

  const positions = await prisma.electionPosition.findMany({
    where: { electionId, isActive: true },
    orderBy: [{ order: 'asc' }, { createdAt: 'asc' }],
    select: {
      id: true,
      title: true,
      description: true,
      order: true,
      seats: true,
      mode: true,
      maxChoices: true,
      candidates: {
        where: { status: 'VALIDATED', withdrawnAt: null },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        select: PUBLIC_CANDIDATE_SELECT,
      },
    },
  });

  return {
    electionId,
    positions: positions.map((position) => ({
      id: position.id,
      title: position.title,
      description: position.description ?? null,
      order: position.order,
      seats: position.seats,
      mode: position.mode ?? null,
      maxChoices: position.maxChoices,
      candidates: position.candidates.map((candidate) => ({
        id: candidate.id,
        positionId: candidate.positionId,
        listId: candidate.listId ?? null,
        headline: candidate.headline ?? null,
        presentation: candidate.presentation ?? null,
        academicPath: candidate.academicPath ?? null,
        associativeExperience: candidate.associativeExperience ?? null,
        program: candidate.program ?? null,
        vision: candidate.vision ?? null,
        firstName: candidate.member?.firstName ?? null,
        lastName: candidate.member?.lastName ?? null,
      })),
    })),
  };
}

// ---------------------------------------------------------------------------
// Instruction par la commission
// ---------------------------------------------------------------------------

function assertReviewableElection(election) {
  if (!['CANDIDACIES_OPEN', 'CANDIDACIES_CLOSED'].includes(election.status)) {
    throw AppError.conflict(
      'La liste des candidats ne peut plus être modifiée après l’ouverture du vote.',
      'ELECTION_LOCKED',
    );
  }
}

async function reviewCandidacy(candidateId, { actorId, req, action, buildData, auditAction, metadata }) {
  const candidacy = await prisma.$transaction(async (tx) => {
    const existing = await tx.candidate.findUnique({
      where: { id: candidateId },
      include: { position: POSITION_BRIEF, election: { select: { status: true } } },
    });
    if (!existing) {
      throw AppError.notFound('Candidature introuvable.', 'CANDIDACY_NOT_FOUND');
    }
    assertReviewableElection(existing.election ?? { status: null });

    if (existing.status !== 'SUBMITTED') {
      throw AppError.conflict(
        'Seule une candidature soumise peut être validée ou rejetée.',
        'INVALID_CANDIDACY_STATUS',
      );
    }

    const now = new Date();
    const result = await tx.candidate.updateMany({
      where: { id: existing.id, status: 'SUBMITTED' },
      data: buildData({ actorId, now }),
    });
    if (result.count === 0) {
      throw AppError.conflict(
        'Cette candidature a déjà été instruite.',
        'INVALID_CANDIDACY_STATUS',
      );
    }

    return tx.candidate.findUnique({
      where: { id: existing.id },
      include: CANDIDACY_INCLUDE,
    });
  });

  await recordAudit({
    actorId,
    action: auditAction,
    entityType: 'election',
    entityId: candidacy.electionId,
    req,
    metadata: { candidacyId: candidacy.id, ...(metadata ?? {}) },
  });

  return serializeCandidacy(candidacy);
}

export async function validateCandidacy(candidateId, { actorId, req }) {
  return reviewCandidacy(candidateId, {
    actorId,
    req,
    auditAction: 'CANDIDACY_VALIDATED',
    buildData: ({ actorId: validatorId, now }) => ({
      status: 'VALIDATED',
      validatedById: validatorId,
      validatedAt: now,
      rejectionReason: null,
    }),
  });
}

export async function rejectCandidacy(candidateId, reason, { actorId, req }) {
  return reviewCandidacy(candidateId, {
    actorId,
    req,
    auditAction: 'CANDIDACY_REJECTED',
    metadata: { reason },
    buildData: ({ actorId: validatorId, now }) => ({
      status: 'REJECTED',
      validatedById: validatorId,
      validatedAt: now,
      rejectionReason: reason,
    }),
  });
}
