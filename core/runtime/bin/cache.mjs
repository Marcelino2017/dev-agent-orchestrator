#!/usr/bin/env node
// Caché de análisis reutilizable: guarda un resumen compacto asociado a los hashes de los
// archivos en los que se basa. Si los archivos no cambian, el resumen sigue siendo válido
// y se evita volver a leerlos (ahorro de tokens).
//
// Uso:
//   node cache.mjs save  <tema> <archivo...>   (el resumen se lee por stdin)
//   node cache.mjs check <tema>                -> "fresh" | "stale: <archivos>" | "missing"
//   node cache.mjs get   <tema>                -> imprime el resumen si está vigente
//   node cache.mjs list
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const orch = path.resolve(here, '..');
const proj = process.env.CLAUDE_PROJECT_DIR || path.resolve(orch, '..', '..');
const dir = path.join(orch, 'cache');
const indexFile = path.join(dir, 'index.json');

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'tema';
const hashFile = (f) => {
  try {
    return crypto.createHash('sha1').update(fs.readFileSync(path.resolve(proj, f))).digest('hex');
  } catch {
    return null;
  }
};
const loadIndex = () => {
  try {
    return JSON.parse(fs.readFileSync(indexFile, 'utf8'));
  } catch {
    return {};
  }
};

function stale(entry) {
  return Object.entries(entry.files).filter(([f, h]) => hashFile(f) !== h).map(([f]) => f);
}

const [cmd, topicRaw, ...files] = process.argv.slice(2);
const topic = topicRaw ? slug(topicRaw) : '';

if (cmd === 'save') {
  if (!topic || files.length === 0) {
    console.error('uso: cache.mjs save <tema> <archivo...>  (resumen por stdin)');
    process.exit(2);
  }
  const summary = fs.readFileSync(0, 'utf8').trim();
  if (!summary) {
    console.error('resumen vacío');
    process.exit(2);
  }
  fs.mkdirSync(dir, { recursive: true });
  const idx = loadIndex();
  const hashes = {};
  for (const f of files) {
    const h = hashFile(f);
    if (h) hashes[path.relative(proj, path.resolve(proj, f)).replace(/\\/g, '/')] = h;
  }
  fs.writeFileSync(path.join(dir, `${topic}.md`), summary + '\n');
  idx[topic] = { files: hashes, savedAt: new Date().toISOString() };
  fs.writeFileSync(indexFile, JSON.stringify(idx, null, 2));
  console.log(`guardado: ${topic} (${Object.keys(hashes).length} archivos)`);
} else if (cmd === 'check' || cmd === 'get') {
  const entry = loadIndex()[topic];
  if (!entry) {
    console.log('missing');
    process.exit(cmd === 'get' ? 1 : 0);
  }
  const changed = stale(entry);
  if (changed.length) {
    console.log(`stale: ${changed.join(', ')}`);
    process.exit(cmd === 'get' ? 1 : 0);
  }
  console.log(cmd === 'check' ? 'fresh' : fs.readFileSync(path.join(dir, `${topic}.md`), 'utf8').trimEnd());
} else if (cmd === 'list') {
  const idx = loadIndex();
  for (const [t, e] of Object.entries(idx)) console.log(`${t}\t${stale(e).length ? 'stale' : 'fresh'}\t${e.savedAt}`);
} else {
  console.error('comandos: save | check | get | list');
  process.exit(2);
}
