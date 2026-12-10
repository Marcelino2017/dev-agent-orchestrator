// Detección de marcas de agua de IA: firmas, trailers y frases de atribución que dejan
// Claude, ChatGPT, Copilot, etc. en commits, PR y código. 100 % local y determinista.
// No bloquea menciones normales ("integrar la API de OpenAI"), solo atribuciones de autoría.

const AI = String.raw`(?:claude(?:\s+code)?|anthropic|chat\s?gpt|gpt-?\d[\w.]*|openai|codex|copilot|gemini|bard|cursor\s+(?:ai|ide)|codeium|windsurf|tabnine|aider|amazon\s+q|an?\s+ai(?:\s+assistant)?|ai\s+assistant|(?:la\s+)?ia|(?:un\s+)?asistente\s+de\s+ia)`;

/** [regex, descripción] — se aplican a todo texto (commit, PR, código). */
const COMMON = [
  [new RegExp(String.raw`co-?authored-by:[^\n]*\b${AI}\b`, 'i'), 'trailer Co-Authored-By de una IA'],
  [/noreply@anthropic\.com|noreply@openai\.com/i, 'correo de atribución de una IA'],
  [/claude\.(?:com|ai)\/(?:claude-)?code|chatgpt\.com|chat\.openai\.com/i, 'enlace de atribución a una herramienta de IA'],
  [new RegExp(String.raw`\b(?:generated|written|created|authored|produced|made|assisted|built)\s+(?:with|by|using|via|in)\s+(?:the\s+help\s+of\s+)?\[?${AI}\b`, 'i'), 'frase de atribución a una IA'],
  [new RegExp(String.raw`\b(?:generad[oa]s?|escrit[oa]s?|cread[oa]s?|hech[oa]s?|producid[oa]s?|asistid[oa]s?|redactad[oa]s?)\s+(?:con|por|mediante|usando)\s+(?:ayuda\s+de\s+)?\[?${AI}\b`, 'i'), 'frase de atribución a una IA']
];

/** Solo en mensajes de commit y descripciones de PR. */
const MESSAGE_ONLY = [
  [/🤖/u, 'emoji de robot'],
  [/^co-authored-by:/im, 'trailer Co-Authored-By']
];

/**
 * @param {string} text
 * @param {'message'|'code'} [kind] message = commit/PR; code = archivos
 * @returns {{match: string, reason: string}|null}
 */
export function findAiMark(text, kind = 'code') {
  const s = String(text || '');
  if (!s) return null;
  const rules = kind === 'message' ? [...COMMON, ...MESSAGE_ONLY] : COMMON;
  for (const [re, reason] of rules) {
    const m = re.exec(s);
    if (m) return { match: m[0].trim().slice(0, 80), reason };
  }
  return null;
}

/** Texto nuevo que introduce una herramienta de edición (Write/Edit/MultiEdit/NotebookEdit). */
export function addedText(tool, ti = {}) {
  if (tool === 'Write') return ti.content || '';
  if (tool === 'Edit') return ti.new_string || '';
  if (tool === 'MultiEdit') return (ti.edits || []).map((e) => e.new_string || '').join('\n');
  if (tool === 'NotebookEdit') return ti.new_source || '';
  return '';
}

/** Si el comando es un commit o un PR, devuelve el texto de su mensaje (incluido el de -F/--file). */
export function messageOfCommand(command, readFile) {
  const cmd = String(command || '');
  const isCommit = /\bgit\b[^;&|\n]*\bcommit\b/.test(cmd);
  const isPr = /\bgh\s+pr\s+(?:create|edit|comment)\b/.test(cmd);
  if (!isCommit && !isPr) return null;
  let text = cmd;
  const files = [...cmd.matchAll(/(?:^|\s)(?:-F|--file|--body-file)(?:\s+|=)("[^"]+"|'[^']+'|\S+)/g)].map((m) => m[1].replace(/^["']|["']$/g, ''));
  for (const f of files) {
    if (f === '-') continue;
    try {
      text += '\n' + readFile(f);
    } catch {
      /* archivo ilegible: se valida solo el comando */
    }
  }
  return text;
}
