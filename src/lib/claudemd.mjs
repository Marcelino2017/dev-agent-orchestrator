export const START = '<!-- dev-agent-orchestrator:start -->';
export const END = '<!-- dev-agent-orchestrator:end -->';

const re = new RegExp(`\\n?${START}[\\s\\S]*?${END}\\n?`, 'm');

export const hasBlock = (text) => text.includes(START) && text.includes(END);

/** Inserta o reemplaza el bloque gestionado, conservando el resto del archivo intacto. */
export function applyBlock(text, body) {
  const block = `${START}\n${body.trim()}\n${END}`;
  if (hasBlock(text)) return text.replace(re, (m) => `${m.startsWith('\n') ? '\n' : ''}${block}${m.endsWith('\n') ? '\n' : ''}`);
  const sep = text.length === 0 ? '' : text.endsWith('\n\n') ? '' : text.endsWith('\n') ? '\n' : '\n\n';
  return `${text}${sep}${block}\n`;
}

/** Elimina el bloque gestionado y devuelve el texto restante. */
export function removeBlock(text) {
  if (!hasBlock(text)) return text;
  return text.replace(re, '\n').replace(/\n{3,}/g, '\n\n').replace(/^\n+/, '').replace(/\n+$/, (m) => (m.length ? '\n' : ''));
}
