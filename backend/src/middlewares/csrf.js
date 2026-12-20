import { isOriginAllowed } from '../config/env.js';
import { AppError } from '../utils/AppError.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Défense anti-CSRF complémentaire de SameSite=Lax.
 *
 * Un navigateur envoie toujours l'en-tête `Origin` (et `Sec-Fetch-Site`) sur
 * une requête mutante. Les outils non-navigateur (curl, tests) n'en envoient
 * pas : ils ne sont pas concernés par le CSRF et restent autorisés.
 */
export function csrfGuard(req, res, next) {
  if (SAFE_METHODS.has(req.method)) return next();

  const origin = req.get('origin');
  if (origin && !isOriginAllowed(origin)) {
    return next(AppError.forbidden('Origine non autorisée pour cette opération.', 'CSRF_ORIGIN_FORBIDDEN'));
  }

  // Le front et l'API peuvent être hébergés sur des domaines distincts
  // (ex. Vercel + Render) : une requête cross-site reste acceptée si son
  // origine figure dans la liste autorisée (CORS_ORIGIN). Sans origine
  // vérifiable, une requête cross-site est refusée.
  const fetchSite = req.get('sec-fetch-site');
  if (fetchSite === 'cross-site' && !origin) {
    return next(AppError.forbidden('Requête cross-site refusée.', 'CSRF_CROSS_SITE'));
  }

  return next();
}
