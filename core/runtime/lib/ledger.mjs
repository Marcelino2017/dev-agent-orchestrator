// Registro de consumo de tokens por modelo, agente y tarea.
// Fuente: transcripciones JSONL que Claude Code escribe (principal y de subagentes).
// El formato de transcripción NO es un contrato público: el análisis es tolerante y
// degrada en silencio. Para cifras de facturación usa /usage de Claude Code.
import fs from 'node:fs';
import path from 'node:path';
import { stateDir, readJsonSafe, writeJsonSafe } from './common.mjs';

const MAX_SEEN = 4000;
const ROTATE_BYTES = 2 * 1024 * 1024;

export function usageFile(proj) {
  return path.join(stateDir(proj), 'usage.jsonl');
}

function rotateIfNeeded(file) {
  try {
    if (fs.statSync(file).size < ROTATE_BYTES) return;
    const dir = path.dirname(file);
    fs.renameSync(file, path.join(dir, `usage-${Date.now()}.jsonl`));
    const old = fs.readdirSync(dir).filter((f) => /^usage-\d+\.jsonl$/.test(f)).sort();
    for (const f of old.slice(0, Math.max(0, old.length - 3))) fs.rmSync(path.join(dir, f), { force: true });
  } catch {
    /* sin archivo todavía */
  }
}

/** Convierte un fragmento de transcripción en registros de uso (deduplicados por id de mensaje). */
export function parseChunk(text) {
  const latest = new Map();
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    let obj;
    try {
      obj = JSON.parse(line);
    } catch {
      continue;
    }
    const m = obj && obj.message;
    if (!m || m.role !== 'assistant' || !m.usage) continue;
    if (typeof m.model === 'string' && m.model.startsWith('<')) continue; // mensajes sintéticos
    const id = m.id || obj.uuid || `${obj.timestamp}-${latest.size}`;
    const u = m.usage;
    const rec = {
      id,
      model: m.model || 'desconocido',
      in: u.input_tokens || 0,
      out: u.output_tokens || 0,
      cr: u.cache_read_input_tokens || 0,
      cw: u.cache_creation_input_tokens || 0
    };
    const prev = latest.get(id);
    if (!prev || rec.out >= prev.out) latest.set(id, rec);
  }
  return [...latest.values()];
}

function readFrom(file, offset) {
  const st = fs.statSync(file);
  if (st.size <= offset) return { text: '', next: offset };
  const fd = fs.openSync(file, 'r');
  try {
    const buf = Buffer.alloc(st.size - offset);
    fs.readSync(fd, buf, 0, buf.length, offset);
    const raw = buf.toString('utf8');
    const lastNl = raw.lastIndexOf('\n');
    if (lastNl < 0) return { text: '', next: offset };
    const complete = raw.slice(0, lastNl + 1);
    return { text: complete, next: offset + Buffer.byteLength(complete, 'utf8') };
  } finally {
    fs.closeSync(fd);
  }
}

/**
 * Procesa de forma incremental una transcripción y agrega registros a usage.jsonl.
 * @returns {number} cantidad de registros nuevos
 */
export function collect(proj, { transcript, session, task, agent }) {
  if (!transcript || !fs.existsSync(transcript)) return 0;
  const stFile = path.join(stateDir(proj), 'ledger.json');
  const st = readJsonSafe(stFile, { offsets: {}, seen: [] });
  const seen = new Set(st.seen);
  const { text, next } = readFrom(transcript, st.offsets[transcript] || 0);
  st.offsets[transcript] = next;
  const fresh = parseChunk(text).filter((r) => !seen.has(r.id));
  if (fresh.length) {
    const file = usageFile(proj);
    rotateIfNeeded(file);
    const ts = new Date().toISOString();
    const lines = fresh.map((r) => JSON.stringify({ ts, session, task, agent, model: r.model, in: r.in, out: r.out, cr: r.cr, cw: r.cw }));
    fs.appendFileSync(file, lines.join('\n') + '\n');
    for (const r of fresh) seen.add(r.id);
  }
  st.seen = [...seen].slice(-MAX_SEEN);
  writeJsonSafe(stFile, st);
  return fresh.length;
}

/** Transcripciones de subagentes de una sesión (ruta documentada por Claude Code). */
export function subagentTranscripts(mainTranscript, session) {
  if (!mainTranscript || !session) return [];
  const dir = path.join(path.dirname(mainTranscript), session, 'subagents');
  try {
    return fs.readdirSync(dir).filter((f) => /^agent-.*\.jsonl$/.test(f)).map((f) => ({ file: path.join(dir, f), agentId: f.replace(/^agent-|\.jsonl$/g, '') }));
  } catch {
    return [];
  }
}

export function readUsage(proj) {
  const dir = stateDir(proj);
  const files = fs.readdirSync(dir).filter((f) => /^usage(-\d+)?\.jsonl$/.test(f)).sort();
  const rows = [];
  for (const f of files) {
    for (const line of fs.readFileSync(path.join(dir, f), 'utf8').split('\n')) {
      if (!line.trim()) continue;
      try {
        rows.push(JSON.parse(line));
      } catch {
        /* línea corrupta */
      }
    }
  }
  return rows;
}

export function sessionTotal(proj, session) {
  let total = 0;
  try {
    for (const r of readUsage(proj)) if (r.session === session) total += billable(r);
  } catch {
    /* sin datos */
  }
  return total;
}

/** Tokens "facturables" aproximados: entrada + salida + escritura de caché (la lectura de caché es barata). */
export function billable(r) {
  return (r.in || 0) + (r.out || 0) + (r.cw || 0);
}
