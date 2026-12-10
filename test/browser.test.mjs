import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { classify } from '../core/runtime/lib/classify.mjs';
import { tmpProject, cleanup, cli, runHook, read, readJ } from './helpers.mjs';

test('detecta pruebas y consultas en el navegador', () => {
  for (const p of ['pruébalo en el navegador', 'valida el login en localhost:3000', 'haz una prueba e2e del checkout', 'busca desodorante en www.farmatodo.com.co', '¿puedes probarlo en el navegador?']) {
    const r = classify(p);
    assert.equal(r.browserOnly, true, p);
    assert.deepEqual(r.route, ['browser-tester'], p);
  }
});

test('una tarea de desarrollo valida al final en el navegador', () => {
  const r = classify('agrega paginación al listado de pedidos y pruébalo en el navegador', { hasTestCommand: true });
  assert.ok(!r.browserOnly);
  assert.ok(r.flags.includes('browser'));
  assert.deepEqual(r.route.slice(-2), ['tester', 'browser-tester']);
  const c = classify('pruébalo en el navegador y haz commit');
  assert.deepEqual(c.route, ['browser-tester', 'committer']);
});

test('preguntas y tareas sin navegador no lo activan', () => {
  for (const p of ['¿qué modelo uso para manejar el navegador?', 'que navegador recomiendas', 'agrega un botón de exportar', 'crea la pantalla de login']) {
    assert.ok(!classify(p).route.includes('browser-tester'), p);
  }
  const off = classify('pruébalo en el navegador', { disabledAgents: ['browser-tester'] });
  assert.equal(off.tier, 'trivial');
  assert.deepEqual(off.route, []);
});

test('instala el agente y la skill con modelo barato y el hook delega en él', () => {
  const dir = tmpProject();
  try {
    cli(['install', dir]);
    assert.match(read(path.join(dir, '.claude', 'agents', 'browser-tester.md')), /^model: haiku$/m);
    assert.match(read(path.join(dir, '.claude', 'skills', 'browser-testing', 'SKILL.md')), /^model: haiku$/m);

    const ctx = runHook(dir, 'route', { session_id: 's', prompt: 'valida el login en localhost:3000' }).json.hookSpecificOutput.additionalContext;
    assert.match(ctx, /Clasificación: navegador/);
    assert.match(ctx, /browser-tester \(modelo haiku\)/);
    assert.match(ctx, /ESCALAR, repite una vez con model: sonnet/);

    const mixed = runHook(dir, 'route', { session_id: 's', prompt: 'corrige el bug del formulario y valida en la pantalla' }).json.hookSpecificOutput.additionalContext;
    assert.match(mixed, /validar en el navegador/);

    // perfil calidad: el agente del navegador sube a sonnet
    cli(['profile', 'set', 'calidad', '-t', dir]);
    assert.match(read(path.join(dir, '.claude', 'agents', 'browser-tester.md')), /^model: sonnet$/m);
    const cfg = readJ(path.join(dir, '.claude', 'orchestrator', 'orchestrator.config.json'));
    assert.equal(cfg.browser.escalateTo, 'balanced');
    assert.ok(fs.existsSync(path.join(dir, '.claude', 'skills', 'browser-testing', 'SKILL.md')));
  } finally {
    cleanup(dir);
  }
});
