import { z } from 'zod';
import { emailSchema, passwordSchema, phoneSchema } from './common.js';

const nameSchema = z
  .string()
  .trim()
  .min(2, 'Ce champ doit contenir au moins 2 caractères.')
  .max(80, 'Ce champ ne peut pas dépasser 80 caractères.')
  .regex(/^[\p{L}\p{M}\s'-]+$/u, 'Utilisez uniquement des lettres, espaces, apostrophes ou tirets.');

const optionalText = (max, message) =>
  z.preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
    z.string().trim().max(max, message).optional(),
  );

const roleKeySchema = z.string().trim().min(1).max(50);

export const listUsersQuerySchema = z.object({
  status: z.preprocess(
    (value) => (value === '' || value === undefined ? undefined : value),
    z.enum(['PENDING', 'ACTIVE', 'SUSPENDED', 'DISABLED'], {
      errorMap: () => ({ message: 'Statut invalide.' }),
    }).optional(),
  ),
  role: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
    z.string().trim().max(50).optional(),
  ),
  search: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
    z.string().trim().max(120).optional(),
  ),
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const memberProfileSchema = z.object({
  firstName: nameSchema,
  lastName: nameSchema,
  phone: phoneSchema,
  level: z.enum(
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
      errorMap: () => ({ message: 'Sélectionnez un niveau d’études valide.' }),
    },
  ),
  institution: optionalText(160, 'Le nom de l’établissement est trop long.'),
  fieldOfStudy: optionalText(160, 'La filière est trop longue.'),
  specialty: optionalText(160, 'La spécialité est trop longue.'),
  academicYear: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
    z.string().trim().regex(/^\d{4}-\d{4}$/, 'Format attendu : 2026-2027.').optional(),
  ),
  locationType: z
    .enum(['MISSIRAH', 'DAKAR', 'AUTRE_REGION', 'ETRANGER'], {
      errorMap: () => ({ message: 'Sélectionnez une localisation valide.' }),
    })
    .default('MISSIRAH'),
  city: optionalText(120, 'Le nom de la ville est trop long.'),
  country: optionalText(80, 'Le nom du pays est trop long.'),
  joinedYear: z.coerce
    .number()
    .int('L’année d’inscription doit être un nombre entier.')
    .min(1990, 'L’année d’inscription est trop ancienne.')
    .max(new Date().getFullYear() + 1, 'L’année d’inscription ne peut pas être dans le futur.')
    .optional(),
});

export const createUserSchema = z
  .object({
    email: emailSchema,
    password: passwordSchema,
    roles: z.array(roleKeySchema).min(1, 'Sélectionnez au moins un rôle.').max(8).default(['MEMBRE']),
    createMember: z.boolean().default(false),
    member: memberProfileSchema.optional(),
  })
  .refine((data) => !data.createMember || Boolean(data.member), {
    path: ['member'],
    message: 'Les informations du dossier de membre sont requises.',
  });

export const updateUserSchema = z
  .object({
    email: emailSchema.optional(),
    status: z.enum(['PENDING', 'ACTIVE', 'SUSPENDED', 'DISABLED'], {
      errorMap: () => ({ message: 'Statut invalide.' }),
    }).optional(),
    roles: z.array(roleKeySchema).min(1, 'Sélectionnez au moins un rôle.').max(8).optional(),
  })
  .refine((data) => data.email !== undefined || data.status !== undefined || data.roles !== undefined, {
    message: 'Aucune modification fournie.',
  });

export const resetPasswordSchema = z.object({
  newPassword: passwordSchema,
});
