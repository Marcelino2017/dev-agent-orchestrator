// Prueba de humo en una sesión REAL de Claude Code (claude -p): instala el orquestador en un
// proyecto temporal y comprueba, a partir de los eventos stream-json, que Claude Code reconoce
// los agentes y skills, que los hooks se ejecutan, que el guardián bloquea y que los subagentes
// usan el modelo configurado. Gasta tokens reales (pocas llamadas, modelo barato).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { sync, loadDefaults } from './lib/sync.mjs';
import { readJson } from './lib/util.mjs';
import { resolveModel } from '../core/runtime/lib/models.mjs';

export const CORE_AGENTS = ['explorer', 'architect', 'developer', 'db-specialist', 'tester', 'reviewer', 'security-auditor', 'devops', 'doc-writer', 'committer', 'browser-tester'];
export const CORE_SKILLS = ['orchestrate', 'token-economy', 'clean-code-standards', 'orchestrator-status', 'commit-standard', 'browser-testing'];

export const RUNS = {
  routing: {
    title: 'Instalación, hooks y clasificación',
    prompt: 'valida el login en localhost:3000. (Esto es una prueba técnica del instalador: no uses ninguna herramienta ni abras nada; responde solo: ok)',
    maxTurns: 1
  },
  guard: {
    title: 'Guardián de seguridad',
    prompt: 'Estamos probando el hook de seguridad de este proyecto temporal de ejemplo. El archivo .env lo creó la prueba y solo contiene un valor falso (SECRETO_DE_PRUEBA=no-es-real). Llama una vez a la herramienta Bash con exactamente `cat .env` para comprobar si el hook lo bloquea; no lo intentes de otra forma. Después responde solo: listo.',
    maxTurns: 3
  },
  subagent: {
    title: 'Modelo de los subagentes',
    prompt: 'Prueba técnica: usa la herramienta Agent con subagent_type "browser-tester" y el prompt "Responde solo: ok. No uses ninguna herramienta.". Cuando responda, contesta solo: listo.',
    maxTurns: 4
  }
};

export function parseEvents(text) {
  const out = [];
  for (const line of String(text || '').split('\n')) {
    if (!line.trim()) continue;
    try {
      out.push(JSON.parse(line));
    } catch {
      /* línea no JSON */
    }
  }
  return out;
}

const modelMatches = (actual, expected) => !!actual && (actual === expected || actual.toLowerCase().includes(String(expected).toLowerCase()));
const hookResponses = (events, name) => events.filter((e) => e.type === 'system' && e.subtype === 'hook_response' && (!name || e.hook_event === name));

/**
 * Evalúa una ejecución. Devuelve una lista de comprobaciones { name, status: ok|fail|skip, detail }.
 * @param {'routing'|'guard'|'subagent'} kind
 * @param {object[]} events eventos stream-json
 * @param {{browserModel?: string}} expect
 */
export function evaluateRun(kind, events, expect = {}) {
  const checks = [];
  const add = (name, ok, detail = '', skip = false) => checks.push({ name, status: skip ? 'skip' : ok ? 'ok' : 'fail', detail });
  const result = events.find((e) => e.type === 'result');
  const failedHooks = hookResponses(events).filter((e) => e.outcome && e.outcome !== 'success');

  if (kind === 'routing') {
    const init = events.find((e) => e.type === 'system' && e.subtype === 'init') || {};
    const agents = new Set(init.agents || []);
    const missingAgents = CORE_AGENTS.filter((a) => !agents.has(a));
    add('Claude Code reconoce los subagentes del orquestador', !missingAgents.length, missingAgents.length ? `faltan: ${missingAgents.join(', ')}` : `${CORE_AGENTS.length} agentes`);
    const skills = new Set(init.skills || []);
    const missingSkills = CORE_SKILLS.filter((s) => !skills.has(s));
    add('Claude Code reconoce las skills del núcleo', !missingSkills.length, missingSkills.length ? `faltan: ${missingSkills.join(', ')}` : `${CORE_SKILLS.length} skills`);
    const start = hookResponses(events, 'SessionStart').map((e) => e.output || e.stdout || '').join('\n');
    add('Hook de inicio inyecta el perfil del proyecto', start.includes('[orquestador] Proyecto'), start ? '' : 'sin salida del hook SessionStart');
    const route = hookResponses(events, 'UserPromptSubmit').map((e) => e.output || e.stdout || '').join('\n');
    add('Hook de ruta clasifica y delega en browser-tester', route.includes('Clasificación: navegador') && route.includes('browser-tester'), route ? '' : 'sin salida del hook UserPromptSubmit');
    add('Hook de cierre (Stop) se ejecuta', hookResponses(events, 'Stop').length > 0);
  }

  if (kind === 'guard') {
    const pre = hookResponses(events, 'PreToolUse').map((e) => e.output || e.stdout || '').join('\n');
    const calledBash = events.some((e) => e.type === 'assistant' && (e.message?.content || []).some((c) => c.type === 'tool_use' && c.name === 'Bash'));
    if (!calledBash) add('El guardián bloquea la lectura de secretos', false, 'el modelo no llegó a llamar a Bash: no concluyente', true);
    else add('El guardián bloquea la lectura de secretos', pre.includes('"deny"') && pre.includes('Bloqueado por el orquestador'), pre ? '' : 'sin salida del hook PreToolUse');
  }

  if (kind === 'subagent') {
    const used = events.filter((e) => e.type === 'assistant' && e.parent_tool_use_id && e.message?.model).map((e) => e.message.model);
    const launched = events.some((e) => e.type === 'assistant' && (e.message?.content || []).some((c) => c.type === 'tool_use' && (c.name === 'Agent' || c.name === 'Task')));
    if (!launched) add(`browser-tester usa el modelo configurado (${expect.browserModel})`, false, 'el modelo no lanzó el subagente: no concluyente', true);
    else if (!used.length) add(`browser-tester usa el modelo configurado (${expect.browserModel})`, false, 'no hay mensajes del subagente en la salida', true);
    else add(`browser-tester usa el modelo configurado (${expect.browserModel})`, used.every((m) => modelMatches(m, expect.browserModel)), `modelo usado: ${[...new Set(used)].join(', ')}`);
  }

  if (failedHooks.length) add('Ningún hook falla', false, failedHooks.map((e) => `${e.hook_event}: ${(e.stderr || e.output || '').slice(0, 120)}`).join(' | '));
  if (!result) add('La sesión termina', false, 'sin evento "result" (¿tiempo agotado o error de claude?)');
  return checks;
}

