// Puerta de finalización: si en el turno se modificó código, hay que ejecutar las pruebas antes de cerrar.
// El guardián (PreToolUse, también activo dentro de subagentes) anota ediciones y ejecuciones de pruebas
// en state/activity.json; el hook Stop (gate.mjs) lo consulta. Todo local, 0 tokens.
import path from 'node:path';
import { stateDir, readJsonSafe, writeJsonSafe } from './common.mjs';

const NON_CODE = /\.(md|mdx|txt|rst|json|ya?ml|toml|lock|csv|svg|png|jpe?g|gif|ico|webp|pdf|log|env|example|gitignore|gitattributes|arb|properties)$/i;
const TEST_CMD = /(^|[\s;&|(/\\])(npm (run )?test|npm t|(pnpm|yarn|bun)( run)? test|npx (jest|vitest|mocha)|jest|vitest|mocha|pytest|python -m (pytest|unittest)|phpunit|pest|artisan test|composer (run )?test|(bundle exec )?rspec|rails test|bin\/rails test|manage\.py test|cargo (test|nextest)|go test|dotnet test|mvnw?(\.cmd)? (-\S+ )*(test|verify)|gradlew?(\.bat)? (-\S+ )*(\S*:)?(test\w*|check|connected\w*AndroidTest)|(flutter|dart) test|node --test)\b/;

export function isCodeFile(file) {
  if (!file || typeof file !== 'string') return false;
  const p = file.replace(/\\/g, '/');
  if (/(^|\/)\.claude\//.test(p) || /(^|\/)(node_modules|vendor|dist|build|\.git|\.gradle|\.dart_tool)\//.test(p)) return false;
  return !NON_CODE.test(p);
}

export function isTestCommand(command, projectTestCommand) {
  const c = String(command || '').trim();
  if (!c) return false;
  if (projectTestCommand && c.includes(projectTestCommand.trim())) return true;
  return TEST_CMD.test(c);
}

const activityFile = (proj) => path.join(stateDir(proj), 'activity.json');

/** Estado del turno actual; se reinicia cuando cambia el turnId. */
export function loadActivity(proj, turnId) {
  const a = readJsonSafe(activityFile(proj), null);
  if (a && a.turnId === turnId) return a;
  return { turnId, edited: [], lastEditAt: 0, lastTestAt: 0, blocks: 0 };
}

export function saveActivity(proj, activity) {
  writeJsonSafe(activityFile(proj), activity);
}

/** Anota una herramienta ejecutada en el turno (la llama el guardián). */
export function noteTool(proj, turnId, tool, input, projectTestCommand) {
  const act = loadActivity(proj, turnId);
  const now = (act.seq || 0) + 1; // contador, no reloj: el orden edición/pruebas es exacto aunque ocurran en el mismo milisegundo
  let changed = false;
  if (['Edit', 'Write', 'MultiEdit', 'NotebookEdit'].includes(tool)) {
    const file = input.file_path || input.notebook_path || input.path;
    if (isCodeFile(file)) {
      if (!act.edited.includes(file)) act.edited.push(file);
      act.lastEditAt = now;
      act.seq = now;
      changed = true;
    }
  } else if (tool === 'Bash' && isTestCommand(input.command, projectTestCommand)) {
    act.lastTestAt = now;
    act.seq = now;
    changed = true;
  }
  if (changed) saveActivity(proj, act);
}

/**
 * Decide si se puede cerrar el turno.
 * @returns {{block: boolean, reason?: string}}
 */
export function evaluateGate(cfg, activity, testCommand, { stopHookActive = false } = {}) {
  const gate = (cfg && cfg.completion) || {};
  if (gate.requireTests === false || !testCommand) return { block: false };
  if (!activity.edited.length || activity.lastTestAt >= activity.lastEditAt) return { block: false };
  const max = gate.maxBlocksPerTurn ?? 1;
  if (stopHookActive || activity.blocks >= max) return { block: false };
  const files = activity.edited.slice(0, 4).map((f) => path.basename(f)).join(', ');
  return {
    block: true,
    reason: `[orquestador] Se modificó código (${files}${activity.edited.length > 4 ? ', …' : ''}) y no se ejecutaron las pruebas después del último cambio. Ejecuta ${testCommand}, corrige lo que falle y entonces resume. Si no es posible ejecutarlas, dilo explícitamente en el resumen.`
  };
}
