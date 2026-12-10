// Comprobación de versiones nuevas del orquestador.
// - Solo consulta las etiquetas públicas del repositorio en GitHub (vX.Y.Z); no envía datos del proyecto.
// - Nunca actualiza nada por sí misma: avisa y da el comando para hacerlo.
// - Sin red, con error o con DEV_ORCH_OFFLINE=1 no hace nada.
import fs from 'node:fs';
import path from 'node:path';

export const DEFAULT_REPO = 'Marcelino2017/dev-agent-orchestrator';
const SEMVER = /^v?(\d+)\.(\d+)\.(\d+)$/;

/** -1, 0 o 1. Las versiones no válidas cuentan como 0.0.0. */
export function compareVersions(a, b) {
  const pa = (SEMVER.exec(String(a || '')) || [0, 0, 0, 0]).slice(1).map(Number);
  const pb = (SEMVER.exec(String(b || '')) || [0, 0, 0, 0]).slice(1).map(Number);
  for (let i = 0; i < 3; i++) if (pa[i] !== pb[i]) return pa[i] < pb[i] ? -1 : 1;
  return 0;
}

/** Mayor versión entre etiquetas ([{name}] de la API de GitHub o lista de nombres). */
export function latestFromTags(tags) {
  const names = (tags || []).map((t) => (typeof t === 'string' ? t : t && t.name)).filter((n) => SEMVER.test(n || ''));
  if (!names.length) return null;
  return names.reduce((best, n) => (compareVersions(n, best) > 0 ? n : best)).replace(/^v/, '');
}

export function updateSettings(cfg) {
  const u = (cfg && cfg.updates) || {};
  return {
    check: u.check !== false && !process.env.DEV_ORCH_OFFLINE,
    repo: u.repo || DEFAULT_REPO,
    intervalHours: Number(u.intervalHours) > 0 ? Number(u.intervalHours) : 24
  };
}

export const updateCommand = (repo, version) => `npx -y github:${repo}${version ? `#v${version}` : ''} update`;

/** Versión instalada en el proyecto (manifiesto del instalador). */
export function installedVersion(proj) {
  try {
    return JSON.parse(fs.readFileSync(path.join(proj, '.claude', 'orchestrator', '.install-manifest.json'), 'utf8')).version || null;
  } catch {
    return null;
  }
}

/** Consulta la última versión publicada. DEV_ORCH_TAGS_FILE permite simularla (pruebas). */
export async function fetchLatest(repo, { timeoutMs = 5000 } = {}) {
  if (process.env.DEV_ORCH_TAGS_FILE) return latestFromTags(JSON.parse(fs.readFileSync(process.env.DEV_ORCH_TAGS_FILE, 'utf8')));
  if (process.env.DEV_ORCH_OFFLINE) return null;
  const res = await fetch(`https://api.github.com/repos/${repo}/tags?per_page=100`, {
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'dev-agent-orchestrator' },
    signal: AbortSignal.timeout(timeoutMs)
  });
  if (!res.ok) throw new Error(`GitHub respondió ${res.status}`);
  return latestFromTags(await res.json());
}

/** ¿Toca volver a consultar? */
export function isStale(state, intervalHours, now = Date.now()) {
  return !state || !state.checkedAt || now - state.checkedAt > intervalHours * 3600 * 1000;
}

/** Texto del aviso, o null si no hay versión nueva. */
export function updateNotice(installed, latest, repo) {
  if (!installed || !latest || compareVersions(latest, installed) <= 0) return null;
  return `[orquestador] Hay una versión nueva del orquestador: ${latest} (instalada: ${installed}). Díselo al usuario en una línea al empezar y no actualices por tu cuenta; para actualizar, el usuario ejecuta en el proyecto: ${updateCommand(repo, latest)} (conserva su configuración y sus archivos editados). Novedades: https://github.com/${repo}/blob/main/CHANGELOG.md`;
}
