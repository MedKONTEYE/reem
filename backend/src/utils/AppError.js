/**
 * Erreur applicative typée.
 * `code` est un identifiant stable et lisible par le frontend,
 * jamais un message technique de la base.
 */
export class AppError extends Error {
  constructor(statusCode, code, message, details = undefined) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.isOperational = true;
    Error.captureStackTrace?.(this, AppError);
  }

  static badRequest(message = 'Requête invalide.', code = 'BAD_REQUEST', details) {
    return new AppError(400, code, message, details);
  }

  static unauthorized(message = 'Authentification requise.', code = 'UNAUTHORIZED') {
    return new AppError(401, code, message);
  }

  static forbidden(message = 'Action non autorisée.', code = 'FORBIDDEN') {
    return new AppError(403, code, message);
  }

  static notFound(message = 'Ressource introuvable.', code = 'NOT_FOUND') {
    return new AppError(404, code, message);
  }

  static conflict(message = 'Conflit avec une ressource existante.', code = 'CONFLICT') {
    return new AppError(409, code, message);
  }

  static unprocessable(message = 'Données non exploitables.', code = 'UNPROCESSABLE', details) {
    return new AppError(422, code, message, details);
  }

  static tooManyRequests(message = 'Trop de requêtes.', code = 'RATE_LIMITED') {
    return new AppError(429, code, message);
  }

  static internal(message = 'Erreur interne.', code = 'INTERNAL') {
    return new AppError(500, code, message);
  }
}
