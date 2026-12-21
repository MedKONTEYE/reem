import { getApps, initializeApp } from 'firebase-admin/app';
import { getStorage } from 'firebase-admin/storage';
import { env } from './env.js';

/**
 * Accès au bucket Firebase Storage via le SDK Admin.
 *
 * En Cloud Functions, les identifiants par défaut du compte de service sont
 * fournis automatiquement par le runtime (aucune clé JSON à embarquer).
 * En local, il faut GOOGLE_APPLICATION_CREDENTIALS ou `firebase emulators:start`.
 */
let bucketInstance = null;

export function storageBucket() {
  if (bucketInstance) return bucketInstance;

  const app =
    getApps()[0] ??
    initializeApp({
      storageBucket: env.STORAGE_BUCKET,
    });

  bucketInstance = getStorage(app).bucket(env.STORAGE_BUCKET);
  return bucketInstance;
}
