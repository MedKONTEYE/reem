import path from 'node:path';
import { env } from '../config/env.js';
import { AppError } from './AppError.js';

/**
 * Racine du stockage privé.
 * `UPLOAD_DIR` est résolu depuis le répertoire de travail du backend.
 * Les fichiers ne sont jamais servis directement par Express : chaque accès
 * passe par un contrôleur qui vérifie les droits.
 */
export function uploadRoot() {
  return path.resolve(process.cwd(), env.UPLOAD_DIR);
}

/**
 * Transforme une clé relative stockée en base en chemin absolu, en refusant
 * toute tentative de sortir de la racine de stockage (path traversal).
 */
export function resolveStoragePath(storageKey) {
  if (typeof storageKey !== 'string' || storageKey.length === 0 || storageKey.includes('\0')) {
    throw AppError.notFound('Fichier introuvable.', 'FILE_NOT_FOUND');
  }
  // Une clé de stockage est toujours relative à la racine privée.
  if (path.isAbsolute(storageKey)) {
    throw AppError.forbidden('Chemin de fichier invalide.', 'INVALID_FILE_PATH');
  }

  const root = uploadRoot();
  const absolute = path.resolve(root, storageKey);
  const relative = path.relative(root, absolute);

  if (
    relative === '' ||
    relative === '..' ||
    relative.startsWith(`..${path.sep}`) ||
    path.isAbsolute(relative)
  ) {
    throw AppError.forbidden('Chemin de fichier invalide.', 'INVALID_FILE_PATH');
  }

  return absolute;
}

/** En-têtes adaptés à une image privée servie après contrôle d'accès. */
export function sendImage(res, { buffer, mimeType, cacheControl = 'private, no-store' }) {
  res.set('Content-Type', mimeType);
  res.set('Content-Length', String(buffer.length));
  res.set('Cache-Control', cacheControl);
  res.set('X-Content-Type-Options', 'nosniff');
  return res.status(200).send(buffer);
}
