import { z } from 'zod';

/** Pagination standard, partagée par les futures routes de liste. */
export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

/** Paramètre d'URL : identifiant cuid Prisma. */
export const idParamSchema = z.object({
  id: z.string().min(10).max(40),
});

/**
 * Mot de passe : 12 caractères minimum, une minuscule, une majuscule,
 * un chiffre. La longueur prime sur la complexité symbolique.
 */
export const passwordSchema = z
  .string()
  .min(12, 'Le mot de passe doit contenir au moins 12 caractères.')
  .max(128, 'Le mot de passe ne peut pas dépasser 128 caractères.')
  .regex(/[a-z]/, 'Le mot de passe doit contenir une minuscule.')
  .regex(/[A-Z]/, 'Le mot de passe doit contenir une majuscule.')
  .regex(/[0-9]/, 'Le mot de passe doit contenir un chiffre.');

/** Téléphone sénégalais, avec tolérances de formatage international. */
export const phoneSchema = z
  .string()
  .trim()
  .min(9)
  .max(20)
  .regex(/^\+?[0-9 ()-]{9,20}$/, 'Numéro de téléphone invalide.');

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email('Adresse électronique invalide.')
  .max(190);
