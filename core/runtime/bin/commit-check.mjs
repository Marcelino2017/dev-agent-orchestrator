#!/usr/bin/env node
// Valida un mensaje de commit contra el estándar del proyecto (sin red ni modelos).
// Uso: node .claude/orchestrator/bin/commit-check.mjs <archivo-mensaje> [--files a b c | --staged] [--json]
//  --files   archivos PLANEADOS para el commit (todavía sin git add): deben coincidir con "Archivos modificados".
//  --staged  lo mismo, pero contra lo ya preparado con git add (verificación final, tras la aprobación).
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { checkMessage } from '../lib/commit-rules.mjs';

const args = process.argv.slice(2);
let file = null;
let planned = null;
let useStaged = false;
let json = false;
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '--json') json = true;
  else if (a === '--staged') useStaged = true;
  else if (a === '--files') {
    planned = [];
    while (i + 1 < args.length && !args[i + 1].startsWith('--')) planned.push(args[++i]);
  } else if (!a.startsWith('--') && !file) file = a;
}
const proj = process.env.CLAUDE_PROJECT_DIR || process.cwd();

function fail(msg) {
  console.error(msg);
  process.exit(2);
}
if (!file) fail('uso: commit-check.mjs <archivo-mensaje> [--files a b c | --staged] [--json]');
if (planned && !planned.length) fail('--files necesita al menos un archivo');

let message;
try {
  message = fs.readFileSync(path.resolve(file), 'utf8');
} catch (e) {
  fail(`No se pudo leer ${file}: ${e.message}`);
}

let config = {};
try {
  config = JSON.parse(fs.readFileSync(path.join(proj, '.claude', 'orchestrator', 'orchestrator.config.json'), 'utf8')).commit || {};
} catch {
  /* configuración por defecto */
}

let files = planned;
if (useStaged) {
  const r = spawnSync('git', ['-c', 'core.quotepath=off', 'diff', '--cached', '--name-only', '-z'], { cwd: proj, encoding: 'utf8' });
  if (r.status !== 0) fail(`No se pudo leer el área de preparación: ${(r.stderr || '').trim() || 'git no disponible'}`);
  files = r.stdout.split('\0').filter(Boolean);
}

const result = checkMessage(message, { staged: files, config, mode: useStaged ? 'staged' : 'planned' });
if (json) console.log(JSON.stringify(result, null, 2));
else {
  result.errors.forEach((e) => console.log(`[ERROR] ${e}`));
  result.warnings.forEach((w) => console.log(`[AVISO] ${w}`));
  console.log(result.ok ? 'Mensaje conforme al estándar.' : `El mensaje no cumple el estándar (${result.errors.length} error(es)). Corrígelo y vuelve a validar.`);
}
process.exitCode = result.ok ? 0 : 1;
