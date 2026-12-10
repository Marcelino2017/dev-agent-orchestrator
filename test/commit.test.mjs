import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { tmpProject, cleanup, cli, read, readJ, runHook } from './helpers.mjs';
import { checkMessage, parseMessage, listedEntries } from '../core/runtime/lib/commit-rules.mjs';

const p = (dir, rel) => path.join(dir, ...rel.split('/'));

const FEAT = `feat(runs): mostrar la barra de avance de la carga sin parpadeo

Qué se hizo
La pantalla de detalle muestra una barra de avance con porcentaje y paso
en curso, y se actualiza en el lugar.

Por qué y qué problema resuelve
La vista parpadeaba cada 3 segundos porque se reemplazaba todo el bloque.

Cómo funciona
- El script compara la respuesta con el DOM y cambia solo lo que difiere.

Archivos modificados
- app/Queries/LoadRunProgress.php: present() devuelve el avance total.
- resources/js/runs-live.js: actualización en el lugar en vez de replaceWith.

Validaciones y pruebas
- Suite completa: 236 pruebas pasan.

Seguridad
- gitleaks sin hallazgos; no se añaden secretos.
`;

const FIX = `fix(pagos): evitar el doble cobro al reintentar

Qué se hizo
El reintento reutiliza la misma clave de idempotencia.

Por qué se modificó
Al fallar la red el cliente reenviaba el cobro y se creaban dos cargos.

Qué afecta
Solo el flujo de reintento del módulo de pagos; no cambia la API pública.

Archivos modificados
- app/Pagos/Reintento.php: reutiliza la clave de idempotencia del primer intento.

Validaciones y pruebas
- Prueba de regresión añadida; suite completa en verde.
`;

test('un feat completo cumple el estándar', () => {
  const r = checkMessage(FEAT);
  assert.deepEqual(r.errors, []);
  assert.equal(r.type, 'feat');
  assert.deepEqual(listedEntries(parseMessage(FEAT).sections.archivos).map((e) => e.path), ['app/Queries/LoadRunProgress.php', 'resources/js/runs-live.js']);
});

test('un fix exige causa, "Qué afecta" y archivos con su motivo', () => {
  assert.deepEqual(checkMessage(FIX).errors, []);
  const sinAfecta = FIX.replace(/Qué afecta\n.*\n\n/, '');
  assert.match(checkMessage(sinAfecta).errors.join('\n'), /Qué afecta/);
  const sinCausa = FIX.replace('Por qué se modificó', 'Contexto');
  assert.match(checkMessage(sinCausa).errors.join('\n'), /Por qué y qué problema resuelve/);
});

test('rechaza cabeceras, tipos, firmas y secciones faltantes', () => {
  const e = (m) => checkMessage(m).errors.join('\n');
  assert.match(e('arreglé cosas'), /tipo\(alcance\): resumen/);
  assert.match(e('Fix: algo'), /no válido/);
  assert.match(e(FEAT.replace('sin parpadeo', 'sin parpadeo.')), /punto final|terminar en punto/);
  assert.match(e(`feat(x): ${'a'.repeat(80)}\n\nQué se hizo\nalgo largo aquí`), /máximo 72/);
  assert.match(e(FEAT + '\nCo-Authored-By: Alguien <a@b.c>\n'), /firmas/);
  assert.match(e(FEAT.replace(/Seguridad\n.*\n/, '')), /Seguridad/);
  assert.match(e('docs(x): actualizar la guía\n\nQué se hizo\nSe reescribe la guía.'), /Por qué/);
});

test('los tipos menores solo exigen qué, por qué y archivos', () => {
  const docs = `docs(guia): aclarar la instalación

Qué se hizo
Se reescribe el apartado de instalación.

Por qué
Los pasos anteriores no funcionaban en Windows.

Archivos modificados
- docs/instalacion.md: pasos nuevos para Windows.
`;
  assert.deepEqual(checkMessage(docs).errors, []);
});

