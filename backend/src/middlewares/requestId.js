import { randomUUID } from 'node:crypto';

/**
 * Attribue un identifiant de requête à chaque appel.
 * Il est renvoyé dans l'en-tête `X-Request-Id` et journalisé, ce qui permet
 * de corréler un incident utilisateur avec les journaux du serveur sans
 * exposer de données personnelles.
 */
export function requestId(req, res, next) {
  const incoming = req.get('x-request-id');
  req.id = incoming && /^[\w-]{8,64}$/.test(incoming) ? incoming : randomUUID();
  res.setHeader('X-Request-Id', req.id);
  next();
}
