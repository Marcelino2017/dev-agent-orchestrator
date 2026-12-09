import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { tmpProject, cleanup, cli, read, readJ, runHook } from './helpers.mjs';
import { isCodeFile, isTestCommand } from '../core/runtime/lib/completion.mjs';
import { classify } from '../core/runtime/lib/classify.mjs';

const p = (dir, rel) => path.join(dir, ...rel.split('/'));
const cfgFile = (dir) => p(dir, '.claude/orchestrator/orchestrator.config.json');
const cfgOf = (dir) => readJ(cfgFile(dir));

test('detecta archivos de código y comandos de prueba', () => {
  assert.ok(isCodeFile('/x/app/Http/Controllers/PedidoController.php'));
  assert.ok(isCodeFile('src/App.vue'));
  for (const f of ['README.md', 'package.json', '.claude/agents/x.md', 'node_modules/a/index.js', 'logo.png', 'docs/guia.txt']) assert.ok(!isCodeFile(f), f);
  for (const c of ['npm test', 'pnpm run test', 'php artisan test --filter=x', './vendor/bin/pest', 'cargo test -p core', 'cd api && pytest -q', 'node --test']) assert.ok(isTestCommand(c), c);
  for (const c of ['npm install', 'ls -la', 'git status', 'cat test.txt']) assert.ok(!isTestCommand(c), c);
  assert.ok(isTestCommand('make check-all', 'make check-all'));
});

test('puerta de finalización: bloquea una vez si se editó código sin ejecutar pruebas', () => {
  const dir = tmpProject();
  try {
    cli(['install', dir]);
    const turn = () => runHook(dir, 'route', { session_id: 's', prompt: 'agrega paginación al listado de pedidos' });
    const tool = (name, input) => runHook(dir, 'guard', { session_id: 's', cwd: dir, tool_name: name, tool_input: input });
    const stop = (extra = {}) => runHook(dir, 'gate', { hook_event_name: 'Stop', session_id: 's', ...extra });

    // sin cambios: no bloquea
    turn();
    assert.equal(stop().json, null);

    // se edita código: bloquea y nombra el comando de pruebas del proyecto
    tool('Edit', { file_path: p(dir, 'app/Http/Controllers/PedidoController.php') });
    const first = stop();
    assert.equal(first.json.decision, 'block');
    assert.match(first.json.reason, /PedidoController\.php/);
    assert.match(first.json.reason, /artisan test|pest|phpunit/);

    // solo una vez por turno: no entra en bucle
    assert.equal(stop().json, null);

    // nuevo turno: se edita y se ejecutan pruebas después: no bloquea
    turn();
    tool('Write', { file_path: p(dir, 'app/Models/Pedido.php') });
    tool('Bash', { command: 'php artisan test' });
    assert.equal(stop().json, null);

    // editar de nuevo después de las pruebas vuelve a exigirlas; stop_hook_active nunca bloquea
    turn();
    tool('Bash', { command: 'php artisan test' });
    tool('Edit', { file_path: p(dir, 'app/Models/Pedido.php') });
    assert.equal(stop({ stop_hook_active: true }).json, null);
    assert.equal(stop().json.decision, 'block');

    // documentación y configuración no cuentan como código
    turn();
    tool('Edit', { file_path: p(dir, 'README.md') });
    tool('Write', { file_path: p(dir, '.claude/orchestrator/orchestrator.config.json') });
    assert.equal(stop().json, null);

    // los subagentes no pasan por la puerta
    turn();
    tool('Edit', { file_path: p(dir, 'app/Models/Pedido.php') });
    assert.equal(runHook(dir, 'gate', { hook_event_name: 'SubagentStop', session_id: 's' }).json, null);
  } finally {
    cleanup(dir);
  }
});

test('la puerta se puede desactivar o ampliar por configuración', () => {
  const dir = tmpProject();
  try {
    cli(['install', dir]);
    const run = () => {
      runHook(dir, 'route', { session_id: 's', prompt: 'agrega paginación al listado de pedidos' });
      runHook(dir, 'guard', { session_id: 's', cwd: dir, tool_name: 'Edit', tool_input: { file_path: p(dir, 'app/Models/Pedido.php') } });
      return runHook(dir, 'gate', { hook_event_name: 'Stop', session_id: 's' }).json;
    };
    const cfg = cfgOf(dir);
    cfg.completion.requireTests = false;
    fs.writeFileSync(cfgFile(dir), JSON.stringify(cfg));
    assert.equal(run(), null);
  } finally {
    cleanup(dir);
  }
});

