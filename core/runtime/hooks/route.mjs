#!/usr/bin/env node
// UserPromptSubmit: clasifica la solicitud con reglas locales (0 tokens de modelo) e inyecta
// una línea breve con la ruta sugerida. Las consultas y charlas no reciben ninguna inyección.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { readStdinJson, projectDir, loadConfig, isEnabled, orchDir, stateDir, addContext, writeJsonSafe, run } from '../lib/common.mjs';
import { classify, describeRoute } from '../lib/classify.mjs';
import { getProfile } from '../lib/detect.mjs';
import { resolveModel } from '../lib/models.mjs';
import { currentBranch, dirtyCount, isProtectedBranch } from '../lib/git-state.mjs';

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
  if (result.commitOnly) {
    // los commits no son autónomos: se muestra todo y se espera la aprobación del usuario
    const via = result.route.includes('committer')
      ? `Delega el análisis y la redacción en el subagente committer (modelo ${resolveModel(cfg, 'committer')}) y no leas los diffs tú.`
      : 'Hazlo tú directamente, sin subagentes, con modelo barato (haiku/sonnet).';
    addContext('UserPromptSubmit', `[orquestador] Clasificación: commit. Usa la skill commit-standard. ${via} Muestra al usuario los archivos y el mensaje y NO ejecutes git add ni git commit hasta que los apruebe. Sin git push.`.slice(0, lim.contextInjectionMaxChars ?? 900));
    return;
  }
  const browserCfg = cfg.browser || {};
  const escalate = (cfg.models && cfg.models.tiers && cfg.models.tiers[browserCfg.escalateTo || 'balanced']) || browserCfg.escalateTo || 'sonnet';
  const browserNote = result.route.includes('browser-tester')
    ? `Navegador: delega en el subagente browser-tester (modelo ${resolveModel(cfg, 'browser-tester')}) con la URL, qué comprobar o qué datos traer; no abras el navegador ni tomes capturas tú. Si responde ESCALAR, repite una vez con model: ${escalate}. Presupuesto ~${browserCfg.maxActions ?? 30} acciones.`
    : 'Navegador: sigue tú la skill browser-testing con un modelo barato (texto antes que capturas, acciones agrupadas, parar ante bloqueos).';
  if (result.browserOnly) {
    const extra = result.route.includes('committer') ? ' Después, el commit con la skill commit-standard: muestra archivos y mensaje y espera la aprobación.' : '';
    addContext('UserPromptSubmit', `[orquestador] Clasificación: navegador. Usa la skill browser-testing. ${browserNote} Sin iniciar sesión en cuentas reales, sin compras ni formularios ajenos.${extra}`.slice(0, lim.contextInjectionMaxChars ?? 900));
    return;
  }
  const autonomy = (cfg.autonomy && cfg.autonomy.level) || 'full';
  const parts = [`[orquestador] Clasificación: ${result.tier}. Ruta sugerida: ${describeRoute(result)}.`];
  const gitNote = gitState(proj, cfg);
  if (gitNote) parts.push(gitNote);
  if (result.flags.length) parts.push(`Especialidades implicadas: ${result.flags.join(', ')}.`);
  if (result.flags.includes('browser')) parts.push(`Al final, validar en el navegador. ${browserNote}`);
  if (result.flags.includes('commit')) parts.push('Al terminar, el commit va con la skill commit-standard (analiza el subagente committer): muestra archivos y mensaje y no ejecutes git add ni git commit hasta que el usuario apruebe.');
  if (result.matched.length) parts.push(`Agentes especializados para esta solicitud (delegar en ellos): ${result.matched.map((m) => `${m.agent} (por "${m.keyword}")`).join(', ')}.`);
  if (result.tier !== 'trivial') {
    parts.push(
      autonomy === 'full'
        ? 'Autonomía: resolver sin pedir confirmación salvo los casos de Seguridad y consulta (archivos críticos, datos, irreversibles, dudas de alcance).'
        : 'Autonomía guiada: preguntar ante ambigüedades de producto antes de implementar.'
    );
    if (result.tier === 'complex' && (cfg.autonomy || {}).planApproval !== false) {
      parts.push('Tarea grande: presenta primero un plan corto (pasos, archivos, riesgos y cómo revertir) y espera la aprobación del usuario antes de implementar.');
    }
    parts.push('Si algo falla dos veces, para, explica el problema y consulta.');
    if (profile.commands && profile.commands.test) parts.push(`Validar con: ${profile.commands.test}.`);
    parts.push(`Máx. ${lim.maxSubagentsPerTurn ?? 6} subagentes en este turno.`);
  }
  const max = lim.contextInjectionMaxChars ?? 900;
  addContext('UserPromptSubmit', parts.join(' ').slice(0, max));
});

/** Rama y cambios sin guardar: avisa antes de tocar una rama protegida y protege el trabajo del usuario. */
function gitState(proj, cfg) {
  const branch = currentBranch(proj);
  if (!branch) return '';
  const dirty = dirtyCount(proj);
  const notes = [];
  if (isProtectedBranch(cfg, branch)) notes.push(`Estás en la rama protegida "${branch}": antes de cambiar código, avisa al usuario y ofrécele trabajar en una rama nueva.`);
  if (dirty) notes.push(`Hay ${dirty} archivo(s) con cambios sin guardar: no los sobrescribas ni descartes sin preguntar.`);
  return notes.join(' ');
}
