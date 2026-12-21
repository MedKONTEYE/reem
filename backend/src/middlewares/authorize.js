import { AppError } from '../utils/AppError.js';

/**
 * Contrôle d'accès basé sur les permissions.
 *
 *   router.post('/', authenticate, authorize('announcements:write'), handler)
 *
 * Le rôle SUPER_ADMIN court-circuite la vérification : il possède déjà toutes
 * les permissions en base, mais ce garde-fou évite de bloquer l'administration
 * si une permission venait à manquer après une migration.
 *
 * Toutes les permissions listées sont exigées (ET logique). Pour un OU,
 * appeler authorizeAny().
 */
export function authorize(...required) {
  if (required.length === 0) {
    throw new Error('authorize() exige au moins une permission.');
  }
  return (req, res, next) => {
    if (!req.auth) return next(AppError.unauthorized());
    if (req.auth.roles.includes('SUPER_ADMIN')) return next();
    const missing = required.filter((permission) => !req.auth.permissions.includes(permission));
    if (missing.length > 0) {
      return next(
        AppError.forbidden('Vous n’avez pas les droits nécessaires pour cette action.', 'MISSING_PERMISSION'),
      );
    }
    next();
  };
}

export function authorizeAny(...allowed) {
  if (allowed.length === 0) {
    throw new Error('authorizeAny() exige au moins une permission.');
  }
  return (req, res, next) => {
    if (!req.auth) return next(AppError.unauthorized());
    if (req.auth.roles.includes('SUPER_ADMIN')) return next();
    const granted = allowed.some((permission) => req.auth.permissions.includes(permission));
    if (!granted) {
      return next(AppError.forbidden('Vous n’avez pas les droits nécessaires pour cette action.', 'MISSING_PERMISSION'));
    }
    next();
  };
}

/**
 * Vérification ponctuelle d'une permission dans un contrôleur
 * (ex. lecture publique ou lecture réservée aux ayants droit).
 * SUPER_ADMIN court-circuite comme authorize().
 */
export function hasPermission(req, ...required) {
  if (!req.auth) return false;
  if (req.auth.roles?.includes('SUPER_ADMIN')) return true;
  return required.every((permission) => req.auth.permissions?.includes(permission));
}

/**
 * Réservé aux membres dont l'adhésion est active.
 * Distinct de `authenticate` : un utilisateur peut avoir un compte sans être
 * membre à jour, et ne doit alors pas accéder aux contenus réservés.
 */
export function requireActiveMember(req, res, next) {
  if (!req.auth) return next(AppError.unauthorized());
  if (req.auth.roles.includes('SUPER_ADMIN')) return next();
  if (req.auth.memberStatus !== 'ACTIVE') {
    return next(AppError.forbidden('Adhésion active requise.', 'MEMBERSHIP_INACTIVE'));
  }
  next();
}
