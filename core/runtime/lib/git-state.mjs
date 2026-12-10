// Estado de git del proyecto para los hooks: rama actual (leída de .git/HEAD, sin lanzar procesos),
// cambios sin guardar y archivos con posibles secretos versionados (con git, solo cuando hace falta).
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { isSecretPath } from './guard-rules.mjs';

/** Carpeta real de git (admite worktrees, donde .git es un archivo "gitdir: …"). */
function gitDir(proj) {
  const dotGit = path.join(proj, '.git');
  try {
    const st = fs.statSync(dotGit);
    if (st.isDirectory()) return dotGit;
    const m = /^gitdir:\s*(.+)$/m.exec(fs.readFileSync(dotGit, 'utf8'));
    return m ? path.resolve(proj, m[1].trim()) : null;
  } catch {
    return null;
  }
}

/** Rama actual, o null si no es un repositorio o el HEAD está separado. */
export function currentBranch(proj) {
  const dir = gitDir(proj);
  if (!dir) return null;
  try {
    const m = /^ref:\s*refs\/heads\/(.+)$/m.exec(fs.readFileSync(path.join(dir, 'HEAD'), 'utf8'));
    return m ? m[1].trim() : null;
  } catch {
    return null;
  }
}

function git(proj, args) {
  try {
    const r = spawnSync('git', args, { cwd: proj, encoding: 'utf8', timeout: 3000, windowsHide: true });
    return r.status === 0 ? r.stdout : null;
  } catch {
    return null;
  }
}

/** Número de archivos con cambios sin guardar en git (modificados o sin seguimiento), o null si no se pudo saber. */
export function dirtyCount(proj) {
  if (!gitDir(proj)) return null;
  const out = git(proj, ['status', '--porcelain']);
  return out === null ? null : out.split('\n').filter((l) => l.trim() && !/\s\.claude\/orchestrator\//.test(l)).length;
}

/** Archivos versionados en git que suelen contener secretos (.env reales, claves…). */
export function trackedSecrets(proj) {
  if (!gitDir(proj)) return [];
  const out = git(proj, ['ls-files']);
  return out ? out.split('\n').filter((f) => f && isSecretPath(f)) : [];
}

export function protectedBranches(cfg) {
  const g = (cfg && cfg.git) || {};
  return g.protectedBranches || ['main', 'master'];
}

export function isProtectedBranch(cfg, branch) {
  return !!branch && protectedBranches(cfg).includes(branch);
}
