import { spawn, execSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Partage public temporaire de la plateforme.
 *
 * Usage : npm run share        (depuis la racine du dépôt)
 *
 * Le script :
 *   1. vérifie que le frontend (:5173) répond — sinon démarre `npm run dev`
 *      (API + frontend) en sous-processus ;
 *   2. ouvre un tunnel public vers http://localhost:5173
 *      (l'API suit automatiquement grâce au proxy Vite sur /api) ;
 *   3. affiche l'URL publique à partager.
 *
 * Outil utilisé, par priorité :
 *   - `cloudflared` (Cloudflare Quick Tunnel) — installé d'office sur cette
 *     machine ; sinon téléchargé dans `.local/tools/` sous Windows ;
 *   - `ngrok` s'il est installé ;
 *   - `localtunnel` via npx (aucune installation requise).
 * Forcer un outil : SHARE_TOOL=cloudflare|ngrok|localtunnel
 *
 * Ctrl+C arrête le tunnel (et les serveurs si le script les a démarrés).
 * Réservé au développement : ne pas utiliser en production.
 */

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WEB_URL = 'http://localhost:5173';
const isWindows = process.platform === 'win32';
const children = [];
let stopping = false;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function reachable(url, timeoutMs = 3000) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
    return res.status < 500;
  } catch {
    return false;
  }
}

async function waitForWeb(deadlineMs = 90_000) {
  const startedAt = Date.now();
  while (Date.now() - startedAt < deadlineMs) {
    if (await reachable(WEB_URL)) return true;
    await sleep(1500);
  }
  return false;
}

function binaryExists(name) {
  try {
    const out = execSync(isWindows ? `where ${name}` : `which ${name}`, { encoding: 'utf8' });
    return out.trim().length > 0;
  } catch {
    return false;
  }
}

/** Localise cloudflared : copie locale, installations connues, puis PATH. */
function resolveCloudflared() {
  const candidates = [
    path.join(root, '.local', 'tools', isWindows ? 'cloudflared.exe' : 'cloudflared'),
    'C:\\Program Files (x86)\\cloudflared\\cloudflared.exe',
    'C:\\Program Files\\cloudflared\\cloudflared.exe',
  ];
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  if (binaryExists('cloudflared')) return 'cloudflared';
  return null;
}

/** Sous Windows, télécharge cloudflared (officiel) dans .local/tools/ si absent. */
async function ensureCloudflared() {
  const existing = resolveCloudflared();
  if (existing) return existing;
  if (!isWindows) return null;

  const dir = path.join(root, '.local', 'tools');
  const target = path.join(dir, 'cloudflared.exe');
  console.log('cloudflared introuvable — téléchargement depuis GitHub (Cloudflare)…');
  mkdirSync(dir, { recursive: true });
  const res = await fetch('https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe');
  if (!res.ok) throw new Error(`Téléchargement cloudflared échoué (HTTP ${res.status})`);
  await writeFile(target, Buffer.from(await res.arrayBuffer()));
  console.log('cloudflared téléchargé dans .local/tools/cloudflared.exe');
  return target;
}

function pickTool(cloudflaredPath) {
  const forced = (process.env.SHARE_TOOL ?? '').toLowerCase();
  if (forced) return forced;
  if (cloudflaredPath) return 'cloudflare';
  if (binaryExists('ngrok')) return 'ngrok';
  return 'localtunnel';
}

function tunnelCommand(tool, cloudflaredPath) {
  if (tool === 'cloudflare') return `"${cloudflaredPath}" tunnel --url http://localhost:5173`;
  if (tool === 'ngrok') return 'ngrok http 5173';
  return 'npx -y localtunnel --port 5173';
}

function killChild(child) {
  if (!child || child.exitCode !== null || child.killed) return;
  try {
    if (isWindows) {
      spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
    } else {
      child.kill('SIGTERM');
    }
  } catch {
    // déjà terminé
  }
}

function cleanup(exitCode = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of children) killChild(child);
  setTimeout(() => process.exit(exitCode), 400);
}

process.on('SIGINT', () => cleanup(0));
process.on('SIGTERM', () => cleanup(0));

async function ngrokPublicUrl(deadlineMs = 30_000) {
  const startedAt = Date.now();
  while (Date.now() - startedAt < deadlineMs) {
    try {
      const res = await fetch('http://127.0.0.1:4040/api/tunnels', { signal: AbortSignal.timeout(3000) });
      const data = await res.json();
      const url = data?.tunnels?.find((tunnel) => tunnel.public_url)?.public_url;
      if (url) return url;
    } catch {
      // ngrok pas encore prêt
    }
    await sleep(2000);
  }
  return null;
}

async function main() {
  console.log('REEM — partage public temporaire');
  console.log('--------------------------------');

  if (!(await reachable(WEB_URL))) {
    console.log('Frontend injoignable sur :5173 — démarrage de `npm run dev` (API + web)…');
    const dev = spawn(isWindows ? 'npm.cmd' : 'npm', ['run', 'dev'], {
      cwd: root,
      shell: isWindows,
      stdio: 'ignore',
    });
    children.push(dev);
    if (!(await waitForWeb())) {
      console.error('Échec : le frontend ne répond pas après 90 s. Vérifiez `npm run dev`.');
      cleanup(1);
      return;
    }
    console.log('Plateforme démarrée.');
  } else {
    console.log('Frontend déjà actif sur :5173.');
  }

  const cloudflaredPath = await ensureCloudflared().catch(() => null);
  const tool = pickTool(cloudflaredPath);
  const command = tunnelCommand(tool, cloudflaredPath);
  const toolLabel = tool === 'cloudflare' ? 'Cloudflare Quick Tunnel' : tool === 'ngrok' ? 'ngrok' : 'localtunnel';
  console.log(`Ouverture du tunnel via ${toolLabel} : ${command}`);

  const tunnel = spawn(command, { cwd: root, shell: true, stdio: ['ignore', 'pipe', 'pipe'] });
  children.push(tunnel);

  let announced = false;
  const announce = (url) => {
    if (announced || !url) return;
    announced = true;
    console.log('\n==============================================');
    console.log('  URL publique de la plateforme REEM :');
    console.log(`  ${url}`);
    console.log('==============================================');
    if (tool === 'localtunnel') {
      console.log('Note localtunnel : la page peut demander un mot de passe —');
      console.log('c’est votre adresse IP publique (affichée sur la page du tunnel).');
    }
    console.log('Partagez cette URL aux personnes concernées. Ctrl+C pour arrêter.\n');
  };

  const urlPattern = tool === 'cloudflare'
    ? /https:\/\/[a-z0-9-]+\.trycloudflare\.com/
    : /https:\/\/[a-z0-9-]+\.loca\.lt/;

  const onData = (chunk) => {
    const text = chunk.toString();
    process.stderr.write(text);
    const match = text.match(urlPattern);
    if (match) announce(match[0]);
  };
  tunnel.stdout.on('data', onData);
  tunnel.stderr.on('data', onData);

  tunnel.on('exit', (code) => {
    if (!stopping) {
      console.error(`\nLe tunnel s’est fermé (code ${code}).`);
      cleanup(code === 0 ? 1 : code ?? 1);
    }
  });

  if (tool === 'ngrok') {
    const url = await ngrokPublicUrl();
    if (url) announce(url);
    else console.error('ngrok démarré mais URL introuvable via http://127.0.0.1:4040 — vérifiez la console ngrok.');
  }
}

main().catch((error) => {
  console.error('Erreur du partage :', error);
  cleanup(1);
});
