import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '../src/utils/AppError.js';

const mocks = vi.hoisted(() => ({
  prisma: { $transaction: vi.fn() },
  recordAudit: vi.fn(async () => {}),
}));

vi.mock('../src/config/prisma.js', () => ({ prisma: mocks.prisma }));
vi.mock('../src/services/auth.service.js', () => ({ recordAudit: mocks.recordAudit }));

const {
  listElectionCandidates,
  rejectCandidacy,
  submitCandidacy,
  submitCandidacyApplication,
  updateCandidacy,
  validateCandidacy,
} = await import('../src/services/candidacy.service.js');

const REQ = { ip: '127.0.0.1', get: () => 'vitest' };
const POSITION = { id: 'p1', title: 'Président', order: 1, seats: 1 };

function election(overrides = {}) {
  const now = Date.now();
  return {
    id: 'e1',
    status: 'CANDIDACIES_OPEN',
    candidacyOpensAt: new Date(now - 3_600_000),
    candidacyClosesAt: new Date(now + 3_600_000),
    ...overrides,
  };
}

function candidacy(overrides = {}) {
  const now = new Date();
  return {
    id: 'c1',
    electionId: 'e1',
    positionId: 'p1',
    listId: null,
    userId: 'u1',
    memberId: null,
    status: 'DRAFT',
    headline: null,
    presentation: null,
    academicPath: null,
    associativeExperience: null,
    program: null,
    vision: null,
    submittedAt: null,
    lockedAt: null,
    validatedAt: null,
    rejectionReason: null,
    withdrawnAt: null,
    createdAt: now,
    updatedAt: now,
    position: POSITION,
    ...overrides,
  };
}

function makeTx(overrides = {}) {
  const calls = { create: null, update: null, updateMany: null };
  const tx = {
    election: {
      findUnique: vi.fn(async () => (overrides.missingElection ? null : overrides.election ?? election())),
    },
    electionPosition: {
      findFirst: vi.fn(async () => (overrides.invalidPosition ? null : POSITION)),
    },
    candidate: {
      create: vi.fn(async ({ data }) => {
        if (overrides.createError) throw overrides.createError;
        calls.create = data;
        return candidacy({ ...data, status: 'DRAFT' });
      }),
      update: vi.fn(async ({ data }) => {
        calls.update = data;
        const base = overrides.existing ?? candidacy();
        return candidacy({ ...base, ...data, position: POSITION });
      }),
      updateMany: vi.fn(async ({ data }) => {
        calls.updateMany = data;
        return { count: overrides.reviewAffected === 0 ? 0 : 1 };
      }),
      findUnique: vi.fn(async () => {
        if (overrides.findUnique) return overrides.findUnique(tx);
        return overrides.existing ?? candidacy();
      }),
      findMany: vi.fn(async () => overrides.candidates ?? []),
    },
  };
  return { tx, calls };
}

async function expectAppError(promise, code) {
  await expect(promise).rejects.toBeInstanceOf(AppError);
  await expect(promise).rejects.toMatchObject({ code });
}

function useTx(tx) {
  mocks.prisma.$transaction.mockImplementation(async (fn) => fn(tx));
}

