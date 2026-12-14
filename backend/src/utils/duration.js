/**
 * Conversion des durées de configuration (« 15m », « 7d »…) en millisecondes.
 * Utilisé pour aligner la durée de vie des cookies sur celle des jetons.
 */
const UNIT_SECONDS = { s: 1, m: 60, h: 3_600, d: 86_400 };

export function parseDurationToMs(value, fallbackMs) {
  if (typeof value === 'number' && Number.isFinite(value)) return value * 1_000;

  const match = /^(\d+)\s*([smhd])$/i.exec(String(value ?? '').trim());
  if (!match) return fallbackMs;

  const amount = Number.parseInt(match[1], 10);
  const seconds = UNIT_SECONDS[match[2].toLowerCase()];
  return amount * seconds * 1_000;
}
