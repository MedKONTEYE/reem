import 'dotenv/config';
import { z } from 'zod';

/**
 * Validation stricte de la configuration au démarrage.
 * L'application refuse de démarrer si un secret est absent ou trop faible :
 * c'est volontaire (fail-fast) pour éviter une mise en production silencieuse
 * avec des valeurs de démonstration.
 */
const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(4000),

    DATABASE_URL: z.string().min(1, 'DATABASE_URL est requis'),

    CORS_ORIGIN: z.string().default('http://localhost:5173'),
    // Proxys de confiance Express pour req.ip (rate limiting, audit).
    // 'loopback' par défaut : seul un proxy local (Nginx/Caddy) est cru.
    TRUST_PROXY: z.string().trim().min(1).default('loopback'),

    JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET doit faire au moins 32 caractères'),
    JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET doit faire au moins 32 caractères'),
    COOKIE_SECRET: z.string().min(32, 'COOKIE_SECRET doit faire au moins 32 caractères'),
    ACCESS_TOKEN_TTL: z.string().default('15m'),
    REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(7),
    // Déconnexion automatique après ce délai sans activité (requête authentifiée
    // ou signal d'activité du client). 15 minutes par défaut.
    SESSION_IDLE_TIMEOUT_MINUTES: z.coerce.number().int().min(1).max(120).default(15),
    AUTH_MAX_FAILED_ATTEMPTS: z.coerce.number().int().min(3).max(20).default(5),
    AUTH_LOCK_MINUTES: z.coerce.number().int().min(1).max(1440).default(15),

    VOTE_TOKEN_HMAC_KEY: z.string().min(32, 'VOTE_TOKEN_HMAC_KEY doit faire au moins 32 caractères'),
    VOTE_BALLOT_HMAC_KEY: z.string().min(32, 'VOTE_BALLOT_HMAC_KEY doit faire au moins 32 caractères'),
    CARD_LOGO_PATH: z.string().optional(),

    UPLOAD_DIR: z.string().default('./uploads'),
    MAX_UPLOAD_MB: z.coerce.number().int().positive().default(15),

    // Local en développement ; Firebase Storage en production (Cloud Functions).
    STORAGE_DRIVER: z.enum(['local', 'firebase']).default('local'),
    STORAGE_BUCKET: z.string().trim().min(1).optional(),
  })
  .superRefine((value, ctx) => {
    if (value.STORAGE_DRIVER === 'firebase' && !value.STORAGE_BUCKET) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['STORAGE_BUCKET'],
        message: 'STORAGE_BUCKET est requis quand STORAGE_DRIVER=firebase.',
      });
    }
    if (value.VOTE_TOKEN_HMAC_KEY === value.VOTE_BALLOT_HMAC_KEY) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['VOTE_BALLOT_HMAC_KEY'],
        message:
          'La clé des bulletins doit être différente de celle des jetons, sinon la jointure anonymisante devient possible.',
      });
    }
    if (value.NODE_ENV === 'production') {
      const banned = /change-me|example|demo|test/i;
      for (const key of [
        'JWT_ACCESS_SECRET',
        'JWT_REFRESH_SECRET',
        'COOKIE_SECRET',
        'VOTE_TOKEN_HMAC_KEY',
        'VOTE_BALLOT_HMAC_KEY',
      ]) {
        if (banned.test(value[key])) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [key],
            message: `${key} contient encore une valeur de démonstration.`,
          });
        }
      }
    }
  });

const parsed = schema.safeParse(process.env);

if (!parsed.success) {
  const details = parsed.error.issues
    .map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
    .join('\n');
  // eslint-disable-next-line no-console
  console.error(`\nConfiguration invalide :\n${details}\n\nVérifiez backend/.env (modèle : backend/.env.example).\n`);
  process.exit(1);
}

export const env = parsed.data;
export const isProd = env.NODE_ENV === 'production';
export const isTest = env.NODE_ENV === 'test';
export const corsOrigins = env.CORS_ORIGIN.split(',').map((origin) => origin.trim()).filter(Boolean);

/**
 * Origines autorisées pour CORS et l'anti-CSRF.
 * En développement uniquement, les domaines des tunnels de partage
 * (`npm run share`) sont acceptés : *.loca.lt (localtunnel),
 * *.trycloudflare.com (Cloudflare) et *.ngrok*.app / *.ngrok.io (ngrok).
 * Jamais en production.
 */
const TUNNEL_HOSTNAMES = [
  /(^|\.)loca\.lt$/,
  /(^|\.)trycloudflare\.com$/,
  /(^|\.)ngrok(-free)?\.app$/,
  /(^|\.)ngrok\.io$/,
];

export function isOriginAllowed(origin) {
  if (!origin) return true;
  if (corsOrigins.includes(origin)) return true;
  if (isProd) return false;
  try {
    const hostname = new URL(origin).hostname;
    return TUNNEL_HOSTNAMES.some((pattern) => pattern.test(hostname));
  } catch {
    return false;
  }
}
