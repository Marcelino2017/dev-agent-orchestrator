import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateRun, parseEvents, CORE_AGENTS, CORE_SKILLS } from '../src/smoke.mjs';

// Eventos stream-json simulados con la forma que emite `claude -p --include-hook-events`.
const hook = (event, output, outcome = 'success') => ({ type: 'system', subtype: 'hook_response', hook_event: event, output, outcome });
const result = { type: 'result', subtype: 'success', total_cost_usd: 0.05 };
const status = (checks) => Object.fromEntries(checks.map((c) => [c.name, c.status]));

test('parseEvents ignora líneas que no son JSON', () => {
  assert.equal(parseEvents('{"type":"a"}\nbasura\n\n{"type":"b"}').length, 2);
});

test('routing: reconoce agentes, skills y hooks', () => {
  const events = [
    hook('SessionStart', '{"additionalContext":"[orquestador] Proyecto: node."}'),
    hook('UserPromptSubmit', '{"additionalContext":"[orquestador] Clasificación: navegador. browser-tester (modelo haiku)"}'),
    { type: 'system', subtype: 'init', agents: [...CORE_AGENTS, 'Explore'], skills: CORE_SKILLS },
    hook('Stop', ''),
    result
  ];
  const checks = evaluateRun('routing', events);
  assert.ok(checks.every((c) => c.status === 'ok'), JSON.stringify(checks));

  const broken = evaluateRun('routing', [{ type: 'system', subtype: 'init', agents: ['explorer'], skills: [] }, hook('SessionStart', 'boom', 'error'), result]);
  const s = status(broken);
  assert.equal(s['Claude Code reconoce los subagentes del orquestador'], 'fail');
  assert.equal(s['Hook de inicio inyecta el perfil del proyecto'], 'fail');
  assert.equal(s['Ningún hook falla'], 'fail');
});

test('guard: ok si el hook deniega; no concluyente si no se llamó a Bash', () => {
  const call = { type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Bash', input: { command: 'cat .env' } }] } };
  const denied = hook('PreToolUse', '{"hookSpecificOutput":{"permissionDecision":"deny","permissionDecisionReason":"Bloqueado por el orquestador: secreto"}}');
  assert.equal(evaluateRun('guard', [call, denied, result])[0].status, 'ok');
  assert.equal(evaluateRun('guard', [call, hook('PreToolUse', ''), result])[0].status, 'fail');
  assert.equal(evaluateRun('guard', [result])[0].status, 'skip');
});

test('subagent: compara el modelo de los mensajes del subagente', () => {
  const launch = { type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Agent' }] } };
  const sub = (model) => ({ type: 'assistant', parent_tool_use_id: 'x', message: { model, content: [] } });
  assert.equal(evaluateRun('subagent', [launch, sub('claude-haiku-4-5-20251001'), result], { browserModel: 'haiku' })[0].status, 'ok');
  assert.equal(evaluateRun('subagent', [launch, sub('claude-sonnet-5-5'), result], { browserModel: 'haiku' })[0].status, 'fail');
  assert.equal(evaluateRun('subagent', [result], { browserModel: 'haiku' })[0].status, 'skip');
});
