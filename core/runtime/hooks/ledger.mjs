#!/usr/bin/env node
// Stop / SubagentStop: registra consumo de tokens (principal y subagentes) de forma incremental.
// Nunca bloquea ni inyecta contexto: solo escribe en .claude/orchestrator/state/usage.jsonl
import path from 'node:path';
import { readStdinJson, projectDir, loadConfig, isEnabled, stateDir, readJsonSafe, writeJsonSafe, run } from '../lib/common.mjs';
import { collect, subagentTranscripts } from '../lib/ledger.mjs';

run(() => {
  const input = readStdinJson();
  const proj = projectDir(input);
  const cfg = loadConfig(proj);
  if (!isEnabled(cfg) || (cfg.ledger && cfg.ledger.enabled === false)) return;

  const turn = readJsonSafe(path.join(stateDir(proj), 'turn.json'), {});
  const session = input.session_id || turn.session || '';
  const task = turn.turnId || input.prompt_id || '';
  const agentsFile = path.join(stateDir(proj), 'agents.json');
  const agentMap = readJsonSafe(agentsFile, {});

  if (input.hook_event_name === 'SubagentStop') {
    const id = input.agent_id || '';
    const type = input.agent_type || agentMap[id] || 'subagent';
    if (id) {
      agentMap[id] = type;
      writeJsonSafe(agentsFile, agentMap);
    }
    const file = input.agent_transcript_path || (subagentTranscripts(input.transcript_path, session).find((s) => s.agentId === id) || {}).file;
    collect(proj, { transcript: file, session, task, agent: type });
    return;
  }

  // Stop: transcripción principal + barrido de subagentes que hayan crecido.
  collect(proj, { transcript: input.transcript_path, session, task, agent: 'main' });
  for (const s of subagentTranscripts(input.transcript_path, session)) {
    collect(proj, { transcript: s.file, session, task, agent: agentMap[s.agentId] || 'subagent' });
  }
});
