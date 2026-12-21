import { z } from 'zod';

const dateSchema = z.coerce.date({
  errorMap: () => ({ message: 'Date invalide (format ISO 8601 attendu).' }),
});

const optionalText = (max) =>
  z.preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
    z.string().trim().max(max, `Ce champ ne peut pas dépasser ${max} caractères.`).optional(),
  );

const scrutinModeSchema = z.enum(['UNINOMINAL', 'LISTE'], {
  errorMap: () => ({ message: 'Mode de scrutin invalide (UNINOMINAL ou LISTE).' }),
});

const voterPolicySchema = z.enum(['VOTER_LIST', 'ALL_ACCOUNTS', 'MEMBER_CARD'], {
  errorMap: () => ({
    message: 'Politique d’électorat invalide (VOTER_LIST, ALL_ACCOUNTS ou MEMBER_CARD).',
  }),
});

const studyLevelSchema = z.enum(
  [
    'ELEMENTAIRE',
    'SIXIEME',
    'CINQUIEME',
    'QUATRIEME',
    'TROISIEME',
    'SECONDE',
    'PREMIERE',
    'TERMINALE',
    'LICENCE_1',
    'LICENCE_2',
    'LICENCE_3',
    'MASTER_1',
    'MASTER_2',
    'DOCTORAT_1',
    'DOCTORAT_2',
    'DOCTORAT_3',
    'AUTRES_PARCOURS',
  ],
  {
    errorMap: () => ({ message: 'Niveau d’études invalide.' }),
  },
);

export const eligibilityRulesSchema = z
  .object({
    minJoinedYear: z.coerce
      .number()
      .int()
      .min(1990, 'Année trop ancienne.')
      .max(new Date().getFullYear() + 1, 'Année dans le futur.')
      .optional(),
    maxJoinedYear: z.coerce
      .number()
      .int()
      .min(1990, 'Année trop ancienne.')
      .max(new Date().getFullYear() + 1, 'Année dans le futur.')
      .optional(),
    minLevel: studyLevelSchema.optional(),
    contributionRequired: z.boolean().optional(),
  })
  .strict()
  .refine(
    (rules) =>
      rules.minJoinedYear === undefined ||
      rules.maxJoinedYear === undefined ||
      rules.minJoinedYear <= rules.maxJoinedYear,
    { message: 'minJoinedYear doit être inférieur ou égal à maxJoinedYear.', path: ['minJoinedYear'] },
  );

const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, 'Le slug doit contenir au moins 3 caractères.')
  .max(80, 'Le slug ne peut pas dépasser 80 caractères.')
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug invalide (minuscules, chiffres et tirets).');

const positionInputSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, 'Le titre du poste est requis.')
    .max(120, 'Le titre du poste est trop long.'),
  description: optionalText(4000),
  order: z.coerce.number().int().min(0).max(999).optional(),
  seats: z.coerce.number().int().min(1).max(50).default(1),
  mode: scrutinModeSchema.nullable().optional(),
  maxChoices: z.coerce.number().int().min(1).max(50).optional(),
  isActive: z.boolean().default(true),
});

const scheduleRefine = (value, ctx) => {
  const { candidacyOpensAt, candidacyClosesAt, opensAt, closesAt } = value;
  if (candidacyOpensAt && candidacyClosesAt && candidacyOpensAt >= candidacyClosesAt) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['candidacyClosesAt'],
      message: 'La clôture des candidatures doit être postérieure à leur ouverture.',
    });
  }
  if (candidacyClosesAt && opensAt && candidacyClosesAt > opensAt) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['opensAt'],
      message: 'L’ouverture du vote doit être postérieure ou égale à la clôture des candidatures.',
    });
  }
  if (opensAt && closesAt && opensAt >= closesAt) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['closesAt'],
      message: 'La clôture du scrutin doit être postérieure à son ouverture.',
    });
  }
};

export const createElectionSchema = z
  .object({
    slug: slugSchema,
    title: z
      .string()
      .trim()
      .min(3, 'Le titre est requis.')
      .max(200, 'Le titre est trop long.'),
    description: optionalText(8000),
    mode: scrutinModeSchema.default('UNINOMINAL'),
    voterPolicy: voterPolicySchema.default('VOTER_LIST'),
    candidacyOpensAt: dateSchema,
    candidacyClosesAt: dateSchema,
    opensAt: dateSchema,
    closesAt: dateSchema,
    eligibilityRules: eligibilityRulesSchema.optional(),
    allowPartialVote: z.boolean().default(true),
    allowBlankVote: z.boolean().default(false),
    maxChoicesPerPosition: z.coerce.number().int().min(1).max(50).default(1),
    positions: z.array(positionInputSchema).max(50).optional(),
  })
  .superRefine(scheduleRefine);

