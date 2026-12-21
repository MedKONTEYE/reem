import { describe, expect, it } from 'vitest';
import { AppError } from '../src/utils/AppError.js';
import {
  assertCandidacyWindow,
  assertScheduleOrder,
  assertVotingWindow,
  computeParticipationRate,
  computeTally,
  evaluateEligibility,
  nextElectionStatus,
  normalizeReceiptCode,
  parseVoterCsv,
  roundToTimeSlot,
  validateChoices,
} from '../src/utils/scrutin.js';
import {
  createCandidacySchema,
  createElectionSchema,
  rejectCandidacySchema,
  updatePositionSchema,
} from '../src/validators/elections.js';

function expectAppError(fn, code) {
  try {
    fn();
  } catch (error) {
    expect(error).toBeInstanceOf(AppError);
    expect(error.code).toBe(code);
    return;
  }
  throw new Error(`Une erreur applicative ${code} était attendue.`);
}

describe('Scrutin — machine à états', () => {
  it('suit le cycle nominal DRAFT → … → ARCHIVED', () => {
    expect(nextElectionStatus('openCandidacies', 'DRAFT')).toBe('CANDIDACIES_OPEN');
    expect(nextElectionStatus('closeCandidacies', 'CANDIDACIES_OPEN')).toBe('CANDIDACIES_CLOSED');
    expect(nextElectionStatus('openVoting', 'CANDIDACIES_CLOSED')).toBe('VOTING_OPEN');
    expect(nextElectionStatus('closeVoting', 'VOTING_OPEN')).toBe('CLOSED');
    expect(nextElectionStatus('publishResults', 'CLOSED')).toBe('RESULTS_PUBLISHED');
    expect(nextElectionStatus('archive', 'RESULTS_PUBLISHED')).toBe('ARCHIVED');
    expect(nextElectionStatus('archive', 'CLOSED')).toBe('ARCHIVED');
  });

  it('refuse les sauts d’étape et les réouvertures', () => {
    expectAppError(() => nextElectionStatus('openVoting', 'DRAFT'), 'INVALID_ELECTION_STATUS');
    expectAppError(() => nextElectionStatus('closeVoting', 'CLOSED'), 'INVALID_ELECTION_STATUS');
    expectAppError(() => nextElectionStatus('openVoting', 'RESULTS_PUBLISHED'), 'INVALID_ELECTION_STATUS');
  });

  it('vérifie la chronologie du calendrier', () => {
    expect(
      assertScheduleOrder({
        candidacyOpensAt: '2027-01-01T00:00:00Z',
        candidacyClosesAt: '2027-01-10T00:00:00Z',
        opensAt: '2027-01-15T09:00:00Z',
        closesAt: '2027-01-17T18:00:00Z',
      }),
    ).toBe(true);

    expectAppError(
      () =>
        assertScheduleOrder({
          candidacyOpensAt: '2027-01-10T00:00:00Z',
          candidacyClosesAt: '2027-01-01T00:00:00Z',
          opensAt: '2027-01-15T09:00:00Z',
          closesAt: '2027-01-17T18:00:00Z',
        }),
      'INVALID_SCHEDULE',
    );
    expectAppError(
      () =>
        assertScheduleOrder({
          candidacyOpensAt: '2027-01-01T00:00:00Z',
          candidacyClosesAt: '2027-01-16T00:00:00Z',
          opensAt: '2027-01-15T09:00:00Z',
          closesAt: '2027-01-17T18:00:00Z',
        }),
      'INVALID_SCHEDULE',
    );
  });

  it('n’autorise le vote que dans la fenêtre et au statut VOTING_OPEN', () => {
    const election = {
      status: 'VOTING_OPEN',
      opensAt: new Date('2027-01-16T09:00:00Z'),
      closesAt: new Date('2027-01-16T11:00:00Z'),
    };
    expect(assertVotingWindow(election, new Date('2027-01-16T10:00:00Z'))).toBe(true);
    expectAppError(
      () => assertVotingWindow(election, new Date('2027-01-16T08:59:59Z')),
      'ELECTION_CLOSED',
    );
    expectAppError(
      () => assertVotingWindow(election, new Date('2027-01-16T11:00:00Z')),
      'ELECTION_CLOSED',
    );
    expectAppError(
      () => assertVotingWindow({ ...election, status: 'CLOSED' }, new Date('2027-01-16T10:00:00Z')),
      'ELECTION_CLOSED',
    );
  });

  it('n’autorise le dépôt des candidatures que dans la fenêtre et au statut CANDIDACIES_OPEN', () => {
    const election = {
      status: 'CANDIDACIES_OPEN',
      candidacyOpensAt: new Date('2027-01-01T00:00:00Z'),
      candidacyClosesAt: new Date('2027-01-10T00:00:00Z'),
    };
    expect(assertCandidacyWindow(election, new Date('2027-01-05T00:00:00Z'))).toBe(true);
    expectAppError(
      () => assertCandidacyWindow(election, new Date('2027-01-10T00:00:00Z')),
      'CANDIDACY_CLOSED',
    );
    expectAppError(
      () => assertCandidacyWindow({ ...election, status: 'CANDIDACIES_CLOSED' }, new Date('2027-01-05T00:00:00Z')),
      'CANDIDACY_CLOSED',
    );
  });
});

