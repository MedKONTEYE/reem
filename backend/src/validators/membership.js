import { z } from 'zod';

const reasonSchema = z
  .string()
  .trim()
  .min(3, 'Indiquez un motif (3 caractères minimum).')
  .max(1000, 'Le motif est trop long (1 000 caractères maximum).');

export const reasonBodySchema = z.object({
  reason: reasonSchema,
});

export const optionalReasonBodySchema = z.object({
  reason: z
    .string()
    .trim()
    .max(1000, 'Le motif est trop long (1 000 caractères maximum).')
    .optional(),
});

export const emptyBodySchema = z.object({}).passthrough();

const statusSchema = (values) =>
  z.preprocess(
    (value) => (value === '' || value === undefined ? undefined : value),
    z.enum(values, { errorMap: () => ({ message: 'Statut invalide.' }) }).optional(),
  );

export const listRequestsQuerySchema = z.object({
  status: statusSchema(['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED']),
  search: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
    z.string().trim().max(120).optional(),
  ),
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const listCardsQuerySchema = z.object({
  status: statusSchema(['VALID', 'EXPIRED', 'SUSPENDED', 'REVOKED']),
  search: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
    z.string().trim().max(120).optional(),
  ),
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const renewalDecisionSchema = z
  .object({
    action: z.enum(['APPROVE', 'REJECT'], { errorMap: () => ({ message: 'Action invalide.' }) }),
    reason: z.string().trim().max(1000, 'Le motif est trop long (1 000 caractères maximum).').optional(),
  })
  .refine((data) => data.action !== 'REJECT' || (data.reason && data.reason.length >= 3), {
    path: ['reason'],
    message: 'Un motif est requis pour refuser un renouvellement.',
  });

export const listRenewalsQuerySchema = z.object({
  status: statusSchema(['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED']),
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
