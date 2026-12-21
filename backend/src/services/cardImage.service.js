import { promises as fs } from 'node:fs';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { env } from '../config/env.js';
import { CARD_STATUS_LABELS, derivedCardStatus, LEVEL_LABELS } from './membership.service.js';
import { resolveStoragePath } from '../utils/storage.js';

/**
 * Génération de la carte de membre en image JPG (1536 × 964, format CR80).
 *
 * La carte est composée en SVG (logo officiel intégré en image, photo du
 * membre recadrée, textes) puis rasterisée en JPEG par Sharp.
 *
 * Le logo officiel est lu depuis, par ordre :
 *   1. CARD_LOGO_PATH (si défini et lisible) ;
 *   2. frontend/src/logo.jpeg  (emplacement officiel du logo du REEM) ;
 *   3. backend/assets/logo-reem.png ;
 *   4. frontend/src/assets/logo-reem.png / .svg.
 * Ses proportions sont toujours respectées (preserveAspectRatio « meet »).
 */

const WIDTH = 1536;
const HEIGHT = 964;

const COLORS = {
  brand950: '#022c1d',
  // Bandeau vert institutionnel assorti à l'identité visuelle de la plateforme.
  bandGreen: '#022c1d',
  brand800: '#065f3d',
  gold: '#f2b441',
  goldLight: '#FDE68A',
  ink: '#0e1b17',
  inkSoft: '#466054',
  sandSoft: '#f5f1e6',
  sandLine: '#e9e2ce',
  red: '#b91c1c',
  white: '#ffffff',
};

let logoPromise = null;

function backendDir() {
  return path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
}

function logoCandidatePaths() {
  const root = path.resolve(backendDir(), '..');
  const candidates = [];
  if (env.CARD_LOGO_PATH) {
    candidates.push(
      path.isAbsolute(env.CARD_LOGO_PATH)
        ? env.CARD_LOGO_PATH
        : path.resolve(backendDir(), env.CARD_LOGO_PATH),
      path.resolve(root, env.CARD_LOGO_PATH),
    );
  }
  candidates.push(
    path.join(root, 'frontend', 'src', 'logo.jpeg'),
    path.join(backendDir(), 'assets', 'logo-reem.png'),
    path.join(root, 'frontend', 'src', 'assets', 'logo-reem.png'),
    path.join(root, 'frontend', 'src', 'assets', 'logo-reem.svg'),
  );
  return candidates;
}

async function loadLogo() {
  for (const candidate of logoCandidatePaths()) {
    if (!existsSync(candidate)) continue;
    try {
      const lower = candidate.toLowerCase();
      if (lower.endsWith('.svg')) {
        const buffer = await sharp(readFileSync(candidate), { density: 300 })
          .resize(1024, 1024, { fit: 'inside' }).png().toBuffer();
        return { buffer, mime: 'image/png' };
      }
      const mime = lower.endsWith('.png') ? 'image/png' : lower.endsWith('.webp') ? 'image/webp' : 'image/jpeg';
      return { buffer: readFileSync(candidate), mime };
    } catch {
      // Fichier illisible : candidat suivant.
    }
  }
  return null;
}

function getLogo() {
  logoPromise ??= loadLogo();
  return logoPromise;
}

function escapeXml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function truncate(value, max) {
  const text = String(value ?? '');
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

function formatDate(value) {
  if (!value) return '—';
  return new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' }).format(new Date(value));
}

const PHOTO_DATA_URI_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);

async function readPhotoDataUri(card) {
  const photoFile = card.member?.profilePhoto;
  if (!photoFile?.storageKey) return null;
  // N'intègre jamais un type MIME arbitraire dans le SVG intermédiaire.
  if (!PHOTO_DATA_URI_MIMES.has(photoFile.mimeType)) return null;
  try {
    const buffer = await fs.readFile(resolveStoragePath(photoFile.storageKey));
    return `data:${photoFile.mimeType};base64,${buffer.toString('base64')}`;
  } catch {
    return null;
  }
}