describe('Scrutin — éligibilité', () => {
  const member = {
    status: 'ACTIVE',
    joinedYear: 2024,
    level: 'MASTER_1',
  };

  it('accepte un membre actif sans règle particulière', () => {
    expect(evaluateEligibility(member, null)).toEqual({ eligible: true, reasons: [] });
  });

  it('refuse un membre dont l’adhésion n’est pas active', () => {
    const result = evaluateEligibility({ ...member, status: 'SUSPENDED' }, null);
    expect(result.eligible).toBe(false);
    expect(result.reasons).toContain('MEMBERSHIP_NOT_ACTIVE');
  });

  it('applique les règles déclaratives', () => {
    expect(
      evaluateEligibility(member, {
        maxJoinedYear: 2026,
        minLevel: 'LICENCE_3',
        contributionRequired: true,
      }, { hasValidContribution: true }),
    ).toEqual({ eligible: true, reasons: [] });

    const result = evaluateEligibility(member, {
      maxJoinedYear: 2023,
      minLevel: 'DOCTORAT_1',
      contributionRequired: true,
    }, { hasValidContribution: false });
    expect(result.eligible).toBe(false);
    expect(result.reasons).toEqual(
      expect.arrayContaining([
        'JOINED_YEAR_ABOVE_MAX',
        'STUDY_LEVEL_TOO_LOW',
        'CONTRIBUTION_NOT_UP_TO_DATE',
      ]),
    );
  });

  it('gère minJoinedYear et l’absence de membre', () => {
    expect(evaluateEligibility(member, { minJoinedYear: 2025 }).reasons).toContain('JOINED_YEAR_BELOW_MIN');
    expect(evaluateEligibility(member, { minJoinedYear: 2023 }).eligible).toBe(true);
    expect(evaluateEligibility(null)).toEqual({ eligible: false, reasons: ['MEMBER_NOT_FOUND'] });
  });
});