test('coincidencia con los archivos planeados y avisos', () => {
  const ok = checkMessage(FEAT, { staged: ['app/Queries/LoadRunProgress.php', 'resources/js/runs-live.js'], mode: 'planned' });
  assert.deepEqual(ok.errors, []);
  const falta = checkMessage(FEAT, { staged: ['app/Queries/LoadRunProgress.php', 'resources/js/runs-live.js', 'resources/css/blade.css'], mode: 'planned' });
  assert.match(falta.errors.join('\n'), /resources\/css\/blade\.css/);
  const sobra = checkMessage(FEAT, { staged: ['app/Queries/LoadRunProgress.php'], mode: 'planned' });
  assert.deepEqual(sobra.errors, []);
  assert.match(sobra.warnings.join('\n'), /runs-live\.js/);
  const muchos = checkMessage(FEAT, { staged: Array.from({ length: 20 }, (_, i) => `f${i}.php`), mode: 'planned' });
  assert.match(muchos.warnings.join('\n'), /varias tareas/);
  const sinNota = checkMessage(FEAT.replace(': present() devuelve el avance total.', ''), { staged: null });
  assert.match(sinNota.warnings.join('\n'), /no explica/);
});

test('el núcleo instala la skill, el validador y pide confirmación en git commit', () => {
  const dir = tmpProject();
  try {
    assert.equal(cli(['install', dir]).status, 0);
    const skill = read(p(dir, '.claude/skills/commit-standard/SKILL.md'));
    assert.match(skill, /^name: commit-standard$/m);
    assert.match(skill, /no ejecutes `git add` ni `git commit` hasta que el usuario apruebe/);
    assert.match(skill, /Mostrar al usuario y esperar aprobación/);
    assert.ok(fs.existsSync(p(dir, '.claude/orchestrator/bin/commit-check.mjs')));
    assert.ok(fs.existsSync(p(dir, '.claude/orchestrator/lib/commit-rules.mjs')));
    const settings = readJ(p(dir, '.claude/settings.json'));
    assert.ok(settings.permissions.ask.includes('Bash(git commit *)'));
    assert.ok(settings.permissions.allow.includes('Bash(node .claude/orchestrator/bin/commit-check.mjs *)'));
    assert.match(read(p(dir, 'CLAUDE.md')), /no ejecutes `git add` ni `git commit` hasta que los apruebe/);
    assert.equal(cli(['doctor', dir]).status, 0);
    cli(['uninstall', dir]);
    assert.ok(!fs.existsSync(p(dir, '.claude')));
  } finally {
    cleanup(dir);
  }
});

test('commit-check: --files no toca git y --staged compara con lo preparado', () => {
  const dir = tmpProject();
  try {
    cli(['install', dir]);
    const git = (...a) => spawnSync('git', a, { cwd: dir, encoding: 'utf8' });
    git('init', '-q');
    fs.mkdirSync(p(dir, 'app/Queries'), { recursive: true });
    fs.mkdirSync(p(dir, 'resources/js'), { recursive: true });
    fs.writeFileSync(p(dir, 'app/Queries/LoadRunProgress.php'), '<?php\n');
    fs.writeFileSync(p(dir, 'resources/js/runs-live.js'), 'x\n');
    const msg = p(dir, '.claude/orchestrator/state/commit-msg.txt');
    fs.mkdirSync(path.dirname(msg), { recursive: true });
    fs.writeFileSync(msg, FEAT);
    const script = p(dir, '.claude/orchestrator/bin/commit-check.mjs');
    const check = (...args) => spawnSync(process.execPath, [script, msg, ...args], { encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: dir } });

    // antes de aprobar: se valida contra la lista planeada y NADA queda preparado
    const planned = check('--files', 'app/Queries/LoadRunProgress.php', 'resources/js/runs-live.js');
    assert.equal(planned.status, 0, planned.stdout);
    assert.equal(git('diff', '--cached', '--name-only').stdout.trim(), '');
    assert.equal(check('--files', 'app/Queries/LoadRunProgress.php', 'otro.php').status, 1);

    // sin nada preparado, --staged falla; tras el git add aprobado, pasa
    assert.equal(check('--staged').status, 1);
    git('add', 'app/Queries/LoadRunProgress.php', 'resources/js/runs-live.js');
    assert.equal(check('--staged').status, 0);
    git('add', '.claude/orchestrator/orchestrator.config.json');
    const extra = check('--staged');
    assert.equal(extra.status, 1);
    assert.match(extra.stdout, /orchestrator\.config\.json/);
    assert.equal(spawnSync(process.execPath, [script], { encoding: 'utf8' }).status, 2);
  } finally {
    cleanup(dir);
  }
});

