#!/usr/bin/env node
// SessionStart: inyecta un perfil compacto del proyecto (stack, comandos, agentes y límites).
// Se vuelve a ejecutar tras /clear y compactación, por eso es breve (< ~700 caracteres).
import path from 'node:path';
import { spawn } from 'node:child_process';
import { readStdinJson, projectDir, loadConfig, isEnabled, orchDir, stateDir, readJsonSafe, writeJsonSafe, addContext, run } from '../lib/common.mjs';
import { updateSettings, isStale, updateNotice, installedVersion } from '../lib/updates.mjs';
import { getProfile } from '../lib/detect.mjs';
import { resolveModel } from '../lib/models.mjs';
import { trackedSecrets } from '../lib/git-state.mjs';

run(() => {
  const input = readStdinJson();
  const proj = projectDir(input);
  const cfg = loadConfig(proj);
  if (!isEnabled(cfg)) return;

  const profile = getProfile(proj, path.join(orchDir(proj), 'state', 'project-profile.json'));
  const disabled = new Set((cfg.agents && cfg.agents.disabled) || []);
  const main = new Set((cfg.agents && cfg.agents.main) || ['orchestrator']);
  const agents = Object.keys((cfg.models && cfg.models.agents) || {})
    .filter((a) => !main.has(a) && !disabled.has(a))
    .map((a) => `${a}(${resolveModel(cfg, a)})`)
    .join(', ');
  const cmds = Object.entries(profile.commands || {})
    .map(([k, v]) => `${k}: ${v}`)
    .join('; ');
  const lim = cfg.limits || {};

  const lines = [
    `[orquestador] Proyecto: ${profile.stacks.join(', ') || 'sin stack detectado'}${profile.notes.length ? ` (${profile.notes.join(', ')})` : ''}.`,
    cmds ? `Comandos del proyecto -> ${cmds}.` : 'No se detectó comando de pruebas; confirmar cómo validar antes de dar por terminado.',
    `Subagentes disponibles (modelo): ${agents}.`,
    `Límites: máx. ${lim.maxSubagentsPerTurn ?? 6} subagentes por turno, sin delegación anidada${lim.maxSessionTokens ? `, presupuesto de sesión ${lim.maxSessionTokens} tokens` : ''}.`
  ];
  const secrets = (cfg.guard || {}).detectSecrets === false ? [] : trackedSecrets(proj);
  if (secrets.length) {
    const list = secrets.slice(0, 3).join(', ') + (secrets.length > 3 ? ` y ${secrets.length - 3} más` : '');
    lines.push(`AVISO DE SEGURIDAD: hay archivos con posibles secretos versionados en git (${list}). Díselo al usuario al empezar: conviene sacarlos del repositorio (git rm --cached), añadirlos a .gitignore y rotar las claves. No los leas.`);
  }
  const notice = checkUpdates(proj, cfg);
  if (notice) lines.push(notice);
  addContext('SessionStart', lines.join(' '));
});

/** Aviso de versión nueva (como mucho una vez al día por versión) y refresco en segundo plano. */
function checkUpdates(proj, cfg) {
  try {
    const u = updateSettings(cfg);
    if (!u.check) return null;
    const file = path.join(stateDir(proj), 'update-check.json');
    const state = readJsonSafe(file, null);
    if (isStale(state, u.intervalHours)) {
      // no se espera: la sesión arranca ya y el resultado se usa en la siguiente
      const child = spawn(process.execPath, [path.join(orchDir(proj), 'bin', 'update-check.mjs'), proj], { detached: true, stdio: 'ignore', windowsHide: true, env: { ...process.env, CLAUDE_PROJECT_DIR: proj } });
      child.on('error', () => {});
      child.unref();
    }
    const notice = state && updateNotice(installedVersion(proj), state.latest, u.repo);
    if (!notice) return null;
    const shown = state.notified || {};
    if (shown.version === state.latest && Date.now() - (shown.at || 0) < 24 * 3600 * 1000) return null;
    writeJsonSafe(file, { ...state, notified: { version: state.latest, at: Date.now() } });
    return notice;
  } catch {
    return null;
  }
}
