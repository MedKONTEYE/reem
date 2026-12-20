import { createApp } from './app.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { disconnectPrisma } from './config/prisma.js';
import { expireMemberships } from './services/membership.service.js';

const app = createApp();

// Balayage quotidien des adhésions échues (+ un passage au démarrage).
// L'expiration est aussi appliquée paresseusement à chaque accès membre.
const expiryTimer = setInterval(() => {
  expireMemberships().catch(() => {});
}, 24 * 60 * 60 * 1000);
expiryTimer.unref();
expireMemberships().catch(() => {});
const server = app.listen(env.PORT, () => {
  logger.info(
    { port: env.PORT, env: env.NODE_ENV },
    `API REEM démarrée sur http://localhost:${env.PORT}/api`,
  );
});

/**
 * Arrêt propre : on cesse d'accepter des connexions, on laisse les requêtes
 * en cours se terminer, puis on ferme le pool PostgreSQL.
 */
async function shutdown(signal) {
  logger.info({ signal }, 'Arrêt demandé, fermeture en cours…');
  const forceExit = setTimeout(() => {
    logger.error('Arrêt forcé après 10 s.');
    process.exit(1);
  }, 10_000);
  forceExit.unref();

  server.close(async () => {
    clearInterval(expiryTimer);
    try {
      await disconnectPrisma();
      logger.info('Arrêt propre terminé.');
      process.exit(0);
    } catch (error) {
      logger.error({ err: error }, 'Erreur pendant la fermeture.');
      process.exit(1);
    }
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('unhandledRejection', (reason) => {
  logger.fatal({ err: reason }, 'Promesse non gérée : arrêt du processus.');
  process.exit(1);
});
process.on('uncaughtException', (error) => {
  logger.fatal({ err: error }, 'Exception non capturée : arrêt du processus.');
  process.exit(1);
});
