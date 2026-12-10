#!/usr/bin/env node
// Refresca en segundo plano la caché de "última versión publicada" (state/update-check.json).
// La lanza el hook de inicio de sesión sin esperarla; cualquier error se ignora.
import path from 'node:path';
import { loadConfig, stateDir, writeJsonSafe, readJsonSafe } from '../lib/common.mjs';
import { updateSettings, fetchLatest } from '../lib/updates.mjs';

const proj = process.env.CLAUDE_PROJECT_DIR || process.argv[2] || process.cwd();
const { repo } = updateSettings(loadConfig(proj));
const file = path.join(stateDir(proj), 'update-check.json');
const prev = readJsonSafe(file, {});
try {
  const latest = await fetchLatest(repo);
  writeJsonSafe(file, { ...prev, checkedAt: Date.now(), latest, repo, error: null });
} catch (err) {
  // se anota la hora para no reintentar en cada sesión si no hay red
  writeJsonSafe(file, { ...prev, checkedAt: Date.now(), repo, error: String((err && err.message) || err) });
}
