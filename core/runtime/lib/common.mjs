// Utilidades compartidas por los hooks. Sin dependencias externas.
// Regla de oro: un hook nunca debe romper la sesión; cualquier error se traga.
import fs from 'node:fs';
import path from 'node:path';

export function readStdinJson() {
  try {
    const raw = fs.readFileSync(0, 'utf8');
    return raw.trim() ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function projectDir(input = {}) {
  return process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
}

export function orchDir(proj) {
  return path.join(proj, '.claude', 'orchestrator');
}

export function stateDir(proj) {
  const dir = path.join(orchDir(proj), 'state');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function loadConfig(proj) {
  try {
    return JSON.parse(fs.readFileSync(path.join(orchDir(proj), 'orchestrator.config.json'), 'utf8'));
  } catch {
    return null;
  }
}

export function isEnabled(cfg) {
  return !!cfg && cfg.enabled !== false;
}

export function readJsonSafe(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

export function writeJsonSafe(file, data) {
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data));
    fs.renameSync(tmp, file);
  } catch {
    /* best effort */
  }
}

export function emit(obj) {
  process.stdout.write(JSON.stringify(obj));
}

export function addContext(eventName, text) {
  if (!text) return;
  emit({ hookSpecificOutput: { hookEventName: eventName, additionalContext: text } });
}

export function decide(permissionDecision, reason) {
  emit({
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision,
      permissionDecisionReason: reason
    }
  });
}

/** Ejecuta un hook garantizando exit code 0 aunque falle. */
export function run(fn) {
  try {
    fn();
  } catch (err) {
    if (process.env.ORCH_DEBUG) console.error(err);
  }
  process.exitCode = 0;
}

export function deepMerge(base, extra) {
  if (Array.isArray(base) || Array.isArray(extra)) return extra === undefined ? base : extra;
  if (base && typeof base === 'object' && extra && typeof extra === 'object') {
    const out = { ...base };
    for (const k of Object.keys(extra)) out[k] = deepMerge(base[k], extra[k]);
    return out;
  }
  return extra === undefined ? base : extra;
}