export const updateElectionSchema = z
  .object({
    slug: slugSchema.optional(),
    title: z.string().trim().min(3, 'Le titre est requis.').max(200, 'Le titre est trop long.').optional(),
    description: optionalText(8000),
    mode: scrutinModeSchema.optional(),
    voterPolicy: voterPolicySchema.optional(),
    candidacyOpensAt: dateSchema.optional(),
    candidacyClosesAt: dateSchema.optional(),
    opensAt: dateSchema.optional(),
    closesAt: dateSchema.optional(),
    eligibilityRules: eligibilityRulesSchema.optional(),
    allowPartialVote: z.boolean().optional(),
    allowBlankVote: z.boolean().optional(),
    maxChoicesPerPosition: z.coerce.number().int().min(1).max(50).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'Aucune modification fournie.',
  });

export const createPositionSchema = positionInputSchema;
export const updatePositionSchema = positionInputSchema
  .partial()
  .refine((value) => Object.keys(value).length > 0, {
    message: 'Aucune modification fournie.',
  });

export const listElectionsQuerySchema = z.object({
  status: z.preprocess(
    (value) => (value === '' || value === undefined ? undefined : value),
    z
      .enum(
        [
          'DRAFT',
          'CANDIDACIES_OPEN',
          'CANDIDACIES_CLOSED',
          'VOTING_OPEN',
          'CLOSED',
          'RESULTS_PUBLISHED',
          'ARCHIVED',
          'CANCELLED',
        ],
        { errorMap: () => ({ message: 'Statut d’élection invalide.' }) },
      )
      .optional(),
  ),
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const listVotersQuerySchema = z.object({
  status: z.preprocess(
    (value) => (value === '' || value === undefined ? undefined : value),
    z
      .enum(['PROPOSED', 'APPROVED', 'REVOKED'], {
        errorMap: () => ({ message: 'Statut d’électeur invalide.' }),
      })
      .optional(),
  ),
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const importVotersSchema = z
  .object({
    csv: z
      .string()
      .min(1, 'Le contenu CSV est vide.')
      .max(200_000, 'Le fichier CSV est trop volumineux (200 000 caractères maximum).')
      .optional(),
    memberNumbers: z
      .array(z.string().trim().min(1).max(40))
      .min(1)
      .max(2000, 'Import limité à 2 000 numéros par requête.')
      .optional(),
  })
  .refine((value) => Boolean(value.csv) || Boolean(value.memberNumbers?.length), {
    message: 'Fournissez un contenu CSV ou une liste de numéros de membre.',
  });

export const castVoteSchema = z.object({
  choices: z
    .array(
      z.object({
        positionId: z.string().trim().min(10).max(40),
        candidateIds: z.array(z.string().trim().min(10).max(40)).min(1).max(50),
      }),
    )
    .max(100, 'Trop de postes dans le bulletin.'),
});

export const verifyReceiptSchema = z.object({
  receiptCode: z.string().trim().min(8, 'Code de vérification invalide.').max(40),
});

export const auditQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

// ---------------------------------------------------------------------------
// Candidatures
// ---------------------------------------------------------------------------

export const createCandidacySchema = z.object({
  positionId: z.string().trim().min(10, 'Poste invalide.').max(40),
  headline: optionalText(200),
  presentation: optionalText(5000),
  academicPath: optionalText(3000),
  associativeExperience: optionalText(3000),
  program: optionalText(5000),
  vision: optionalText(5000),
});

export const updateCandidacySchema = createCandidacySchema
  .partial()
  .refine((value) => Object.keys(value).length > 0, {
    message: 'Aucune modification fournie.',
  });

export const rejectCandidacySchema = z.object({
  reason: z
    .string()
    .trim()
    .min(3, 'Indiquez un motif de rejet (3 caractères minimum).')
    .max(1000, 'Le motif est trop long (1 000 caractères maximum).'),
});
