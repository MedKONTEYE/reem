import axios from 'axios';

/**
 * Client HTTP unique de l'application.
 * - `withCredentials` : nécessaire pour les cookies httpOnly (reem_at, reem_rt).
 * - Le proxy Vite redirige /api vers http://localhost:4000 en développement.
 * - Aucun jeton n'est stocké dans localStorage ni sessionStorage.
 */
export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? '/api',
  withCredentials: true,
  timeout: 15_000,
  headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
});

function normalizeError(error) {
  const payload = error.response?.data?.error;
  return {
    code: payload?.code ?? (error.code === 'ECONNABORTED' ? 'TIMEOUT' : 'NETWORK_ERROR'),
    message:
      payload?.message ??
      (error.code === 'ECONNABORTED'
        ? 'Le serveur met trop de temps à répondre.'
        : 'Impossible de joindre le serveur. Vérifiez votre connexion.'),
    details: payload?.details,
    status: error.response?.status ?? 0,
  };
}

/**
 * Renouvellement silencieux : quand le jeton d'accès a expiré (401), on appelle
 * une seule fois /auth/refresh — même si plusieurs requêtes échouent en même
 * temps — puis on rejoue la requête initiale. En cas d'échec, l'erreur
 * d'origine est transmise à l'appelant.
 */
let refreshPromise = null;

/** Prévient l'application que la session est close (raison : inactivité ou expiration). */
function notifySessionExpired(reason) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('reem:session-expired', { detail: { reason } }));
  }
}

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config;
    const payload = error.response?.data?.error;
    const url = typeof original?.url === 'string' ? original.url : '';
    // Ces appels ne doivent jamais déclencher de renouvellement en boucle.
    const isAuthEndpoint = ['/auth/login', '/auth/register', '/auth/refresh', '/auth/logout'].some(
      (path) => url.startsWith(path),
    );
    const isExpired =
      error.response?.status === 401 &&
      ['TOKEN_EXPIRED', 'INVALID_TOKEN', 'UNAUTHORIZED'].includes(payload?.code);

    // Le serveur a clos la session pour inactivité : inutile de tenter un
    // renouvellement, le refresh token est révoqué. On déconnecte le client.
    if (payload?.code === 'SESSION_IDLE_TIMEOUT') {
      notifySessionExpired('idle');
      return Promise.reject(normalizeError(error));
    }

    if (isExpired && original && !original._retried && !isAuthEndpoint) {
      original._retried = true;
      try {
        refreshPromise ??= api.post('/auth/refresh').finally(() => {
          refreshPromise = null;
        });
        await refreshPromise;
        return api(original);
      } catch (refreshError) {
        // La session ne peut plus être renouvelée : on prévient l'application
        // pour qu'elle repasse en mode anonyme, puis on renvoie l'erreur initiale.
        const refreshCode = refreshError.code ?? refreshError.response?.data?.error?.code;
        const reason = refreshCode === 'SESSION_IDLE_TIMEOUT' ? 'idle' : 'expired';
        notifySessionExpired(reason);
      }
    }

    return Promise.reject(normalizeError(error));
  },
);

/**
 * Télécharge un fichier généré par l'API (PDF de carte…) via un Blob,
 * en passant par le client authentifié (cookies httpOnly).
 */
export async function downloadApiFile(url, filename) {
  const response = await api.get(url, { responseType: 'blob' });
  const blobUrl = URL.createObjectURL(response.data);
  const anchor = document.createElement('a');
  anchor.href = blobUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(blobUrl);
}
