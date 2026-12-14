#!/usr/bin/env node
/**
 * Génère backend/.env avec des secrets aléatoires robustes.
 *
 *   npm run setup:env -w backend
 *
 * - ne fait rien si .env existe déjà (sauf --force) ;
 * - reprend backend/.env.example et remplace uniquement les secrets ;
 * - les clés de scrutin sont générées distinctes, comme l'exige config/env.js.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const envPath = resolve(root, '.env');
const examplePath = resolve(root, '.env.example');
const force = process.argv.includes('--force');

if (existsSync(envPath) && !force) {
  console.log('backend/.env existe déjà — aucune modification. Utiliser --force pour régénérer.');
  process.exit(0);
}

const secret = () => randomBytes(48).toString('base64url');

const replacements = {
  JWT_ACCESS_SECRET: secret(),
  JWT_REFRESH_SECRET: secret(),
  COOKIE_SECRET: secret(),
  VOTE_TOKEN_HMAC_KEY: secret(),
  VOTE_BALLOT_HMAC_KEY: secret(),
  SEED_SUPERADMIN_PASSWORD: `Reem-${randomBytes(6).toString('hex')}!2026`,
};

const source = readFileSync(examplePath, 'utf8');

const output = source
  .split(/\r?\n/)
  .map((line) => {
    const match = /^([A-Z0-9_]+)=/.exec(line);
    if (!match) return line;
    const key = match[1];
    if (!(key in replacements)) return line;
    return `${key}="${replacements[key]}"`;
  })
  .join('\n');

writeFileSync(envPath, output, { encoding: 'utf8', mode: 0o600 });

console.log('backend/.env généré avec des secrets aléatoires.');
console.log(`Compte initial : ${/^SEED_SUPERADMIN_EMAIL="?([^"\n]+)"?/m.exec(output)?.[1]}`);
console.log(`Mot de passe initial : ${replacements.SEED_SUPERADMIN_PASSWORD}`);
console.log('Conservez ces valeurs hors du dépôt Git. Changez le mot de passe au premier login.');