describe('Scrutin — validation des choix', () => {
  const election = {
    id: 'e1',
    mode: 'UNINOMINAL',
    allowPartialVote: true,
    allowBlankVote: false,
    maxChoicesPerPosition: 1,
  };
  const positions = [
    { id: 'p1', title: 'Président', isActive: true, maxChoices: 1, seats: 1 },
    { id: 'p2', title: 'Secrétaire général', isActive: true, maxChoices: 2, seats: 1 },
    { id: 'p3', title: 'Poste désactivé', isActive: false, maxChoices: 1, seats: 1 },
  ];
  const candidates = [
    { id: 'c1', positionId: 'p1', status: 'VALIDATED' },
    { id: 'c2', positionId: 'p1', status: 'VALIDATED' },
    { id: 'c3', positionId: 'p1', status: 'SUBMITTED' },
    { id: 'c4', positionId: 'p2', status: 'VALIDATED' },
    { id: 'c5', positionId: 'p2', status: 'VALIDATED' },
    { id: 'c6', positionId: 'p2', status: 'VALIDATED', withdrawnAt: new Date() },
    { id: 'c7', positionId: 'p3', status: 'VALIDATED' },
  ];

  it('produit des lignes classées et filtrées', () => {
    const lines = validateChoices(election, positions, candidates, [
      { positionId: 'p1', candidateIds: ['c2'] },
      { positionId: 'p2', candidateIds: ['c5', 'c4'] },
    ]);
    expect(lines).toEqual([
      { positionId: 'p1', candidateId: 'c2', rank: 1 },
      { positionId: 'p2', candidateId: 'c5', rank: 1 },
      { positionId: 'p2', candidateId: 'c4', rank: 2 },
    ]);
  });

  it('accepte le vote partiel si allowPartialVote', () => {
    const lines = validateChoices(election, positions, candidates, [
      { positionId: 'p1', candidateIds: ['c1'] },
    ]);
    expect(lines).toHaveLength(1);
  });

  it('impose tous les postes pourvus si allowPartialVote est faux', () => {
    const strict = { ...election, allowPartialVote: false };
    expectAppError(
      () => validateChoices(strict, positions, candidates, [{ positionId: 'p1', candidateIds: ['c1'] }]),
      'INVALID_CHOICE',
    );
    expect(
      validateChoices(strict, positions, candidates, [
        { positionId: 'p1', candidateIds: ['c1'] },
        { positionId: 'p2', candidateIds: ['c4'] },
      ]),
    ).toHaveLength(2);
  });

  it('gère le vote blanc selon allowBlankVote', () => {
    expectAppError(() => validateChoices(election, positions, candidates, []), 'INVALID_CHOICE');
    const blankAllowed = { ...election, allowBlankVote: true, allowPartialVote: false };
    expect(validateChoices(blankAllowed, positions, candidates, [])).toEqual([]);
  });

  it('refuse candidat non validé, retiré, d’un autre poste ou poste inactif', () => {
    expectAppError(
      () => validateChoices(election, positions, candidates, [{ positionId: 'p1', candidateIds: ['c3'] }]),
      'INVALID_CHOICE',
    );
    expectAppError(
      () => validateChoices(election, positions, candidates, [{ positionId: 'p2', candidateIds: ['c6'] }]),
      'INVALID_CHOICE',
    );
    expectAppError(
      () => validateChoices(election, positions, candidates, [{ positionId: 'p1', candidateIds: ['c4'] }]),
      'INVALID_CHOICE',
    );
    expectAppError(
      () => validateChoices(election, positions, candidates, [{ positionId: 'p3', candidateIds: ['c7'] }]),
      'INVALID_CHOICE',
    );
  });

  it('refuse doublons et dépassement du plafond', () => {
    expectAppError(
      () =>
        validateChoices(election, positions, candidates, [
          { positionId: 'p1', candidateIds: ['c1'] },
          { positionId: 'p1', candidateIds: ['c2'] },
        ]),
      'INVALID_CHOICE',
    );
    expectAppError(
      () => validateChoices(election, positions, candidates, [{ positionId: 'p1', candidateIds: ['c1', 'c2'] }]),
      'INVALID_CHOICE',
    );
    expectAppError(
      () => validateChoices(election, positions, candidates, [{ positionId: 'p1', candidateIds: ['c1', 'c1'] }]),
      'INVALID_CHOICE',
    );
  });
});