test('el hook Stop de la puerta se instala, se registra y se desinstala limpio', () => {
  const dir = tmpProject();
  try {
    cli(['install', dir]);
    assert.ok(fs.existsSync(p(dir, '.claude/orchestrator/hooks/gate.mjs')));
    assert.ok(fs.existsSync(p(dir, '.claude/orchestrator/lib/completion.mjs')));
    assert.match(JSON.stringify(readJ(p(dir, '.claude/settings.json')).hooks.Stop), /gate\.mjs/);
    assert.equal(cli(['doctor', dir]).status, 0);
    cli(['uninstall', dir]);
    assert.ok(!fs.existsSync(p(dir, '.claude')));
  } finally {
    cleanup(dir);
  }
});

test('perfiles: ahorro, equilibrado y calidad ajustan modelos, esfuerzo, límites y ruta', () => {
  const dir = tmpProject();
  try {
    cli(['install', dir]);
    assert.equal(cfgOf(dir).profile, 'equilibrado');
    assert.match(read(p(dir, '.claude/agents/architect.md')), /^model: opus$/m);

    let r = cli(['profile', 'set', 'ahorro', '-t', dir]);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /sonnet/);
    assert.match(read(p(dir, '.claude/agents/architect.md')), /^model: sonnet$/m);
    assert.match(read(p(dir, '.claude/agents/architect.md')), /^effort: medium$/m);
    assert.equal(cfgOf(dir).limits.maxSubagentsPerTurn, 4);

    r = cli(['profile', 'set', 'calidad', '-t', dir]);
    assert.equal(r.status, 0, r.stderr);
    const cfg = cfgOf(dir);
    assert.equal(cfg.profile, 'calidad');
    assert.equal(cfg.routing.planStandard, true);
    assert.match(read(p(dir, '.claude/agents/reviewer.md')), /^model: opus$/m);
    assert.match(read(p(dir, '.claude/agents/explorer.md')), /^model: sonnet$/m);
    assert.match(read(p(dir, '.claude/agents/architect.md')), /^effort: xhigh$/m);
    assert.match(read(p(dir, '.claude/agents/developer.md')), /^effort: high$/m);

    // volver a equilibrado restaura todo, sin dejar restos de calidad
    cli(['profile', 'set', 'equilibrado', '-t', dir]);
    const back = cfgOf(dir);
    assert.equal(back.routing.planStandard, false);
    assert.equal(back.effort.developer, undefined);
    assert.equal(back.models.agents.reviewer, 'balanced');
    assert.match(read(p(dir, '.claude/agents/explorer.md')), /^model: haiku$/m);
    assert.match(cli(['profile', '-t', dir]).stdout, /\* equilibrado/);
  } finally {
    cleanup(dir);
  }
});

test('perfil: --session-model, --profile en install, errores y respeta agentes de paquetes', () => {
  const dir = tmpProject();
  try {
    assert.equal(cli(['install', dir, '--profile', 'calidad', '--with', 'framework-migrator']).status, 0);
    assert.equal(cfgOf(dir).profile, 'calidad');
    cli(['models', 'set', 'framework-migrator', 'opus', '-t', dir]);
    cli(['profile', 'set', 'ahorro', '-t', dir, '--session-model', 'sonnet']);
    assert.equal(readJ(p(dir, '.claude/settings.json')).model, 'sonnet');
    assert.equal(cfgOf(dir).models.agents['framework-migrator'], 'opus', 'el perfil no pisa agentes de paquetes');
    const bad = cli(['profile', 'set', 'loco', '-t', dir]);
    assert.notEqual(bad.status, 0);
    assert.match(bad.stderr, /Perfil desconocido/);
    assert.equal(cfgOf(dir).profile, 'ahorro');
  } finally {
    cleanup(dir);
  }
});

test('planStandard: en perfil calidad las tareas normales también pasan por architect', () => {
  const prompt = 'agrega un endpoint para exportar pedidos a CSV con filtros por fecha';
  const normal = classify(prompt);
  const quality = classify(prompt, { planStandard: true });
  assert.equal(normal.tier, 'standard');
  assert.ok(!normal.route.includes('architect'));
  assert.ok(quality.route.indexOf('architect') >= 0 && quality.route.indexOf('architect') < quality.route.indexOf('developer'));
  assert.deepEqual(classify('cambia el texto del botón en resources/js/Header.vue', { planStandard: true }).route, [], 'lo trivial sigue directo');
});