test('los commits van por el agente committer barato, sin la ruta de desarrollo', async () => {
  const { classify } = await import('../core/runtime/lib/classify.mjs');
  for (const prompt of ['haz el commit', 'haz commit de los cambios del endpoint de pagos', 'guarda los cambios', 'commitea todo', 'prepara los commits por tarea', 'commit por tareas']) {
    const r = classify(prompt);
    assert.deepEqual(r.route, ['committer'], prompt);
    assert.ok(r.commitOnly && r.flags.includes('commit'), prompt);
  }
  // tarea de desarrollo + commit: la ruta normal y el commit al final
  const mixto = classify('agrega un endpoint para exportar pedidos a CSV con filtros y haz commit');
  assert.ok(mixto.route.includes('developer') && mixto.route.at(-1) === 'committer');
  assert.ok(!mixto.commitOnly);
  // "commit" como sustantivo, preguntas y operaciones peligrosas no son un pedido de commit
  for (const prompt of ['arregla el bug del commit de la cola', '¿cómo hago un commit?', 'explica qué es un commit', 'revierte el último commit', 'haz commit y push']) {
    const r = classify(prompt);
    assert.ok(!r.commitOnly && !r.route.includes('committer'), prompt);
  }
  // sin el agente: lo hace el hilo principal directamente, sin subagentes
  const sin = classify('haz el commit', { disabledAgents: ['committer'] });
  assert.equal(sin.tier, 'trivial');
  assert.deepEqual(sin.route, []);
});

test('el hook de ruta no es autónomo para commits: exige aprobación y nombra el modelo del committer', () => {
  const dir = tmpProject();
  try {
    cli(['install', dir]);
    const ask = (prompt) => (runHook(dir, 'route', { session_id: 's', prompt }).json?.hookSpecificOutput?.additionalContext ?? '');
    const solo = ask('haz el commit');
    assert.match(solo, /Clasificación: commit/);
    assert.match(solo, /subagente committer \(modelo haiku\)/);
    assert.match(solo, /NO ejecutes git add ni git commit hasta que los apruebe/);
    assert.doesNotMatch(solo, /sin pedir confirmación/);
    const mixto = ask('agrega paginación al listado de pedidos y haz commit');
    assert.match(mixto, /explorer → developer.* → committer/);
    assert.match(mixto, /no ejecutes git add ni git commit hasta que el usuario apruebe/);
  } finally {
    cleanup(dir);
  }
});

test('modelo barato también sin delegar: la skill y el agente siguen al nivel de committer', () => {
  const dir = tmpProject();
  try {
    cli(['install', dir]);
    const skillModel = () => /^model: (\S+)$/m.exec(read(p(dir, '.claude/skills/commit-standard/SKILL.md')))[1];
    const agentModel = () => /^model: (\S+)$/m.exec(read(p(dir, '.claude/agents/committer.md')))[1];
    assert.equal(skillModel(), 'haiku');
    assert.equal(agentModel(), 'haiku');
    assert.ok(!read(p(dir, '.claude/skills/commit-standard/SKILL.md')).includes('{{'));
    assert.match(read(p(dir, '.claude/skills/commit-standard/SKILL.md')), /nunca opus/);
    // el perfil de calidad sube economy a sonnet y la skill lo sigue
    cli(['profile', 'set', 'calidad', '-t', dir]);
    assert.equal(skillModel(), 'sonnet');
    assert.equal(agentModel(), 'sonnet');
    // y se puede fijar a mano
    cli(['models', 'set', 'committer', 'haiku', '-t', dir]);
    assert.equal(skillModel(), 'haiku');
    // el agente es de solo lectura para git y el orquestador puede delegarle
    const agent = read(p(dir, '.claude/agents/committer.md'));
    assert.match(agent, /Prohibido `git add`, `commit`, `push`/);
    assert.match(read(p(dir, '.claude/agents/orchestrator.md')), /Agent\([^)]*committer/);
    assert.match(readJ(p(dir, '.claude/orchestrator/orchestrator.config.json')).models.agents.committer, /haiku|economy/);
  } finally {
    cleanup(dir);
  }
});