/**
 * @param {object} card  Carte Prisma (member + profilePhoto + membership inclus)
 * @returns {Promise<Buffer>} Image JPG de la carte
 */
export async function generateCardImage(card) {
  const snapshot = card.snapshot ?? {};
  const member = card.member;
  const status = derivedCardStatus(card, card.membership);
  const statusLabel = (CARD_STATUS_LABELS[status] ?? status).toUpperCase();

  const fullName = `${snapshot.firstName ?? member.firstName} ${snapshot.lastName ?? member.lastName}`.trim();
  const initials = `${(member.firstName ?? '').charAt(0)}${(member.lastName ?? '').charAt(0)}`.toUpperCase();
  const institution = snapshot.institution ?? member.institution ?? 'Non renseignée';
  const levelLabel = snapshot.levelLabel ?? LEVEL_LABELS[member.level] ?? member.level;
  const fieldParts = [snapshot.fieldOfStudy ?? member.fieldOfStudy, snapshot.specialty ?? member.specialty].filter(Boolean);
  const fieldOfStudy = fieldParts.length > 0 ? fieldParts.join(' — ') : 'Non renseignée';

  const [logo, photoDataUri] = await Promise.all([getLogo(), readPhotoDataUri(card)]);
  const logoHref = logo ? `data:${logo.mime};base64,${logo.buffer.toString('base64')}` : null;

  const pillFill = status === 'REVOKED' ? COLORS.red : status === 'VALID' ? COLORS.gold : COLORS.white;
  const pillTextFill = status === 'REVOKED' ? COLORS.white : COLORS.brand950;
  const pillWidth = 90 + statusLabel.length * 25;
  const pillX = WIDTH - 48 - pillWidth;

  const labelAttrs = `font-family="Arial, Helvetica, sans-serif" font-size="25" font-weight="bold" letter-spacing="3" fill="${COLORS.inkSoft}"`;
  const valueAttrs = (size, weight = 'normal') =>
    `font-family="Arial, Helvetica, sans-serif" font-size="${size}" font-weight="${weight}" fill="${COLORS.ink}"`;

  const photoBlock = photoDataUri
    ? `<image href="${photoDataUri}" x="56" y="296" width="370" height="480" preserveAspectRatio="xMidYMid slice"/>`
    : `<rect x="56" y="296" width="370" height="480" rx="36" fill="${COLORS.sandSoft}"/>
       <text x="241" y="560" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="130" font-weight="bold" fill="${COLORS.brand800}">${escapeXml(initials || '?')}</text>
       <text x="241" y="625" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="29" fill="${COLORS.inkSoft}">Photo à ajouter</text>`;

  const watermark = status !== 'VALID'
    ? `<g transform="rotate(-24 ${WIDTH / 2} ${HEIGHT / 2})" opacity="0.13">
         <text x="${WIDTH / 2}" y="${HEIGHT / 2 + 60}" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="170" font-weight="bold" letter-spacing="12" fill="${status === 'REVOKED' ? COLORS.red : COLORS.ink}">${escapeXml(statusLabel)}</text>
       </g>`
    : '';

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">
  <defs>
    <clipPath id="cardClip"><rect x="0" y="0" width="${WIDTH}" height="${HEIGHT}" rx="44"/></clipPath>
    <clipPath id="photoClip"><rect x="56" y="296" width="370" height="480" rx="36"/></clipPath>
  </defs>
  <g clip-path="url(#cardClip)">
    <rect x="0" y="0" width="${WIDTH}" height="${HEIGHT}" fill="${COLORS.white}"/>
    <rect x="0" y="0" width="${WIDTH}" height="238" fill="${COLORS.bandGreen}"/>
    <g opacity="0.35" fill="none" stroke="${COLORS.gold}" stroke-width="4">
      <circle cx="1436" cy="60" r="190"/>
      <circle cx="1436" cy="60" r="130"/>
    </g>
    <rect x="0" y="238" width="${WIDTH}" height="14" fill="${COLORS.gold}"/>

    <rect x="48" y="26" width="192" height="198" rx="28" fill="${COLORS.white}" stroke="${COLORS.gold}" stroke-width="5"/>
    ${logoHref
      ? `<image href="${logoHref}" x="58" y="36" width="172" height="178" preserveAspectRatio="xMidYMid meet"/>`
      : `<text x="144" y="140" text-anchor="middle" font-family="Georgia, serif" font-size="44" font-weight="bold" fill="${COLORS.brand800}">REEM</text>`}

    <text x="276" y="122" font-family="Georgia, 'Times New Roman', serif" font-size="64" font-weight="bold" letter-spacing="1" fill="${COLORS.white}">CARTE DE MEMBRE</text>
    <text x="278" y="176" font-family="Arial, Helvetica, sans-serif" font-size="31" fill="${COLORS.goldLight}">Rassemblement des Élèves et Étudiants de Missirah</text>

    <rect x="${pillX}" y="46" width="${pillWidth}" height="62" rx="31" fill="${pillFill}"/>
    <text x="${WIDTH - 48 - pillWidth / 2}" y="88" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="30" font-weight="bold" fill="${pillTextFill}">${escapeXml(statusLabel)}</text>
    <text x="${WIDTH - 48}" y="180" text-anchor="end" font-family="Arial, Helvetica, sans-serif" font-size="30" font-weight="bold" letter-spacing="4" fill="${COLORS.white}">MEMBRE DU REEM</text>

    <g clip-path="url(#photoClip)">${photoBlock}</g>
    <rect x="56" y="296" width="370" height="480" rx="36" fill="none" stroke="${COLORS.sandLine}" stroke-width="3"/>

    <text x="241" y="822" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="21" font-weight="bold" letter-spacing="3" fill="${COLORS.inkSoft}">N° DE CARTE</text>
    <text x="241" y="866" text-anchor="middle" font-family="Consolas, 'Courier New', monospace" font-size="31" font-weight="bold" fill="${COLORS.brand800}">${escapeXml(card.cardNumber)}</text>

    <text x="486" y="348" ${labelAttrs}>NOM ET PRÉNOM</text>
    <text x="486" y="406" font-family="Arial, Helvetica, sans-serif" font-size="54" font-weight="bold" fill="${COLORS.ink}">${escapeXml(truncate(fullName, 36))}</text>

    <text x="486" y="476" ${labelAttrs}>ÉTABLISSEMENT</text>
    <text x="486" y="520" ${valueAttrs(37)}>${escapeXml(truncate(institution, 54))}</text>

    <text x="486" y="586" ${labelAttrs}>NIVEAU D’ÉTUDES</text>
    <text x="486" y="630" ${valueAttrs(37)}>${escapeXml(truncate(levelLabel, 40))}</text>

    <text x="486" y="696" ${labelAttrs}>FILIÈRE / SPÉCIALITÉ</text>
    <text x="486" y="740" ${valueAttrs(37)}>${escapeXml(truncate(fieldOfStudy, 54))}</text>

    <text x="486" y="826" ${labelAttrs}>DATE DE DÉLIVRANCE</text>
    <text x="990" y="826" ${labelAttrs}>DATE D’EXPIRATION</text>
    <text x="486" y="874" ${valueAttrs(38, 'bold')}>${escapeXml(formatDate(snapshot.issuedAt ?? card.issuedAt))}</text>
    <text x="990" y="874" ${valueAttrs(38, 'bold')}>${escapeXml(formatDate(snapshot.expiresAt ?? card.expiresAt))}</text>

    ${watermark}
    <rect x="0" y="${HEIGHT - 14}" width="${WIDTH}" height="14" fill="${COLORS.gold}"/>
  </g>
  <rect x="1" y="1" width="${WIDTH - 2}" height="${HEIGHT - 2}" rx="44" fill="none" stroke="${COLORS.sandLine}" stroke-width="3"/>
</svg>`;

  return sharp(Buffer.from(svg, 'utf8')).jpeg({ quality: 92 }).toBuffer();
}

export function cardImageFilename(card) {
  return `carte-reem-${card.cardNumber}.jpg`;
}
