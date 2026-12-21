import { beforeEach, describe, expect, it, vi } from 'vitest';
import { buildReceiptCode } from '../src/utils/voteToken.js';
import { AppError } from '../src/utils/AppError.js';

const mocks = vi.hoisted(() => ({
  prisma: { $transaction: vi.fn() },
  recordAudit: vi.fn(async () => {}),
}));

vi.mock('../src/config/prisma.js', () => ({ prisma: mocks.prisma }));
vi.mock('../src/services/auth.service.js', () => ({ recordAudit: mocks.recordAudit }));

const { castVote, getBallot, getParticipationCounts } = await import('../src/services/vote.service.js');

function makeValidatedCandidate(overrides = {}) {
  return {
    id: 'c1',
    positionId: 'p1',
    listId: null,
    status: 'VALIDATED',
    withdrawnAt: null,
    ...overrides,
  };
}

function makeTx(overrides = {}) {
  const now = Date.now();
  const election = {
    id: 'e1',
    status: 'VOTING_OPEN',
    opensAt: new Date(now - 3_600_000),
    closesAt: new Date(now + 3_600_000),
    allowPartialVote: true,
    allowBlankVote: false,
    maxChoicesPerPosition: 1,
    positions: [{ id: 'p1', title: 'Président', isActive: true, maxChoices: 1, seats: 1 }],
    ...overrides.election,
  };

  const calls = {
    queryRaw: 0,
    participationCreate: [],
    votingTokenCreate: [],
    ballotCreate: [],
  };

  const tx = {
    $queryRaw: vi.fn(async () => {
      calls.queryRaw += 1;
      return [{ id: 'e1' }];
    }),
    election: { findUnique: vi.fn(async () => (overrides.missingElection ? null : election)) },
    user: {
      findUnique: vi.fn(async () => overrides.user ?? { status: 'ACTIVE', deletedAt: null }),
    },
    member: {
      findFirst: vi.fn(async ({ where }) => {
        if (where.membershipCards?.some) {
          return overrides.memberHasValidCard ? { id: where.id } : null;
        }
        return overrides.member ?? null;
      }),
    },
    voter: {
      findFirst: vi.fn(async ({ where }) => {
        if (overrides.voter === null) return null;
        const voter = overrides.voter ?? { status: 'APPROVED' };
        if (where.status && voter.status !== where.status) return null;
        return { id: 'v1', ...voter };
      }),
    },
    voteParticipation: {
      findUnique: vi.fn(async () => overrides.participation ?? null),
      create: vi.fn(async ({ data }) => {
        if (overrides.participationCreateError) throw overrides.participationCreateError;
        calls.participationCreate.push(data);
        return { id: 'vp1', ...data };
      }),
    },
    candidate: {
      findMany: vi.fn(async () => overrides.candidates ?? [makeValidatedCandidate()]),
    },
    votingToken: {
      create: vi.fn(async ({ data }) => {
        calls.votingTokenCreate.push(data);
        return { id: 'vt1', ...data };
      }),
    },
    ballot: {
      create: vi.fn(async ({ data }) => {
        calls.ballotCreate.push(data);
        return { id: 'b1', submittedAt: data.submittedAt };
      }),
    },
  };

  return { tx, election, calls };
}

function baseInput(overrides = {}) {
  return {
    electionId: 'e1',
    userId: 'u1',
    memberId: 'm1',
    choices: [{ positionId: 'p1', candidateIds: ['c1'] }],
    req: { ip: '127.0.0.1', get: () => 'vitest' },
    ...overrides,
  };
}

async function expectAppError(promise, code) {
  await expect(promise).rejects.toBeInstanceOf(AppError);
  await expect(promise).rejects.toMatchObject({ code });
}

