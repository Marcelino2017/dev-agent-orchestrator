import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// las pruebas nunca consultan GitHub; las de versiones simulan las etiquetas con DEV_ORCH_TAGS_FILE
process.env.DEV_ORCH_OFFLINE = '1';

export const ROOT =path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const SAMPLE = path.join(ROOT, 'examples', 'sample-project');

export function tmpProject({ sample = true } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orch-test-'));
  if (sample) fs.cpSync(SAMPLE, dir, { recursive: true });
  return dir;
}

export function cleanup(dir) {
  // en Windows el antivirus o el indexador retienen a veces un archivo recién escrito (ENOTEMPTY/EBUSY): se reintenta
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
}

export function cli(args, opts = {}) {
  return spawnSync(process.execPath, [path.join(ROOT, 'bin', 'orchestrator.mjs'), ...args], { encoding: 'utf8', ...opts });
}

/** Ejecuta un hook instalado en el proyecto con una entrada JSON por stdin. */
export function runHook(project, hook, input, env = {}) {
  const file = path.join(project, '.claude', 'orchestrator', 'hooks', `${hook}.mjs`);
  const r = spawnSync(process.execPath, [file], { input: JSON.stringify(input), encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: project, ...env } });
  let json = null;
  try {
    json = r.stdout ? JSON.parse(r.stdout) : null;
  } catch {
    /* salida no JSON */
  }
  return { status: r.status, stdout: r.stdout, stderr: r.stderr, json };
}

export const read = (p) => fs.readFileSync(p, 'utf8');
export const readJ = (p) => JSON.parse(read(p));
