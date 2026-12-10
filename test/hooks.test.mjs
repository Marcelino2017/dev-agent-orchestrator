import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { tmpProject, cleanup, cli, runHook, readJ } from './helpers.mjs';

function installed() {
  const dir = tmpProject();
  assert.equal(cli(['install', dir]).status, 0);
  return dir;
}

test('SessionStart inyecta perfil compacto con stack, comandos y modelos', () => {
  const dir = installed();
  try {
    const r = runHook(dir, 'session-start', { hook_event_name: 'SessionStart', session_id: 's1' });
    assert.equal(r.status, 0);
    const ctx = r.json.hookSpecificOutput.additionalContext;
    assert.equal(r.json.hookSpecificOutput.hookEventName, 'SessionStart');
    assert.match(ctx, /laravel/);
    assert.match(ctx, /explorer\(haiku\)/);
    assert.match(ctx, /architect\(opus\)/);
    assert.ok(!ctx.includes('orchestrator('));
    assert.ok(ctx.length < 900, `contexto demasiado largo: ${ctx.length}`);
  } finally {
    cleanup(dir);
  }
});

test('UserPromptSubmit: consultas no inyectan nada; tareas sí', () => {
  const dir = installed();
  try {
    const chat = runHook(dir, 'route', { hook_event_name: 'UserPromptSubmit', session_id: 's1', prompt: '¿Qué hace el servicio de pagos?' });
    assert.equal(chat.status, 0);
    assert.equal(chat.stdout, '');
    const task = runHook(dir, 'route', { hook_event_name: 'UserPromptSubmit', session_id: 's1', prompt: 'agrega paginación al listado de pedidos y arregla el bug del filtro por fecha' });
    const ctx = task.json.hookSpecificOutput.additionalContext;
    assert.match(ctx, /Clasificación: standard/);
    assert.match(ctx, /developer/);
    assert.match(ctx, /Autonomía: resolver sin pedir confirmación salvo/);
    assert.match(ctx, /falla dos veces/);
    assert.ok(ctx.length <= 900);
    assert.ok(fs.existsSync(path.join(dir, '.claude/orchestrator/state/turn.json')));
  } finally {
    cleanup(dir);
  }
});

test('desactivado: todos los hooks son inertes', () => {
  const dir = installed();
  try {
    cli(['disable', dir]);
    for (const [hook, input] of [
      ['session-start', { hook_event_name: 'SessionStart' }],
      ['route', { prompt: 'implementa un módulo de reportes' }],
      ['guard', { tool_name: 'Bash', tool_input: { command: 'git push --force' } }]
    ]) {
      const r = runHook(dir, hook, input);
      assert.equal(r.status, 0);
      assert.equal(r.stdout, '', hook);
    }
  } finally {
    cleanup(dir);
  }
});

test('guard: deniega, pide confirmación o deja pasar', () => {
  const dir = installed();
  try {
    const g = (tool_name, tool_input) => runHook(dir, 'guard', { hook_event_name: 'PreToolUse', session_id: 's1', cwd: dir, tool_name, tool_input });
    assert.equal(g('Bash', { command: 'cat .env' }).json.hookSpecificOutput.permissionDecision, 'deny');
    assert.equal(g('Bash', { command: 'git push origin main' }).json.hookSpecificOutput.permissionDecision, 'ask');
    assert.equal(g('Bash', { command: 'npm test' }).stdout, '');
    assert.equal(g('Write', { file_path: '/etc/cron.d/x' }).json.hookSpecificOutput.permissionDecision, 'deny');
    assert.equal(g('Read', { file_path: path.join(dir, 'composer.json') }).stdout, '');
    assert.equal(g('Read', { file_path: path.join(dir, '.env') }).json.hookSpecificOutput.permissionDecision, 'deny');
  } finally {
    cleanup(dir);
  }
});

test('guard: límite de subagentes por turno y detección de bucles', () => {
  const dir = installed();
  try {
    const cfgFile = path.join(dir, '.claude/orchestrator/orchestrator.config.json');
    const cfg = readJ(cfgFile);
    cfg.limits.maxSubagentsPerTurn = 3;
    fs.writeFileSync(cfgFile, JSON.stringify(cfg));
    runHook(dir, 'route', { session_id: 's2', prompt: 'implementa el módulo de facturación completo' });
    const spawn = (n) => runHook(dir, 'guard', { session_id: 's2', cwd: dir, tool_name: 'Agent', tool_input: { subagent_type: 'developer', prompt: `tarea distinta ${n}` } });
    for (let i = 1; i <= 3; i++) assert.equal(spawn(i).stdout, '', `spawn ${i}`);
    const blocked = spawn(4);
    assert.equal(blocked.json.hookSpecificOutput.permissionDecision, 'deny');
    assert.match(blocked.json.hookSpecificOutput.permissionDecisionReason, /Límite de subagentes/);

    // turno nuevo: se reinicia el contador
    runHook(dir, 'route', { session_id: 's2', prompt: 'implementa otra funcionalidad de reportes' });
    const same = () => runHook(dir, 'guard', { session_id: 's2', cwd: dir, tool_name: 'Agent', tool_input: { subagent_type: 'tester', prompt: 'misma tarea exacta' } });
    assert.equal(same().stdout, '');
    assert.equal(same().stdout, '');
    const loop = same();
    assert.equal(loop.json.hookSpecificOutput.permissionDecision, 'deny');
    assert.match(loop.json.hookSpecificOutput.permissionDecisionReason, /bucle/);
  } finally {
    cleanup(dir);
  }
});

