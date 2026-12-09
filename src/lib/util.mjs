import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

export const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const CORE = path.join(REPO_ROOT, 'core');
export const VERSION = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8')).version;

export const sha256 = (data) => crypto.createHash('sha256').update(data).digest('hex');
export const toPosix = (p) => p.split(path.sep).join('/');

export function readText(file) {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch {
    return null;
  }
}

export function readJson(file, fallback = null) {
  const t = readText(file);
  if (t === null) return fallback;
  try {
    return JSON.parse(t);
  } catch (e) {
    throw new Error(`JSON inválido en ${file}: ${e.message}`);
  }
}

export function writeText(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, text);
  fs.renameSync(tmp, file);
}

export const writeJson = (file, data) => writeText(file, JSON.stringify(data, null, 2) + '\n');

export function listFiles(dir) {
  const out = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else out.push(p);
    }
  };
  if (fs.existsSync(dir)) walk(dir);
  return out;
}

/** Elimina directorios vacíos desde `dir` hacia arriba hasta `stop` (sin incluirlo). */
export function pruneEmptyDirs(dir, stop) {
  let cur = path.resolve(dir);
  const end = path.resolve(stop);
  while (cur !== end && cur.startsWith(end)) {
    try {
      if (fs.readdirSync(cur).length) return;
      fs.rmdirSync(cur);
    } catch {
      return;
    }
    cur = path.dirname(cur);
  }
}

export function assertSafeTarget(target, { allowSelf = false } = {}) {
  const abs = path.resolve(target);
  if (!fs.existsSync(abs) || !fs.statSync(abs).isDirectory()) throw new Error(`El destino no existe o no es un directorio: ${abs}`);
  if (abs === path.parse(abs).root) throw new Error('Destino rechazado: raíz del sistema de archivos.');
  if (abs === path.resolve(os.homedir())) throw new Error('Destino rechazado: tu carpeta de usuario. El orquestador solo se instala dentro de un proyecto (nunca de forma global).');
  if (!allowSelf && (abs === REPO_ROOT || abs.startsWith(REPO_ROOT + path.sep))) throw new Error('Destino rechazado: el propio repositorio del orquestador. Usa --allow-self solo para pruebas.');
  return abs;
}

export const log = {
  lines: [],
  add(kind, msg) {
    this.lines.push({ kind, msg });
  }
};

/** JSON con claves ordenadas: sirve para comparar sin que importe el orden de las claves. */
export function stableStringify(value) {
  const norm = (v) => (Array.isArray(v) ? v.map(norm) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, norm(v[k])])) : v);
  return JSON.stringify(norm(value));
}
