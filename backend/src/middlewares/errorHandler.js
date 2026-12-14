import { ZodError } from 'zod';
import { Prisma } from '@prisma/client';
import { AppError } from '../utils/AppError.js';
import { logger } from '../config/logger.js';
import { isProd } from '../config/env.js';

/** 404 pour toute route non déclarée. */
export function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    error: { code: 'ROUTE_NOT_FOUND', message: `Route inconnue : ${req.method} ${req.originalUrl}` },
    requestId: req.id,
  });
}

/**
 * Gestionnaire d'erreurs centralisé.
 * Aucun détail technique (requête SQL, pile d'appels, nom de table) n'est
 * renvoyé au client en production.
 */
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  let statusCode = 500;
  let code = 'INTERNAL';
  let message = 'Une erreur interne est survenue.';
  let details;

  if (err instanceof AppError) {
    statusCode = err.statusCode;
    code = err.code;
    message = err.message;
    details = err.details;
  } else if (err instanceof ZodError) {
    statusCode = 422;
    code = 'VALIDATION_ERROR';
    message = 'Les données envoyées sont invalides.';
    details = err.issues.map((issue) => ({
      field: issue.path.join('.'),
      message: issue.message,
      code: issue.code,
    }));
  } else if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      statusCode = 409;
      code = 'DUPLICATE_VALUE';
      message = 'Cette valeur existe déjà.';
      details = { fields: err.meta?.target };
    } else if (err.code === 'P2025') {
      statusCode = 404;
      code = 'NOT_FOUND';
      message = 'Ressource introuvable.';
    } else if (err.code === 'P2003') {
      statusCode = 409;
      code = 'FOREIGN_KEY_CONSTRAINT';
      message = 'Opération impossible : une ressource liée existe ou manque.';
    } else {
      statusCode = 400;
      code = 'DATABASE_ERROR';
      message = 'Requête invalide.';
    }
  } else if (err instanceof Prisma.PrismaClientValidationError) {
    statusCode = 400;
    code = 'DATABASE_VALIDATION';
    message = 'Requête invalide.';
  } else if (err.type === 'entity.parse.failed') {
    statusCode = 400;
    code = 'INVALID_JSON';
    message = 'Corps de requête JSON invalide.';
  } else if (err.type === 'entity.too.large') {
    statusCode = 413;
    code = 'PAYLOAD_TOO_LARGE';
    message = 'Contenu trop volumineux.';
  }

  const logPayload = {
    requestId: req.id,
    method: req.method,
    url: req.originalUrl,
    statusCode,
    code,
    err: { name: err.name, message: err.message, stack: err.stack },
  };

  if (statusCode >= 500) logger.error(logPayload, 'request.failed');
  else logger.warn(logPayload, 'request.rejected');

  res.status(statusCode).json({
    success: false,
    error: {
      code,
      message,
      ...(details ? { details } : {}),
      ...(!isProd && statusCode >= 500 ? { debug: err.message } : {}),
    },
    requestId: req.id,
  });
}
