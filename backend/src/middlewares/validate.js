import { AppError } from '../utils/AppError.js';

/**
 * Valide et remplace req.body / req.params / req.query par la version
 * analysée par Zod (typage, coercition, suppression des champs inconnus).
 *
 *   router.post('/', validate({ body: createMemberSchema }), handler)
 */
export function validate({ body, params, query } = {}) {
  return (req, res, next) => {
    try {
      if (body) req.body = body.parse(req.body);
      if (params) req.params = params.parse(req.params);
      if (query) req.query = query.parse(req.query);
      next();
    } catch (error) {
      next(error);
    }
  };
}

/** Valide les paramètres d'URL contenant un identifiant cuid. */
export function requireParam(name = 'id') {
  return (req, res, next) => {
    const value = req.params[name];
    if (typeof value !== 'string' || value.length < 10 || value.length > 40) {
      return next(AppError.badRequest(`Paramètre « ${name} » invalide.`, 'INVALID_PARAM'));
    }
    next();
  };
}
