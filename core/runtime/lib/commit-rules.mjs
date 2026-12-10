// Estándar de mensajes de commit: tipo(alcance): resumen + cuerpo con secciones según el tipo.
// Validación 100 % local y determinista (0 tokens). La usa bin/commit-check.mjs.
import { findAiMark } from './ai-marks.mjs';

export const TYPES = ['feat', 'fix', 'refactor', 'perf', 'docs', 'test', 'chore', 'build', 'ci', 'style', 'revert'];

/** Secciones del cuerpo. `alias` se compara sin acentos, en minúsculas y como prefijo. */
export const SECTIONS = {
  hizo: { label: 'Qué se hizo', alias: ['que se hizo', 'que se hace', 'resumen'] },
  por_que: { label: 'Por qué y qué problema resuelve', alias: ['por que', 'causa raiz', 'causa', 'motivo', 'finalidad'] },
  como: { label: 'Cómo funciona', alias: ['como funciona', 'como se hizo', 'como'] },
  afecta: { label: 'Qué afecta', alias: ['que afecta', 'impacto', 'alcance', 'a quien afecta'] },
  archivos: { label: 'Archivos modificados', alias: ['archivos modificados', 'archivos'] },
  validaciones: { label: 'Validaciones y pruebas', alias: ['validaciones y pruebas', 'validaciones', 'pruebas'] },
  seguridad: { label: 'Seguridad', alias: ['seguridad'] }
};

/** Secciones obligatorias por tipo. `como` se recomienda en feat (aviso, no error). */
export const REQUIRED = {
  feat: ['hizo', 'por_que', 'archivos', 'validaciones', 'seguridad'],
  fix: ['hizo', 'por_que', 'afecta', 'archivos', 'validaciones'],
  refactor: ['hizo', 'por_que', 'archivos', 'validaciones'],
  perf: ['hizo', 'por_que', 'archivos', 'validaciones'],
  _default: ['hizo', 'por_que', 'archivos']
};
const RECOMMENDED = { feat: ['como'] };

const strip = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const HEADER = /^(\w+)(?:\(([^)\s]+)\))?(!)?: (\S.*)$/;

/** Devuelve la clave de sección si la línea es un encabezado, junto con el texto que sigue en la misma línea. */
function matchHeading(line) {
  if (!line || /^\s/.test(line) || /^[-*]\s/.test(line)) return null;
  const m = /^([^:]{2,60}?)\s*(?::\s*(.*))?$/.exec(line.trim());
  if (!m) return null;
  const text = strip(m[1]).trim();
  for (const [key, def] of Object.entries(SECTIONS)) {
    if (def.alias.some((a) => text === a || (text.startsWith(a + ' ') && a.length > 4 && !m[2] && text.length <= a.length + 40))) {
      return { key, rest: (m[2] || '').trim() };
    }
  }
  return null;
}

/** Separa cabecera y secciones. */
export function parseMessage(text) {
  const lines = String(text || '').replace(/\r\n/g, '\n').split('\n');
  const header = (lines[0] || '').trimEnd();
  const sections = {};
  let current = null;
  const preamble = [];
  for (const line of lines.slice(1)) {
    const h = matchHeading(line);
    if (h) {
      current = h.key;
      sections[current] = sections[current] || [];
      if (h.rest) sections[current].push(h.rest);
    } else if (current) sections[current].push(line);
    else preamble.push(line);
  }
  for (const k of Object.keys(sections)) sections[k] = sections[k].join('\n').trim();
  return { header, sections, preamble: preamble.join('\n').trim() };
}