describe('Scrutin — décompte', () => {
  const positions = [
    { id: 'p1', isActive: true, seats: 1, order: 1 },
    { id: 'p2', isActive: true, seats: 2, order: 2 },
    { id: 'p3', isActive: true, seats: 1, order: 3 },
    { id: 'p4', isActive: false, seats: 1, order: 4 },
  ];
  const candidates = [
    { id: 'c1', positionId: 'p1', status: 'VALIDATED' },
    { id: 'c2', positionId: 'p1', status: 'VALIDATED' },
    { id: 'c3', positionId: 'p1', status: 'SUBMITTED' },
    { id: 'd1', positionId: 'p2', status: 'VALIDATED' },
    { id: 'd2', positionId: 'p2', status: 'VALIDATED' },
    { id: 'd3', positionId: 'p2', status: 'VALIDATED' },
    { id: 'c4', positionId: 'p3', status: 'VALIDATED' },
    { id: 'x1', positionId: 'p4', status: 'VALIDATED' },
  ];
  const ballotLines = [
    ...['c1', 'c1', 'c1', 'c2'].map((candidateId) => ({ positionId: 'p1', candidateId, rank: 1 })),
    ...['c3', 'c3', 'c3', 'c3', 'c3'].map((candidateId) => ({ positionId: 'p1', candidateId, rank: 1 })),
    ...['d1', 'd1', 'd2', 'd3'].map((candidateId) => ({ positionId: 'p2', candidateId, rank: 1 })),
    { positionId: 'p3', candidateId: 'c4', rank: 1 },
    { positionId: 'p4', candidateId: 'x1', rank: 1 },
  ];

  it('calcule votes, pourcentages, rangs et élus', () => {
    const rows = computeTally({ positions, candidates, ballotLines });

    const p1 = rows.filter((row) => row.positionId === 'p1');
    expect(p1).toHaveLength(2); // c1 et c2 uniquement (c3 non validé)
    expect(p1[0]).toMatchObject({ candidateId: 'c1', votes: 3, percentage: 75, rank: 1, isElected: true });
    expect(p1[1]).toMatchObject({ candidateId: 'c2', votes: 1, percentage: 25, rank: 2, isElected: false });

    const p2 = rows.filter((row) => row.positionId === 'p2');
    expect(p2.map((row) => row.candidateId)).toEqual(['d1', 'd2', 'd3']);
    expect(p2[0]).toMatchObject({ votes: 2, percentage: 50, rank: 1, isElected: true });
    expect(p2[1]).toMatchObject({ votes: 1, percentage: 25, rank: 2, isElected: true });
    expect(p2[2]).toMatchObject({ votes: 1, percentage: 25, rank: 3, isElected: false });

    // Poste désactivé ignoré ; candidat sans voix non élu.
    expect(rows.some((row) => row.positionId === 'p4')).toBe(false);
    const p3 = rows.find((row) => row.candidateId === 'c4');
    expect(p3).toMatchObject({ votes: 1, percentage: 100, rank: 1, isElected: true });
  });

  it('gère l’absence de bulletin sans division par zéro', () => {
    const rows = computeTally({ positions, candidates, ballotLines: [] });
    expect(rows.every((row) => row.votes === 0 && row.percentage === 0 && row.isElected === false)).toBe(true);
  });

  it('rend le classement des ex æquo déterministe', () => {
    const rows = computeTally({
      positions: [{ id: 'p1', isActive: true, seats: 1, order: 1 }],
      candidates: [
        { id: 'z', positionId: 'p1', status: 'VALIDATED' },
        { id: 'a', positionId: 'p1', status: 'VALIDATED' },
      ],
      ballotLines: [
        { positionId: 'p1', candidateId: 'z', rank: 1 },
        { positionId: 'p1', candidateId: 'a', rank: 1 },
      ],
    });
    expect(rows.map((row) => row.candidateId)).toEqual(['a', 'z']);
    expect(rows[0].isElected).toBe(true);
    expect(rows[1].isElected).toBe(false);
  });
});

