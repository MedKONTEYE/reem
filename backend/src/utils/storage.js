import { promises as fs } from 'node:fs';
import path from 'node:path';
import { env } from '../config/env.js';
import { AppError } from './AppError.js';

/**
 * Racine du stockage privé local.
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

function usesFirebaseStorage() {
  return env.STORAGE_DRIVER === 'firebase';
}

function validateStorageKey(storageKey) {
  if (typeof storageKey !== 'string' || storageKey.length === 0 || storageKey.includes('\0')) {
    throw AppError.notFound('Fichier introuvable.', 'FILE_NOT_FOUND');
  }
}

async function getBucket() {
  const { storageBucket } = await import('../config/firebase.js');
  return storageBucket();
}

/** Enregistre un fichier (disque local ou Firebase Storage). */
export async function writeStorageFile(storageKey, buffer, { contentType = 'application/octet-stream' } = {}) {
  validateStorageKey(storageKey);

  if (usesFirebaseStorage()) {
    const bucket = await getBucket();
    await bucket.file(storageKey).save(buffer, {
      resumable: false,
      validation: 'crc32c',
      contentType,
      metadata: { cacheControl: 'private, no-store' },
    });
    return;
  }

  const absolute = resolveStoragePath(storageKey);
  await fs.mkdir(path.dirname(absolute), { recursive: true });
  await fs.writeFile(absolute, buffer);
}

/** Lit un fichier et renvoie son contenu binaire. */
export async function readStorageFile(storageKey) {
  validateStorageKey(storageKey);

  if (usesFirebaseStorage()) {
    try {
      const bucket = await getBucket();
      const [buffer] = await bucket.file(storageKey).download();
      return buffer;
    } catch (error) {
      if (error?.code === 404) {
        throw AppError.notFound('Fichier introuvable.', 'FILE_NOT_FOUND');
      }
      throw error;
    }
  }

  try {
    return await fs.readFile(resolveStoragePath(storageKey));
  } catch (error) {
    if (error?.code === 'ENOENT') {
      throw AppError.notFound('Fichier introuvable.', 'FILE_NOT_FOUND');
    }
    throw error;
  }
}

/** Supprime un fichier (sans erreur s'il est déjà absent). */
export async function deleteStorageFile(storageKey) {
  validateStorageKey(storageKey);

  if (usesFirebaseStorage()) {
    const bucket = await getBucket();
    await bucket.file(storageKey).delete({ ignoreNotFound: true });
    return;
  }

  try {
    await fs.unlink(resolveStoragePath(storageKey));
  } catch (error) {
    if (error?.code !== 'ENOENT') throw error;
  }
}

/** En-têtes adaptés à une image privée servie après contrôle d'accès. */
export function sendImage(res, { buffer, mimeType, cacheControl = 'private, no-store' }) {
  res.set('Content-Type', mimeType);
  res.set('Content-Length', String(buffer.length));
  res.set('Cache-Control', cacheControl);
  res.set('X-Content-Type-Options', 'nosniff');
  return res.status(200).send(buffer);
}