describe('Service de candidatures', () => {
  beforeEach(() => {
    mocks.prisma.$transaction.mockReset();
    mocks.recordAudit.mockClear();
  });

  it('crée un brouillon de candidature pour un membre', async () => {
    const { tx, calls } = makeTx();
    useTx(tx);

    const result = await submitCandidacy(
      'e1',
      { positionId: 'p1', headline: 'Une association plus proche des étudiants', program: 'Programme' },
      { userId: 'u1', memberId: 'm1', req: REQ },
    );

    expect(calls.create).toMatchObject({
      electionId: 'e1',
      positionId: 'p1',
      userId: 'u1',
      memberId: 'm1',
      headline: 'Une association plus proche des étudiants',
      program: 'Programme',
    });
    expect(result).toMatchObject({
      id: 'c1',
      status: 'DRAFT',
      positionId: 'p1',
      position: { id: 'p1', title: 'Président', order: 1, seats: 1 },
    });
    expect(result).not.toHaveProperty('userId');
    expect(mocks.recordAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        actorId: 'u1',
        action: 'CANDIDACY_DRAFT_CREATED',
        entityType: 'election',
        entityId: 'e1',
      }),
    );
  });

  it('exige un dossier de membre pour déposer une candidature', async () => {
    mocks.prisma.$transaction.mockImplementation(async () => {
      throw new Error('aucune transaction ne doit être ouverte');
    });

    await expectAppError(
      submitCandidacy('e1', { positionId: 'p1' }, { userId: 'u1', memberId: null, req: REQ }),
      'MEMBER_REQUIRED',
    );
    expect(mocks.recordAudit).not.toHaveBeenCalled();
  });

  it('refuse un dépôt hors fenêtre ou lorsque les candidatures sont closes', async () => {
    const { tx } = makeTx({ election: election({ status: 'CANDIDACIES_CLOSED' }) });
    useTx(tx);

    await expectAppError(
      submitCandidacy('e1', { positionId: 'p1' }, { userId: 'u1', memberId: 'm1', req: REQ }),
      'CANDIDACY_CLOSED',
    );
    expect(tx.candidate.create).not.toHaveBeenCalled();
    expect(mocks.recordAudit).not.toHaveBeenCalled();

    const expired = makeTx({
      election: election({
        candidacyOpensAt: new Date(Date.now() - 7_200_000),
        candidacyClosesAt: new Date(Date.now() - 3_600_000),
      }),
    });
    useTx(expired.tx);
    await expectAppError(
      submitCandidacy('e1', { positionId: 'p1' }, { userId: 'u1', memberId: 'm1', req: REQ }),
      'CANDIDACY_CLOSED',
    );
  });

  it('refuse un poste inactif ou étranger à l’élection', async () => {
    const { tx, calls } = makeTx({ invalidPosition: true });
    useTx(tx);

    await expectAppError(
      submitCandidacy('e1', { positionId: 'p9' }, { userId: 'u1', memberId: 'm1', req: REQ }),
      'INVALID_POSITION',
    );
    expect(calls.create).toBeNull();
  });

  it('transforme une violation d’unicité en CANDIDACY_ALREADY_EXISTS', async () => {
    const { tx } = makeTx({ createError: { code: 'P2002' } });
    useTx(tx);

    await expectAppError(
      submitCandidacy('e1', { positionId: 'p1' }, { userId: 'u1', memberId: 'm1', req: REQ }),
      'CANDIDACY_ALREADY_EXISTS',
    );
  });

  it('refuse la modification de la candidature d’un autre compte', async () => {
    const { tx } = makeTx({ existing: candidacy({ userId: 'autre' }) });
    useTx(tx);

    await expectAppError(
      updateCandidacy('c1', { headline: 'Modification' }, { userId: 'u1', req: REQ }),
      'CANDIDACY_NOT_FOUND',
    );
    expect(tx.candidate.update).not.toHaveBeenCalled();
    expect(mocks.recordAudit).not.toHaveBeenCalled();
  });

  it('refuse la modification d’une candidature verrouillée', async () => {
    const { tx } = makeTx({ existing: candidacy({ lockedAt: new Date() }) });
    useTx(tx);

    await expectAppError(
      updateCandidacy('c1', { headline: 'Modification' }, { userId: 'u1', req: REQ }),
      'CANDIDACY_LOCKED',
    );
    expect(tx.candidate.update).not.toHaveBeenCalled();
  });

  it('remet une candidature rejetée en brouillon lorsqu’elle est corrigée', async () => {
    const { tx, calls } = makeTx({
      existing: candidacy({
        status: 'REJECTED',
        rejectionReason: 'Dossier incomplet',
        validatedById: 'admin1',
        validatedAt: new Date(),
        submittedAt: new Date(),
      }),
    });
    useTx(tx);

    const result = await updateCandidacy(
      'c1',
      { headline: 'Dossier complété' },
      { userId: 'u1', req: REQ },
    );

    expect(calls.update).toMatchObject({
      headline: 'Dossier complété',
      status: 'DRAFT',
      rejectionReason: null,
      validatedById: null,
      validatedAt: null,
      submittedAt: null,
    });
    expect(result.status).toBe('DRAFT');
    expect(result.rejectionReason).toBeNull();
    expect(mocks.recordAudit).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'CANDIDACY_UPDATED', entityId: 'e1' }),
    );
  });

  it('refuse de modifier une candidature déjà soumise ou validée', async () => {
    const { tx } = makeTx({ existing: candidacy({ status: 'SUBMITTED' }) });
    useTx(tx);

    await expectAppError(
      updateCandidacy('c1', { headline: 'Modification' }, { userId: 'u1', req: REQ }),
      'INVALID_CANDIDACY_STATUS',
    );
    expect(tx.candidate.update).not.toHaveBeenCalled();
  });

  it('soumet une candidature en brouillon et journalise l’action', async () => {
    const { tx, calls } = makeTx({ existing: candidacy({ status: 'DRAFT' }) });
    useTx(tx);

    const result = await submitCandidacyApplication('c1', { userId: 'u1', req: REQ });

    expect(calls.update).toMatchObject({
      status: 'SUBMITTED',
      submittedAt: expect.any(Date),
      rejectionReason: null,
      validatedById: null,
      validatedAt: null,
    });
    expect(result.status).toBe('SUBMITTED');
    expect(mocks.recordAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        actorId: 'u1',
        action: 'CANDIDACY_SUBMITTED',
        entityType: 'election',
        entityId: 'e1',
      }),
    );
  });

  it('valide une candidature soumise par la commission', async () => {
    const existing = candidacy({ status: 'SUBMITTED', election: { status: 'CANDIDACIES_CLOSED' } });
    const validated = candidacy({ status: 'VALIDATED', validatedById: 'commission1', validatedAt: new Date() });
    const { tx, calls } = makeTx();
    tx.candidate.findUnique
      .mockResolvedValueOnce(existing)
      .mockResolvedValueOnce(validated);
    useTx(tx);

    const result = await validateCandidacy('c1', { actorId: 'commission1', req: REQ });

    expect(calls.updateMany).toMatchObject({
      status: 'VALIDATED',
      validatedById: 'commission1',
      validatedAt: expect.any(Date),
      rejectionReason: null,
    });
    expect(result.status).toBe('VALIDATED');
    expect(mocks.recordAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        actorId: 'commission1',
        action: 'CANDIDACY_VALIDATED',
        entityId: 'e1',
      }),
    );
  });

  it('rejette une candidature soumise avec un motif obligatoire', async () => {
    const existing = candidacy({ status: 'SUBMITTED', election: { status: 'CANDIDACIES_OPEN' } });
    const rejected = candidacy({
      status: 'REJECTED',
      validatedById: 'commission1',
      validatedAt: new Date(),
      rejectionReason: 'Dossier incomplet',
    });
    const { tx, calls } = makeTx();
    tx.candidate.findUnique
      .mockResolvedValueOnce(existing)
      .mockResolvedValueOnce(rejected);
    useTx(tx);

    const result = await rejectCandidacy('c1', 'Dossier incomplet', {
      actorId: 'commission1',
      req: REQ,
    });

    expect(calls.updateMany).toMatchObject({
      status: 'REJECTED',
      rejectionReason: 'Dossier incomplet',
      validatedById: 'commission1',
    });
    expect(result.status).toBe('REJECTED');
    expect(result.rejectionReason).toBe('Dossier incomplet');
    expect(mocks.recordAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'CANDIDACY_REJECTED',
        metadata: expect.objectContaining({ candidacyId: 'c1', reason: 'Dossier incomplet' }),
      }),
    );
  });

  it('refuse toute instruction une fois le vote ouvert', async () => {
    const { tx } = makeTx({
      existing: candidacy({
        status: 'SUBMITTED',
        election: { status: 'VOTING_OPEN' },
      }),
    });
    useTx(tx);

    await expectAppError(
      validateCandidacy('c1', { actorId: 'commission1', req: REQ }),
      'ELECTION_LOCKED',
    );
    expect(tx.candidate.updateMany).not.toHaveBeenCalled();
  });

  it('refuse une seconde instruction concurrente', async () => {
    const existing = candidacy({ status: 'SUBMITTED', election: { status: 'CANDIDACIES_CLOSED' } });
    const { tx } = makeTx({ existing, reviewAffected: 0 });
    tx.candidate.findUnique.mockResolvedValue(existing);
    useTx(tx);

    await expectAppError(
      validateCandidacy('c1', { actorId: 'commission1', req: REQ }),
      'INVALID_CANDIDACY_STATUS',
    );
  });

  it('ne liste publiquement que les candidats validés et non retirés', async () => {
    const prismaMock = {
      election: { findUnique: vi.fn(async () => ({ id: 'e1', status: 'CANDIDACIES_OPEN' })) },
      electionPosition: {
        findMany: vi.fn(async () => [
          {
            id: 'p1',
            title: 'Président',
            description: null,
            order: 1,
            seats: 1,
            mode: null,
            maxChoices: 1,
            candidates: [
              {
                id: 'c1',
                positionId: 'p1',
                listId: null,
                headline: 'Programme',
                presentation: null,
                academicPath: null,
                associativeExperience: null,
                program: null,
                vision: null,
                member: { firstName: 'Awa', lastName: 'Diallo' },
              },
            ],
          },
        ]),
      },
    };
    mocks.prisma.election = prismaMock.election;
    mocks.prisma.electionPosition = prismaMock.electionPosition;
    try {
      const result = await listElectionCandidates('e1');
      expect(prismaMock.electionPosition.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { electionId: 'e1', isActive: true },
          select: expect.objectContaining({
            candidates: expect.objectContaining({
              where: { status: 'VALIDATED', withdrawnAt: null },
            }),
          }),
        }),
      );
      expect(result.positions[0].candidates[0]).toMatchObject({
        id: 'c1',
        firstName: 'Awa',
        lastName: 'Diallo',
        headline: 'Programme',
      });
    } finally {
      delete mocks.prisma.election;
      delete mocks.prisma.electionPosition;
    }
  });
});