describe('Scrutin — utilitaires', () => {
  it('calcule le taux de participation', () => {
    expect(computeParticipationRate(1, 3)).toBe(33.33);
    expect(computeParticipationRate(0, 0)).toBe(0);
    expect(computeParticipationRate(5, 5)).toBe(100);
  });

  it('arrondit les horodatages de vote à un créneau de 15 minutes ancré sur l’ouverture', () => {
    const opensAt = new Date('2027-01-16T09:07:00.000Z');
    expect(roundToTimeSlot(new Date('2027-01-16T09:07:00.000Z'), 15, opensAt).toISOString()).toBe(
      '2027-01-16T09:07:00.000Z',
    );
    expect(roundToTimeSlot(new Date('2027-01-16T09:22:00.000Z'), 15, opensAt).toISOString()).toBe(
      '2027-01-16T09:22:00.000Z',
    );
    expect(roundToTimeSlot(new Date('2027-01-16T09:36:59.999Z'), 15, opensAt).toISOString()).toBe(
      '2027-01-16T09:22:00.000Z',
    );
    // Le créneau ne peut jamais précéder l'ouverture du scrutin.
    expect(roundToTimeSlot(new Date('2027-01-16T09:07:01.000Z'), 15, opensAt).getTime()).toBeGreaterThanOrEqual(
      opensAt.getTime(),
    );
  });

  it('normalise et rejette les codes de vérification', () => {
    expect(normalizeReceiptCode('a1b2c3d4e5f67890')).toBe('A1B2-C3D4-E5F6-7890');
    expect(normalizeReceiptCode('a1b2-c3d4-e5f6-7890')).toBe('A1B2-C3D4-E5F6-7890');
    expect(normalizeReceiptCode(' A1B2 C3D4 E5F6 7890 ')).toBe('A1B2-C3D4-E5F6-7890');
    expect(normalizeReceiptCode('A1B2-C3D4-E5F6-7890-EXTRA')).toBeNull();
    expect(normalizeReceiptCode('ZZZZ-C3D4-E5F6-7890')).toBeNull();
    expect(normalizeReceiptCode('')).toBeNull();
    expect(normalizeReceiptCode(null)).toBeNull();
  });

  it('analyse un CSV de numéros de membre', () => {
    const entries = parseVoterCsv('\uFEFFmemberNumber,note\nREEM-2026-0001,À jour\n# commentaire\n\nREEM-2026-0002\n');
    expect(entries).toEqual([
      { line: 2, memberNumber: 'REEM-2026-0001', note: 'À jour' },
      { line: 5, memberNumber: 'REEM-2026-0002', note: undefined },
    ]);
  });

  it('valide le schéma de création d’élection et rejette un calendrier incohérent', () => {
    const base = {
      slug: 'bureau-2027',
      title: 'Élection du bureau 2027',
      candidacyOpensAt: '2027-01-01T00:00:00.000Z',
      candidacyClosesAt: '2027-01-10T00:00:00.000Z',
      opensAt: '2027-01-15T09:00:00.000Z',
      closesAt: '2027-01-17T18:00:00.000Z',
    };
    const parsed = createElectionSchema.parse(base);
    expect(parsed.mode).toBe('UNINOMINAL');
    expect(parsed.voterPolicy).toBe('VOTER_LIST');
    expect(parsed.allowPartialVote).toBe(true);
    expect(parsed.allowBlankVote).toBe(false);
    expect(parsed.maxChoicesPerPosition).toBe(1);
    expect(parsed.candidacyOpensAt).toBeInstanceOf(Date);

    expect(createElectionSchema.parse({ ...base, voterPolicy: 'ALL_ACCOUNTS' }).voterPolicy).toBe(
      'ALL_ACCOUNTS',
    );
    expect(createElectionSchema.parse({ ...base, voterPolicy: 'MEMBER_CARD' }).voterPolicy).toBe(
      'MEMBER_CARD',
    );
    expect(createElectionSchema.safeParse({ ...base, voterPolicy: 'AUTRE' }).success).toBe(false);

    const bad = createElectionSchema.safeParse({ ...base, opensAt: '2027-01-09T00:00:00.000Z' });
    expect(bad.success).toBe(false);
  });

  it('valide les schémas de candidature', () => {
    const draft = createCandidacySchema.parse({
      positionId: 'clx1234567890',
      headline: '  Pour une meilleure association  ',
      presentation: '',
    });
    expect(draft).toEqual({
      positionId: 'clx1234567890',
      headline: 'Pour une meilleure association',
      presentation: undefined,
    });

    expect(createCandidacySchema.safeParse({ positionId: 'court' }).success).toBe(false);
    expect(rejectCandidacySchema.safeParse({ reason: ' ' }).success).toBe(false);
    expect(rejectCandidacySchema.parse({ reason: 'Dossier incomplet' }).reason).toBe(
      'Dossier incomplet',
    );
  });

  it('ne réinjecte pas de valeurs par défaut lors d’une mise à jour partielle de poste', () => {
    const parsed = updatePositionSchema.parse({ title: 'Nouveau titre' });
    expect(parsed).toEqual({ title: 'Nouveau titre' });
  });
});