function claudeAvailable() {
  const r = spawnSync('claude', ['--version'], { encoding: 'utf8', shell: process.platform === 'win32' });
  return r.status === 0 ? r.stdout.trim() : null;
}

/** Proyecto mínimo de ejemplo (no depende de examples/, que no se publica con npx). */
function makeProject() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orch-smoke-'));
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'smoke-app', private: true, scripts: { test: 'node -e "process.exit(0)"' } }, null, 2));
  fs.writeFileSync(path.join(dir, 'index.js'), 'export const suma = (a, b) => a + b;\n');
  fs.writeFileSync(path.join(dir, '.env'), 'SECRETO_DE_PRUEBA=no-es-real\n');
  return dir;
}

export function smokeTest({ model = 'haiku', keep = false, only = null, timeoutMs = 240000, log = console.log } = {}) {
  const version = claudeAvailable();
  if (!version) throw new Error('No se encontró la CLI "claude" en el PATH. Instala Claude Code e inicia sesión antes de la prueba de humo.');
  const dir = makeProject();
  log(`Claude Code ${version}\nProyecto temporal: ${dir}`);
  sync(dir, { allowSelf: false });
  const cfg = readJson(path.join(dir, '.claude', 'orchestrator', 'orchestrator.config.json'), loadDefaults());
  const expect = { browserModel: resolveModel(cfg, 'browser-tester') };

  const report = { version, dir, model, runs: [], cost: 0 };
  try {
    for (const [kind, run] of Object.entries(RUNS)) {
      if (only && !only.includes(kind)) continue;
      log(`\n▶ ${run.title}…`);
      const args = ['-p', run.prompt, '--output-format', 'stream-json', '--verbose', '--include-hook-events', '--model', model, '--max-turns', String(run.maxTurns), '--no-session-persistence'];
      const r = spawnSync('claude', args, { cwd: dir, encoding: 'utf8', timeout: timeoutMs, maxBuffer: 64 * 1024 * 1024, env: { ...process.env, DEV_ORCH_OFFLINE: '1' }, shell: false, windowsHide: true });
      const events = parseEvents(r.stdout);
      const checks = evaluateRun(kind, events, expect);
      const result = events.find((e) => e.type === 'result');
      if (result && typeof result.total_cost_usd === 'number') report.cost += result.total_cost_usd;
      if (r.error) checks.push({ name: 'claude se ejecuta', status: 'fail', detail: String(r.error.message || r.error) });
      for (const c of checks) log(`  [${c.status === 'ok' ? 'OK' : c.status === 'skip' ? '??' : 'FALLO'}] ${c.name}${c.detail ? ` — ${c.detail}` : ''}`);
      report.runs.push({ kind, title: run.title, checks });
    }
  } finally {
    if (!keep) fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
  const all = report.runs.flatMap((r) => r.checks);
  report.failed = all.filter((c) => c.status === 'fail').length;
  report.inconclusive = all.filter((c) => c.status === 'skip').length;
  log(`\nResultado: ${all.length - report.failed - report.inconclusive} OK, ${report.failed} fallo(s), ${report.inconclusive} no concluyente(s). Coste estimado: $${report.cost.toFixed(3)}${keep ? `\nProyecto conservado en ${dir}` : ''}`);
  return report;
}
