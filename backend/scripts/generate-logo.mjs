import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

/**
 * (Ré)génère le PNG du logo utilisé en secours par le backend, à partir du
 * logo officiel.
 *
 * Source prioritaire :
 *   1. CARD_LOGO_PATH (si défini) ;
 *   2. frontend/src/logo.jpeg        (logo officiel du REEM) ;
 *   3. frontend/src/assets/logo-reem.svg (ancien visuel de secours).
 *
 * Sortie : backend/assets/logo-reem.png
 * (les interfaces lisent directement frontend/src/logo.jpeg).
 */
const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '..', '..');

const sourceCandidates = [
  process.env.CARD_LOGO_PATH,
  path.join(repoRoot, 'frontend', 'src', 'logo.jpeg'),
  path.join(repoRoot, 'frontend', 'src', 'assets', 'logo-reem.svg'),
].filter(Boolean);

const source = sourceCandidates.find((candidate) => existsSync(candidate));

if (!source) {
  console.error('Aucune source de logo trouvée. Attendu : frontend/src/logo.jpeg');
  process.exit(1);
}

async function main() {
  const buffer = readFileSync(source);
  const isSvg = source.toLowerCase().endsWith('.svg');

  const png = await (isSvg ? sharp(buffer, { density: 300 }) : sharp(buffer))
    .resize(640, 640, { fit: 'inside', withoutEnlargement: false })
    .png()
    .toBuffer();

  const target = path.join(repoRoot, 'backend', 'assets', 'logo-reem.png');
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, png);
  console.log(`Logo généré depuis ${path.relative(repoRoot, source)} -> backend/assets/logo-reem.png (${png.length} octets)`);
}

main().catch((error) => {
  console.error('Échec de génération du logo :', error.message);
  process.exit(1);
});
