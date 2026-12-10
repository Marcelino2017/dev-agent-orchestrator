#!/usr/bin/env node
// PreToolUse: guardián de seguridad y de límites de delegación.
//  - Bash/Read/Edit/Write/MultiEdit: comandos destructivos, secretos, rutas fuera del proyecto.
//  - Agent/Task: máximo de subagentes por turno, presupuesto de tokens y detección de bucles.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { readStdinJson, projectDir, loadConfig, isEnabled, stateDir, readJsonSafe, decide, run } from '../lib/common.mjs';
import { evaluateBash, evaluatePath } from '../lib/guard-rules.mjs';
import { sessionTotal } from '../lib/ledger.mjs';
import { noteTool } from '../lib/completion.mjs';
import { getProfile } from '../lib/detect.mjs';
import { findAiMark, addedText, messageOfCommand } from '../lib/ai-marks.mjs';

const SPAWN_TOOLS = new Set(['Agent', 'Task']);
const FILE_TOOLS = new Set(['Read', 'Edit', 'Write', 'MultiEdit', 'NotebookEdit']);

function checkSpawn(proj, cfg, input) {
  const lim = cfg.limits || {};
  const turn = readJsonSafe(path.join(stateDir(proj), 'turn.json'), {});
  const session = input.session_id || turn.session || '';
  const ti = input.tool_input || {};
  const type = ti.subagent_type || ti.agent_type || 'general';
  const hash = crypto.createHash('sha1').update(String(ti.prompt || ti.description || '')).digest('hex').slice(0, 10);

  const logFile = path.join(stateDir(proj), 'spawns.log');
  fs.appendFileSync(logFile, JSON.stringify({ session, turn: turn.turnId, type, hash, at: Date.now() }) + '\n');
  let rows = [];
  try {
    rows = fs.readFileSync(logFile, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
  } catch {
    /* ignorar */
  }
  if (rows.length > 600) {
    rows = rows.slice(-300);
    fs.writeFileSync(logFile, rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
  }

  const inTurn = rows.filter((r) => r.session === session && r.turn === turn.turnId).length;
  const max = lim.maxSubagentsPerTurn ?? 6;
  if (inTurn > max) {
    return `Límite de subagentes por turno alcanzado (${max}). Consolida los resultados ya obtenidos y continúa en el hilo principal, o pide ampliar limits.maxSubagentsPerTurn.`;
  }
  const repeats = rows.filter((r) => r.session === session && r.turn === turn.turnId && r.type === type && r.hash === hash).length;
  if (repeats > (lim.maxIdenticalDelegations ?? 2)) {
    return 'Delegación idéntica repetida: posible bucle entre agentes. Cambia el enfoque o resuelve directamente.';
  }
  if (lim.maxSessionTokens > 0 && sessionTotal(proj, session) >= lim.maxSessionTokens) {
    return `Presupuesto de tokens de la sesión agotado (${lim.maxSessionTokens}). No se delegan más subagentes; resume el estado y consulta al usuario.`;
  }
  return null;
}

run(() => {
  const input = readStdinJson();
  const proj = projectDir(input);
  const cfg = loadConfig(proj);
  if (!isEnabled(cfg)) return;

  const tool = input.tool_name;
  const ti = input.tool_input || {};
  const guardCfg = cfg.guard || {};
  const ctx = { project: proj, cwd: input.cwd || proj, allowOutside: !!guardCfg.allowOutsideProject, allowedPaths: guardCfg.allowedPaths || [] };

  if (SPAWN_TOOLS.has(tool)) {
    const reason = checkSpawn(proj, cfg, input);
    if (reason) decide('deny', reason);
    return;
  }

  let verdict = { decision: null };
  if (tool === 'Bash') {
    verdict = evaluateBash(ti.command, ctx);
    if (!verdict.decision) {
      for (const p of guardCfg.extraAskPatterns || []) {
        try {
          if (new RegExp(p, 'i').test(ti.command || '')) verdict = { decision: 'ask', reason: `Patrón configurado en guard.extraAskPatterns: ${p}` };
        } catch {
          /* regex inválida */
        }
      }
    }
  } else if (FILE_TOOLS.has(tool)) {
    verdict = evaluatePath(tool, ti.file_path || ti.notebook_path || ti.path, ctx);
  }
  // sin marcas de agua de IA en commits, PR ni código (guard.blockAiMarks)
  if (verdict.decision !== 'deny' && guardCfg.blockAiMarks !== false) {
    let mark = null;
    let where = '';
    if (tool === 'Bash') {
      const msg = messageOfCommand(ti.command, (f) => fs.readFileSync(path.resolve(ctx.cwd, f), 'utf8'));
      if (msg !== null) {
        mark = findAiMark(msg, 'message');
        where = 'el mensaje del commit o PR';
      }
    } else if (FILE_TOOLS.has(tool) && tool !== 'Read') {
      mark = findAiMark(addedText(tool, ti), 'code');
      where = 'el código';
    }
    if (mark) {
      verdict = {
        decision: 'deny',
        reason: `Bloqueado por el orquestador: ${where} lleva una marca de agua de IA (${mark.reason}: "${mark.match}"). Quítala y repite sin trailers Co-Authored-By, "Generated with …", enlaces de atribución ni comentarios que atribuyan la autoría a una IA. Si es texto legítimo del producto, reformúlalo o desactiva guard.blockAiMarks.`
      };
    }
  }
  if (verdict.decision) decide(verdict.decision, verdict.reason);
  // anota ediciones y pruebas del turno para la puerta de finalización (gate.mjs)
  if (verdict.decision !== 'deny' && (cfg.completion || {}).requireTests !== false && (tool === 'Bash' || (FILE_TOOLS.has(tool) && tool !== 'Read'))) {
    const turn = readJsonSafe(path.join(stateDir(proj), 'turn.json'), {});
    if (turn.turnId) {
      const profile = getProfile(proj, path.join(stateDir(proj), 'project-profile.json'));
      noteTool(proj, turn.turnId, tool, ti, profile.commands && profile.commands.test);
    }
  }
});
