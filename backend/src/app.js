import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import pinoHttp from 'pino-http';
import { env, isOriginAllowed, isProd } from './config/env.js';
import { logger } from './config/logger.js';
import { requestId } from './middlewares/requestId.js';
import { globalLimiter } from './middlewares/rateLimits.js';
import { notFoundHandler, errorHandler } from './middlewares/errorHandler.js';
import apiRoutes from './routes/index.js';

/**
 * Construit l'application Express.
 * Séparé de server.js pour permettre les tests d'intégration (Supertest)
 * sans ouvrir de port.
 */
export function createApp() {
  const app = express();

  // Derrière un reverse proxy (Nginx / Caddy), nécessaire pour que req.ip
  // reflète l'adresse réelle et non celle du proxy.
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(requestId);
  app.use(
    pinoHttp({
      logger,
      customProps: (req) => ({ requestId: req.id }),
      autoLogging: {
        ignore: (req) => req.url === '/api/health/live',
      },
      customLogLevel: (req, res, err) => {
        if (err || res.statusCode >= 500) return 'error';
        if (res.statusCode >= 400) return 'warn';
        return 'info';
      },
    }),
  );

  app.use(
    helmet({
      // La CSP est gérée par le serveur web en production ; désactivée ici
      // pour ne pas gêner Vite en développement.
      contentSecurityPolicy: isProd ? undefined : false,
      crossOriginResourcePolicy: { policy: 'same-site' },
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
      hsts: isProd ? { maxAge: 31_536_000, includeSubDomains: true } : false,
    }),
  );

  app.use(
    cors({
      origin: (origin, callback) => {
        // Requêtes same-origin / outils sans en-tête Origin.
        if (!origin || isOriginAllowed(origin)) return callback(null, true);
        return callback(null, false);
      },
      credentials: true,
      methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id'],
      exposedHeaders: ['X-Request-Id'],
      maxAge: 600,
    }),
  );

  // Limite volontairement basse : la plateforme n'accepte pas de gros JSON.
  // Les fichiers passent par des routes de téléversement dédiées.
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false, limit: '1mb' }));
  app.use(cookieParser(env.COOKIE_SECRET));

  app.use('/api', globalLimiter, apiRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