test('ledger: registra tokens por modelo y agente, sin duplicar', () => {
  const dir = installed();
  try {
    const cfgFile = path.join(dir, '.claude/orchestrator/orchestrator.config.json');
    const transcripts = path.join(dir, 'fake-home', 'projects', 'p');
    fs.mkdirSync(path.join(transcripts, 's3', 'subagents'), { recursive: true });
    const main = path.join(transcripts, 's3.jsonl');
    const line = (id, model, i, o, cr = 0, cw = 0) => JSON.stringify({ type: 'assistant', message: { id, role: 'assistant', model, usage: { input_tokens: i, output_tokens: o, cache_read_input_tokens: cr, cache_creation_input_tokens: cw } } });
    fs.writeFileSync(main, [line('m1', 'claude-sonnet-5-5', 100, 50, 1000, 200), line('m1', 'claude-sonnet-5-5', 100, 60, 1000, 200), line('m2', 'claude-sonnet-5-5', 10, 5)].join('\n') + '\n');
    fs.writeFileSync(path.join(transcripts, 's3', 'subagents', 'agent-a1.jsonl'), line('x1', 'claude-haiku-5-5', 30, 20) + '\n');
    runHook(dir, 'route', { session_id: 's3', prompt: 'implementa algo en el servicio de pagos' });
    const stopInput = { hook_event_name: 'Stop', session_id: 's3', transcript_path: main };
    runHook(dir, 'ledger', { hook_event_name: 'SubagentStop', session_id: 's3', transcript_path: main, agent_id: 'a1', agent_type: 'explorer' });
    runHook(dir, 'ledger', stopInput);
    runHook(dir, 'ledger', stopInput); // repetido: no debe duplicar
    const rows = fs.readFileSync(path.join(dir, '.claude/orchestrator/state/usage.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    assert.equal(rows.length, 3);
    const main1 = rows.find((r) => r.model === 'claude-sonnet-5-5' && r.out === 60);
    assert.ok(main1, 'se toma el uso final del mensaje duplicado');
    assert.equal(rows.find((r) => r.agent === 'explorer').model, 'claude-haiku-5-5');

    // presupuesto: con límite bajo, se bloquea la delegación
    const cfg = readJ(cfgFile);
    cfg.limits.maxSessionTokens = 100;
    fs.writeFileSync(cfgFile, JSON.stringify(cfg));
    const g = runHook(dir, 'guard', { session_id: 's3', cwd: dir, tool_name: 'Agent', tool_input: { subagent_type: 'developer', prompt: 'x' } });
    assert.match(g.json.hookSpecificOutput.permissionDecisionReason, /Presupuesto/);

    const status = cli(['status', dir, '--json']);
    const data = JSON.parse(status.stdout);
    assert.ok(data.byModel.find((m) => m.key === 'claude-haiku-5-5'));
    assert.ok(data.byAgent.find((a) => a.key === 'explorer'));
  } finally {
    cleanup(dir);
  }
});

test('caché de análisis: vigente hasta que cambian los archivos', () => {
  const dir = installed();
  try {
    const script = path.join(dir, '.claude/orchestrator/bin/cache.mjs');
    const sh = (args, input = '') => spawnSync(process.execPath, [script, ...args], { input, encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: dir } });
    assert.equal(sh(['check', 'pagos']).stdout.trim(), 'missing');
    assert.equal(sh(['save', 'pagos', 'composer.json', 'package.json'], 'Resumen del módulo de pagos').status, 0);
    assert.equal(sh(['check', 'pagos']).stdout.trim(), 'fresh');
    assert.equal(sh(['get', 'pagos']).stdout.trim(), 'Resumen del módulo de pagos');
    fs.appendFileSync(path.join(dir, 'package.json'), '\n');
    assert.match(sh(['check', 'pagos']).stdout, /^stale: package\.json/);
    assert.equal(sh(['get', 'pagos']).status, 1);
  } finally {
    cleanup(dir);
  }
});
