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

export const loginSchema = z.object({
  email: emailSchema,
  password: z
    .string()
    .min(1, 'Le mot de passe est requis.')
    .max(128, 'Le mot de passe ne peut pas dépasser 128 caractères.'),
});

export const registerSchema = z.object({
  firstName: nameSchema,
  lastName: nameSchema,
  email: emailSchema,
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
  academicYear: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
    z
      .string()
      .trim()
      .regex(/^\d{4}-\d{4}$/, 'Format attendu : 2026-2027.')
      .optional(),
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
    .max(new Date().getFullYear() + 1, 'L’année d’inscription ne peut pas être dans le futur.'),
  password: passwordSchema,
  acceptTerms: z
    .boolean()
    .refine((value) => value === true, 'Vous devez accepter le traitement de vos données.'),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Le mot de passe actuel est requis.').max(128),
    newPassword: passwordSchema,
  })
  .refine((data) => data.currentPassword !== data.newPassword, {
    path: ['newPassword'],
    message: 'Le nouveau mot de passe doit être différent de l’ancien.',
  });