/** Entradas de "Archivos modificados": { path, note } por viñeta; el primer token es la ruta. */
export function listedEntries(sectionText) {
  const out = [];
  for (const line of String(sectionText || '').split('\n')) {
    const m = /^\s*[-*]\s+`?([^\s`]+?)`?(?::|\s|$)(.*)$/.exec(line);
    if (m && /[./\\]/.test(m[1])) out.push({ path: m[1].replace(/\\/g, '/').replace(/[,;]$/, ''), note: m[2].replace(/^[\s:—–-]+/, '').trim() });
  }
  return out;
}
export const listedFiles = (sectionText) => listedEntries(sectionText).map((e) => e.path);

/**
 * @param {string} message
 * @param {{staged?: string[]|null, mode?: 'planned'|'staged', config?: {types?: string[], maxHeader?: number, maxFilesWarn?: number, requireStagedMatch?: boolean}}} [opts]
 * @returns {{ok: boolean, errors: string[], warnings: string[], type: string|null}}
 */
export function checkMessage(message, opts = {}) {
  const cfg = opts.config || {};
  const types = cfg.types || TYPES;
  const maxHeader = cfg.maxHeader ?? 72;
  const errors = [];
  const warnings = [];
  const { header, sections, preamble } = parseMessage(message);

  const m = HEADER.exec(header);
  let type = null;
  if (!m) errors.push('La primera línea debe ser "tipo(alcance): resumen" (p. ej. "fix(pagos): evitar el doble cobro al reintentar").');
  else {
    type = m[1];
    if (!types.includes(type)) errors.push(`Tipo "${type}" no válido. Usa: ${types.join(', ')}.`);
    if (header.length > maxHeader) errors.push(`La primera línea mide ${header.length} caracteres; máximo ${maxHeader}.`);
    if (/[.。]$/.test(header)) errors.push('La primera línea no debe terminar en punto.');
    if (!m[2]) warnings.push('Sin alcance: considera "tipo(alcance): …" (módulo o área afectada).');
  }
  const mark = findAiMark(message, 'message');
  if (mark) errors.push(`El mensaje no debe llevar firmas ni marcas de IA (${mark.reason}: "${mark.match}"). Quita trailers Co-Authored-By, "Generated with …", enlaces de atribución y emojis de robot.`);

  const required = REQUIRED[type] || REQUIRED._default;
  if (type && types.includes(type)) {
    for (const key of required) {
      if (!sections[key]) errors.push(`Falta la sección "${SECTIONS[key].label}".`);
      else if (sections[key].length < 8) errors.push(`La sección "${SECTIONS[key].label}" está vacía o es demasiado corta.`);
    }
    for (const key of RECOMMENDED[type] || []) if (!sections[key]) warnings.push(`Se recomienda la sección "${SECTIONS[key].label}".`);
  }
  if (preamble) warnings.push('Hay texto antes de la primera sección; ponlo dentro de "Qué se hizo".');

  const listed = listedFiles(sections.archivos);
  if (sections.archivos && !listed.length) errors.push('"Archivos modificados" debe listar cada archivo en una viñeta: "- ruta/archivo.ext: qué cambió y por qué".');
  for (const e of listedEntries(sections.archivos)) if (e.note.length < 6) warnings.push(`"${e.path}" no explica qué cambió ni por qué.`);

  const staged = opts.staged;
  if (Array.isArray(staged) && cfg.requireStagedMatch !== false) {
    if (!staged.length) errors.push(opts.mode === 'staged' ? 'No hay archivos en el área de preparación (git add); no hay nada que confirmar.' : 'No se indicaron archivos para el commit.');
    else {
      const norm = (p) => p.replace(/\\/g, '/').replace(/^\.\//, '');
      const stagedSet = new Set(staged.map(norm));
      const listedSet = new Set(listed.map(norm));
      const missing = [...stagedSet].filter((f) => !listedSet.has(f));
      const extra = [...listedSet].filter((f) => !stagedSet.has(f));
      const what = opts.mode === 'staged' ? 'preparados' : 'del commit';
      if (missing.length) errors.push(`Archivos ${what} que no se describen en "Archivos modificados": ${missing.slice(0, 8).join(', ')}${missing.length > 8 ? ', …' : ''}.`);
      if (extra.length) warnings.push(`Se describen archivos que no están ${opts.mode === 'staged' ? 'preparados' : 'en el commit'}: ${extra.slice(0, 8).join(', ')}.`);
      const maxFiles = cfg.maxFilesWarn ?? 15;
      if (staged.length > maxFiles) warnings.push(`Son ${staged.length} archivos en un solo commit: ¿mezcla varias tareas? Considera dividirlo por tarea.`);
    }
  }
  return { ok: errors.length === 0, errors, warnings, type };
}