describe('Service de vote — dépôt sécurisé', () => {
  beforeEach(() => {
    mocks.prisma.$transaction.mockReset();
    mocks.recordAudit.mockClear();
  });

  it('dépose un bulletin anonyme : jeton consommé, deux empreintes distinctes, reçu dérivé', async () => {
    const { tx, calls, election } = makeTx();
    mocks.prisma.$transaction.mockImplementation(async (fn) => fn(tx));

    const outcome = await castVote(baseInput());

    expect(calls.queryRaw).toBe(1); // verrou sur la ligne élection
    expect(calls.participationCreate).toEqual([
      { electionId: 'e1', userId: 'u1', memberId: 'm1', createdAt: expect.any(Date) },
    ]);
    expect(tx.voteParticipation.findUnique).toHaveBeenCalledWith({
      where: { electionId_userId: { electionId: 'e1', userId: 'u1' } },
      select: { id: true },
    });
    const recordedAt = calls.participationCreate[0].createdAt;
    // Horodatage de créneau : ancré sur l'ouverture, donc dans la fenêtre de vote.
    expect(recordedAt.getTime()).toBeGreaterThanOrEqual(election.opensAt.getTime());
    expect(recordedAt.getTime()).toBeLessThanOrEqual(Date.now());
    expect((recordedAt.getTime() - election.opensAt.getTime()) % (15 * 60_000)).toBe(0);

    expect(calls.votingTokenCreate).toHaveLength(1);
    const tokenRow = calls.votingTokenCreate[0];
    expect(tokenRow.electionId).toBe('e1');
    expect(tokenRow.tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(tokenRow.consumedAt).toEqual(recordedAt);
    expect(tokenRow.issuedAt).toEqual(recordedAt);
    expect(tokenRow.expiresAt).toEqual(election.closesAt);
    // Le jeton en clair n'est jamais stocké.
    expect(Object.keys(tokenRow)).not.toContain('token');

    expect(calls.ballotCreate).toHaveLength(1);
    const ballot = calls.ballotCreate[0];
    expect(ballot.electionId).toBe('e1');
    expect(ballot.submittedAt).toEqual(recordedAt);
    expect(ballot.tokenDigest).toMatch(/^[0-9a-f]{64}$/);
    expect(ballot.tokenDigest).not.toBe(tokenRow.tokenHash);
    expect(ballot.receiptCode).toBe(buildReceiptCode(ballot.tokenDigest));
    expect(ballot.lines).toEqual({
      create: [{ positionId: 'p1', candidateId: 'c1', rank: 1 }],
    });
    // Aucune identité ni jeton en clair dans le bulletin.
    expect(Object.keys(ballot)).not.toContain('memberId');
    expect(Object.keys(ballot)).not.toContain('userId');
    expect(Object.keys(ballot)).not.toContain('token');

    expect(outcome).toEqual({
      ballotId: 'b1',
      receiptCode: ballot.receiptCode,
      submittedAt: ballot.submittedAt,
    });

    // Trace d'audit anonyme : ni acteur, ni choix, ni reçu.
    expect(mocks.recordAudit).toHaveBeenCalledTimes(1);
    const auditCall = mocks.recordAudit.mock.calls[0][0];
    expect(auditCall).toMatchObject({ action: 'BALLOT_CAST', entityType: 'election', entityId: 'e1' });
    expect(auditCall).not.toHaveProperty('actorId');
    expect(auditCall).not.toHaveProperty('metadata');
  });

  it('accepte un bulletin blanc lorsque l’élection l’autorise, sans lignes', async () => {
    const { tx, calls } = makeTx({ election: { allowBlankVote: true } });
    mocks.prisma.$transaction.mockImplementation(async (fn) => fn(tx));

    await castVote(baseInput({ choices: [] }));

    expect(calls.ballotCreate).toHaveLength(1);
    expect(calls.ballotCreate[0]).not.toHaveProperty('lines');
  });

  it('refuse un second vote avant toute écriture de bulletin', async () => {
    const { tx, calls } = makeTx({ participation: { id: 'existing' } });
    mocks.prisma.$transaction.mockImplementation(async (fn) => fn(tx));

    await expectAppError(castVote(baseInput()), 'ALREADY_VOTED');
    expect(calls.ballotCreate).toHaveLength(0);
    expect(calls.votingTokenCreate).toHaveLength(0);
    expect(mocks.recordAudit).not.toHaveBeenCalled();
  });

  it('refuse une course au double vote (violation d’unicité)', async () => {
    const { tx, calls } = makeTx({ participationCreateError: { code: 'P2002' } });
    mocks.prisma.$transaction.mockImplementation(async (fn) => fn(tx));

    await expectAppError(castVote(baseInput()), 'ALREADY_VOTED');
    expect(calls.ballotCreate).toHaveLength(0);
  });

  it('refuse un électeur non approuvé', async () => {
    const { tx } = makeTx({ voter: { status: 'PROPOSED' } });
    mocks.prisma.$transaction.mockImplementation(async (fn) => fn(tx));

    await expectAppError(castVote(baseInput()), 'NOT_ELIGIBLE');
  });

  it('refuse un membre sans dossier en politique liste électorale', async () => {
    const { tx, calls } = makeTx();
    mocks.prisma.$transaction.mockImplementation(async (fn) => fn(tx));
    await expectAppError(castVote(baseInput({ memberId: null })), 'NOT_ELIGIBLE');
    expect(calls.participationCreate).toHaveLength(0);
    expect(calls.ballotCreate).toHaveLength(0);
  });

  it('autorise un compte sans membre avec la politique ALL_ACCOUNTS', async () => {
    const { tx, calls } = makeTx({
      election: { voterPolicy: 'ALL_ACCOUNTS' },
      memberHasValidCard: false,
    });
    mocks.prisma.$transaction.mockImplementation(async (fn) => fn(tx));

    const outcome = await castVote(baseInput({ memberId: null }));

    expect(calls.participationCreate).toEqual([
      { electionId: 'e1', userId: 'u1', memberId: null, createdAt: expect.any(Date) },
    ]);
    expect(tx.voter.findFirst).not.toHaveBeenCalled();
    expect(calls.ballotCreate).toHaveLength(1);
    expect(outcome.receiptCode).toMatch(/^[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$/);
    expect(tx.user.findUnique).toHaveBeenCalledWith({
      where: { id: 'u1' },
      select: { status: true, deletedAt: true },
    });
  });

  it('refuse un compte inactif en politique ALL_ACCOUNTS', async () => {
    const { tx, calls } = makeTx({
      election: { voterPolicy: 'ALL_ACCOUNTS' },
      user: { status: 'SUSPENDED', deletedAt: null },
    });
    mocks.prisma.$transaction.mockImplementation(async (fn) => fn(tx));

    await expectAppError(castVote(baseInput({ memberId: null })), 'NOT_ELIGIBLE');
    expect(calls.participationCreate).toHaveLength(0);
    expect(calls.ballotCreate).toHaveLength(0);
  });

  it('autorise un membre porteur d’une carte valide avec MEMBER_CARD', async () => {
    const { tx, calls } = makeTx({
      election: { voterPolicy: 'MEMBER_CARD' },
      memberHasValidCard: true,
    });
    mocks.prisma.$transaction.mockImplementation(async (fn) => fn(tx));

    await castVote(baseInput());

    expect(calls.participationCreate).toEqual([
      { electionId: 'e1', userId: 'u1', memberId: 'm1', createdAt: expect.any(Date) },
    ]);
    expect(tx.member.findFirst).toHaveBeenCalledWith({
      where: {
        id: 'm1',
        userId: 'u1',
        membershipCards: {
          some: {
            status: 'VALID',
            supersededAt: null,
            expiresAt: { gt: expect.any(Date) },
            membership: { status: 'ACTIVE', expiresAt: { gt: expect.any(Date) } },
          },
        },
      },
      select: { id: true },
    });
    expect(tx.voter.findFirst).not.toHaveBeenCalled();
    expect(calls.ballotCreate).toHaveLength(1);
  });

  it('refuse un membre sans carte valide avec MEMBER_CARD', async () => {
    const { tx, calls } = makeTx({
      election: { voterPolicy: 'MEMBER_CARD' },
      memberHasValidCard: false,
    });
    mocks.prisma.$transaction.mockImplementation(async (fn) => fn(tx));

    await expectAppError(castVote(baseInput()), 'NOT_ELIGIBLE');
    expect(calls.participationCreate).toHaveLength(0);
    expect(calls.ballotCreate).toHaveLength(0);
  });

  it('refuse hors fenêtre ou scrutin non ouvert', async () => {
    const closed = makeTx({ election: { status: 'CLOSED' } });
    mocks.prisma.$transaction.mockImplementation(async (fn) => fn(closed.tx));
    await expectAppError(castVote(baseInput()), 'ELECTION_CLOSED');
    expect(closed.calls.participationCreate).toHaveLength(0);

    const expired = makeTx({ election: { opensAt: new Date(Date.now() - 7_200_000), closesAt: new Date(Date.now() - 3_600_000) } });
    mocks.prisma.$transaction.mockImplementation(async (fn) => fn(expired.tx));
    await expectAppError(castVote(baseInput()), 'ELECTION_CLOSED');
  });

  it('refuse une élection inexistante', async () => {
    const { tx } = makeTx({ missingElection: true });
    mocks.prisma.$transaction.mockImplementation(async (fn) => fn(tx));
    await expectAppError(castVote(baseInput()), 'ELECTION_NOT_FOUND');
  });

  it('refuse un candidat non validé sans consommer la participation', async () => {
    const { tx, calls } = makeTx({
      candidates: [makeValidatedCandidate({ status: 'SUBMITTED' })],
    });
    mocks.prisma.$transaction.mockImplementation(async (fn) => fn(tx));

    await expectAppError(castVote(baseInput()), 'INVALID_CHOICE');
    expect(calls.participationCreate).toHaveLength(0);
    expect(calls.ballotCreate).toHaveLength(0);
  });

  it('refuse un vote blanc non autorisé', async () => {
    const { tx, calls } = makeTx();
    mocks.prisma.$transaction.mockImplementation(async (fn) => fn(tx));

    await expectAppError(castVote(baseInput({ choices: [] })), 'INVALID_CHOICE');
    expect(calls.participationCreate).toHaveLength(0);
  });

  it('getBallot accepte un compte sans membre avec ALL_ACCOUNTS', async () => {
    const now = Date.now();
    const extras = {
      election: {
        findUnique: vi.fn(async () => ({
          id: 'e1',
          slug: 'scrutin-2027',
          title: 'Scrutin 2027',
          description: null,
          mode: 'UNINOMINAL',
          status: 'VOTING_OPEN',
          voterPolicy: 'ALL_ACCOUNTS',
          opensAt: new Date(now - 3_600_000),
          closesAt: new Date(now + 3_600_000),
          allowPartialVote: true,
          allowBlankVote: false,
          maxChoicesPerPosition: 1,
        })),
      },
      user: {
        findUnique: vi.fn(async () => ({ status: 'ACTIVE', deletedAt: null })),
      },
      voter: { findFirst: vi.fn() },
      member: { findFirst: vi.fn() },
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
                program: null,
                vision: null,
                member: { firstName: 'Awa', lastName: 'Diallo' },
              },
            ],
          },
        ]),
      },
      voteParticipation: { findUnique: vi.fn(async () => null) },
    };
    Object.assign(mocks.prisma, extras);
    try {
      const ballot = await getBallot('e1', { userId: 'u1', memberId: null });
      expect(ballot.election.voterPolicy).toBe('ALL_ACCOUNTS');
      expect(ballot.hasVoted).toBe(false);
      expect(ballot.positions[0].candidates[0]).toMatchObject({
        id: 'c1',
        firstName: 'Awa',
        lastName: 'Diallo',
      });
      expect(extras.user.findUnique).toHaveBeenCalledWith({
        where: { id: 'u1' },
        select: { status: true, deletedAt: true },
      });
      expect(extras.voter.findFirst).not.toHaveBeenCalled();
      expect(extras.voteParticipation.findUnique).toHaveBeenCalledWith({
        where: { electionId_userId: { electionId: 'e1', userId: 'u1' } },
        select: { createdAt: true },
      });
    } finally {
      for (const key of Object.keys(extras)) delete mocks.prisma[key];
    }
  });

  it('getBallot refuse un membre sans carte valide avec MEMBER_CARD', async () => {
    const now = Date.now();
    const extras = {
      election: {
        findUnique: vi.fn(async () => ({
          id: 'e1',
          slug: 'scrutin-2027',
          title: 'Scrutin 2027',
          description: null,
          mode: 'UNINOMINAL',
          status: 'VOTING_OPEN',
          voterPolicy: 'MEMBER_CARD',
          opensAt: new Date(now - 3_600_000),
          closesAt: new Date(now + 3_600_000),
          allowPartialVote: true,
          allowBlankVote: false,
          maxChoicesPerPosition: 1,
        })),
      },
      user: { findUnique: vi.fn() },
      voter: { findFirst: vi.fn() },
      member: { findFirst: vi.fn(async () => null) },
      electionPosition: { findMany: vi.fn(async () => []) },
      voteParticipation: { findUnique: vi.fn(async () => null) },
    };
    Object.assign(mocks.prisma, extras);
    try {
      await expectAppError(
        getBallot('e1', { userId: 'u1', memberId: 'm1' }),
        'NOT_ELIGIBLE',
      );
      expect(extras.member.findFirst).toHaveBeenCalledWith({
        where: {
          id: 'm1',
          userId: 'u1',
          membershipCards: {
            some: {
              status: 'VALID',
              supersededAt: null,
              expiresAt: { gt: expect.any(Date) },
              membership: { status: 'ACTIVE', expiresAt: { gt: expect.any(Date) } },
            },
          },
        },
        select: { id: true },
      });
      expect(extras.electionPosition.findMany).not.toHaveBeenCalled();
    } finally {
      for (const key of Object.keys(extras)) delete mocks.prisma[key];
    }
  });

  it('compte les éligibles selon la politique d’électorat', async () => {
    const allAccounts = {
      election: {
        findUnique: vi.fn(async () => ({ id: 'e1', voterPolicy: 'ALL_ACCOUNTS' })),
      },
      user: { count: vi.fn(async () => 42) },
      voter: { count: vi.fn(async () => 5) },
      voteParticipation: { count: vi.fn(async () => 3) },
      ballot: { count: vi.fn(async () => 3) },
    };
    Object.assign(mocks.prisma, allAccounts);
    try {
      const counts = await getParticipationCounts('e1');
      expect(counts).toMatchObject({
        eligibleCount: 42,
        votesCast: 3,
        ballotsCount: 3,
        reconciled: true,
      });
      expect(allAccounts.user.count).toHaveBeenCalledWith({
        where: { status: 'ACTIVE', deletedAt: null },
      });
      expect(allAccounts.voter.count).not.toHaveBeenCalled();
    } finally {
      for (const key of Object.keys(allAccounts)) delete mocks.prisma[key];
    }

    const memberCard = {
      election: {
        findUnique: vi.fn(async () => ({ id: 'e1', voterPolicy: 'MEMBER_CARD' })),
      },
      member: { count: vi.fn(async () => 17) },
      voter: { count: vi.fn(async () => 5) },
      voteParticipation: { count: vi.fn(async () => 2) },
      ballot: { count: vi.fn(async () => 2) },
    };
    Object.assign(mocks.prisma, memberCard);
    try {
      const counts = await getParticipationCounts('e1');
      expect(counts.eligibleCount).toBe(17);
      expect(memberCard.member.count).toHaveBeenCalledWith({
        where: {
          user: { status: 'ACTIVE', deletedAt: null },
          membershipCards: {
            some: {
              status: 'VALID',
              supersededAt: null,
              expiresAt: { gt: expect.any(Date) },
              membership: { status: 'ACTIVE', expiresAt: { gt: expect.any(Date) } },
            },
          },
        },
      });
      expect(memberCard.voter.count).not.toHaveBeenCalled();
    } finally {
      for (const key of Object.keys(memberCard)) delete mocks.prisma[key];
    }
  });
});
