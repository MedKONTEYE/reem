import { checkDatabase } from '../config/prisma.js';
import { logger } from '../config/logger.js';

/** Vivacité du processus (aucun accès base). */
export function live(req, res) {
  res.status(200).json({
    success: true,
    data: {
      status: 'ok',
      uptimeSeconds: Math.round(process.uptime()),
    },
    requestId: req.id,
  });
}

/** Disponibilité complète : processus + base de données. */
export async function ready(req, res) {
  const startedAt = Date.now();
  try {
    await checkDatabase();
    res.status(200).json({
      success: true,
      data: {
        status: 'ok',
        database: 'up',
        latencyMs: Date.now() - startedAt,
        uptimeSeconds: Math.round(process.uptime()),
      },
      requestId: req.id,
    });
  } catch (error) {
    logger.error({ err: error, requestId: req.id }, 'health.database_unreachable');
    res.status(503).json({
      success: false,
      error: { code: 'DATABASE_UNAVAILABLE', message: 'Base de données indisponible.' },
      requestId: req.id,
    });
  }
}
