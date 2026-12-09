#!/usr/bin/env node
// UserPromptSubmit: clasifica la solicitud con reglas locales (0 tokens de modelo) e inyecta
// una línea breve con la ruta sugerida. Las consultas y charlas no reciben ninguna inyección.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { readStdinJson, projectDir, loadConfig, isEnabled, orchDir, stateDir, addContext, writeJsonSafe, run } from '../lib/common.mjs';
import { classify, describeRoute } from '../lib/classify.mjs';
import { getProfile } from '../lib/detect.mjs';

run(() => {
  const input = readStdinJson();
  const proj = projectDir(input);
  const cfg = loadConfig(proj);
  if (!isEnabled(cfg)) return;

  // Identificador de turno: lo usan el guardián (límites) y el registro de consumo (tarea).
  const turnId = crypto.randomBytes(4).toString('hex');
  writeJsonSafe(path.join(stateDir(proj), 'turn.json'), { session: input.session_id || '', turnId, at: Date.now() });

  const prompt = input.prompt ?? input.user_prompt ?? '';
  const profile = getProfile(proj, path.join(orchDir(proj), 'state', 'project-profile.json'));
  // disparadores: los de los paquetes (routing.json, gestionado) y los del usuario (cfg.triggers, ganan)
  let routing = {};
  try {
    routing = JSON.parse(fs.readFileSync(path.join(orchDir(proj), 'routing.json'), 'utf8')).triggers || {};
  } catch {
    /* sin paquetes */
  }
  const result = classify(prompt, {
    disabledAgents: (cfg.agents && cfg.agents.disabled) || [],
    hasTestCommand: !!(profile.commands && profile.commands.test),
    planStandard: !!(cfg.routing && cfg.routing.planStandard),
    triggers: { ...routing, ...(cfg.triggers || {}) }
  });

  if (result.tier === 'chat') return; // sin coste adicional

  const lim = cfg.limits || {};
  const autonomy = (cfg.autonomy && cfg.autonomy.level) || 'full';
  const parts = [`[orquestador] Clasificación: ${result.tier}. Ruta sugerida: ${describeRoute(result)}.`];
  if (result.flags.length) parts.push(`Especialidades implicadas: ${result.flags.join(', ')}.`);
  if (result.matched.length) parts.push(`Agentes especializados para esta solicitud (delegar en ellos): ${result.matched.map((m) => `${m.agent} (por "${m.keyword}")`).join(', ')}.`);
  if (result.tier !== 'trivial') {
    parts.push(
      autonomy === 'full'
        ? 'Autonomía total: resolver sin pedir confirmación; preguntar solo ante acciones destructivas, irreversibles o información imposible de inferir.'
        : 'Autonomía guiada: preguntar ante ambigüedades de producto antes de implementar.'
    );
    if (profile.commands && profile.commands.test) parts.push(`Validar con: ${profile.commands.test}.`);
    parts.push(`Máx. ${lim.maxSubagentsPerTurn ?? 6} subagentes en este turno.`);
  }
  const max = lim.contextInjectionMaxChars ?? 900;
  addContext('UserPromptSubmit', parts.join(' ').slice(0, max));
});
