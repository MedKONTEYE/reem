import { setGlobalOptions } from 'firebase-functions/v2';
import { onRequest } from 'firebase-functions/v2/https';
import { createApp } from './app.js';

/**
 * Point d'entrée Firebase Functions (2e génération).
 *
 * L'application Express complète est exposée derrière une seule fonction HTTP
 * nommée `api`. Le préfixe `/api` est normalisé avant de laisser Express
 * router la requête, que l'appel vienne de l'URL Cloud Functions (où le nom de
 * la fonction peut être retiré) ou d'une réécriture Firebase Hosting.
 */
setGlobalOptions({ region: 'europe-west1', maxInstances: 20 });

const app = createApp();

export const api = onRequest(
  {
    memory: '512MiB',
    timeoutSeconds: 60,
    // Le CORS et Helmet sont déjà gérés par l'application Express.
    cors: false,
  },
  (req, res) => {
    const url = req.url ?? '/';
    const normalized = url === '/' || url.startsWith('/?') ? `/api${url.slice(1)}` : url;
    if (!normalized.startsWith('/api/') && normalized !== '/api') {
      req.url = `/api${normalized.startsWith('/') ? normalized : `/${normalized}`}`;
    }
    req.originalUrl = req.url;
    return app(req, res);
  },
);
