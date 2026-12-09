#!/usr/bin/env node
// Stop: puerta de finalización. Si se modificó código y no se ejecutaron las pruebas después, pide
// ejecutarlas antes de cerrar (una vez por turno, configurable). Nunca bloquea en bucle.
import path from 'node:path';
import { readStdinJson, projectDir, loadConfig, isEnabled, orchDir, stateDir, readJsonSafe, emit, run } from '../lib/common.mjs';
import { getProfile } from '../lib/detect.mjs';
import { loadActivity, saveActivity, evaluateGate } from '../lib/completion.mjs';

run(() => {
  const input = readStdinJson();
  if (input.hook_event_name === 'SubagentStop') return;
  const proj = projectDir(input);
  const cfg = loadConfig(proj);
  if (!isEnabled(cfg)) return;

  const turn = readJsonSafe(path.join(stateDir(proj), 'turn.json'), {});
  if (!turn.turnId) return;
  const profile = getProfile(proj, path.join(orchDir(proj), 'state', 'project-profile.json'));
  const activity = loadActivity(proj, turn.turnId);
  const verdict = evaluateGate(cfg, activity, profile.commands && profile.commands.test, { stopHookActive: !!input.stop_hook_active });
  if (!verdict.block) return;
  activity.blocks += 1;
  saveActivity(proj, activity);
  emit({ decision: 'block', reason: verdict.reason });
});
