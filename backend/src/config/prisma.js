import { PrismaClient } from '@prisma/client';
import { env, isProd } from './env.js';
import { logger } from './logger.js';

/**
 * Client Prisma unique pour tout le processus.
 * En développement, le rechargement à chaud de Node recréerait un client
 * à chaque cycle : on le conserve sur globalThis pour éviter la saturation
 * du pool de connexions PostgreSQL.
 */
const globalForPrisma = globalThis;

export const prisma =
  globalForPrisma.__reemPrisma ??
  new PrismaClient({
    datasources: { db: { url: env.DATABASE_URL } },
    log: isProd
      ? [{ emit: 'event', level: 'error' }]
      : [
          { emit: 'event', level: 'query' },
          { emit: 'event', level: 'warn' },
          { emit: 'event', level: 'error' },
        ],
  });

if (!isProd) {
  prisma.$on('query', (event) => {
    logger.debug({ durationMs: event.duration, query: event.query }, 'prisma.query');
  });
}

prisma.$on('warn', (event) => logger.warn({ target: event.target, message: event.message }, 'prisma.warn'));
prisma.$on('error', (event) => logger.error({ target: event.target, message: event.message }, 'prisma.error'));

if (!isProd) globalForPrisma.__reemPrisma = prisma;

/** Sonde de disponibilité utilisée par /api/health. */
export async function checkDatabase() {
  await prisma.$queryRaw`SELECT 1`;
  return true;
}

export async function disconnectPrisma() {
  await prisma.$disconnect();
}
