import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { env } from '../config/env.js';

/**
 * PRIMITIVES CRYPTOGRAPHIQUES DU SCRUTIN
 * --------------------------------------
 * Un électeur reçoit un jeton opaque (256 bits d'entropie). Ce jeton n'est
 * jamais stocké en clair. Deux empreintes indépendantes en sont dérivées :
 *
 *   tokenHash     = HMAC-SHA256(VOTE_TOKEN_HMAC_KEY, "token:" + jeton)
 *   ballotDigest  = HMAC-SHA256(VOTE_BALLOT_HMAC_KEY, "ballot:" + jeton)
 *
 * Les clés étant distinctes (contrôlé au démarrage dans config/env.js) et les
 * préfixes servant de séparation de domaine, il est impossible de passer de
 * `voting_tokens.token_hash` à `ballots.token_digest` — donc impossible de
 * relier un bulletin à un jeton, et a fortiori à un membre.
 *
 * Le jeton est consommé en une seule transaction : émission, vérification de
 * l'éligibilité, dépôt du bulletin et marquage de la participation. Un jeton
 * déjà consommé ne peut plus produire de bulletin (contrainte d'unicité sur
 * ballots.token_digest + verrouillage de la ligne voting_tokens).
 */

/** Génère un jeton de vote : 32 octets aléatoires, encodage base64url (43 caractères). */
export function generateVoteToken() {
  return randomBytes(32).toString('base64url');
}

/** HMAC-SHA256 hexadécimal (64 caractères), adapté à une colonne VarChar(64). */
export function hmacSha256(key, value) {
  return createHmac('sha256', key).update(value, 'utf8').digest('hex');
}

/**
 * Dérive les deux empreintes d'un jeton.
 * Ne jamais journaliser les arguments ni le résultat en dehors du nécessaire.
 */
export function deriveVoteHashes(token, keys = defaultKeys()) {
  if (typeof token !== 'string' || token.length < 32) {
    throw new Error('Jeton de vote invalide.');
  }
  return {
    tokenHash: hmacSha256(keys.tokenKey, `token:${token}`),
    ballotDigest: hmacSha256(keys.ballotKey, `ballot:${token}`),
  };
}

/**
 * Code de vérification remis à l'électeur après dépôt.
 * Déterministe à partir du bulletin, il permet de vérifier la présence du
 * bulletin dans le décompte sans révéler le choix ni l'identité.
 * Format : XXXX-XXXX-XXXX-XXXX (16 caractères hexadécimaux).
 */
export function buildReceiptCode(ballotDigest) {
  const hex = ballotDigest.slice(0, 16).toUpperCase();
  return hex.match(/.{1,4}/g).join('-');
}

/** Comparaison à temps constant, pour éviter les attaques temporelles. */
export function safeEqual(a, b) {
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

function defaultKeys() {
  return {
    tokenKey: env.VOTE_TOKEN_HMAC_KEY,
    ballotKey: env.VOTE_BALLOT_HMAC_KEY,
  };
}
