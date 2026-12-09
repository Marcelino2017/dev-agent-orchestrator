import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { tmpProject, cleanup, cli, read, readJ, runHook } from './helpers.mjs';
import { validateRegistry, scaffoldPackage, listPackages } from '../src/lib/registry.mjs';

const p = (dir, rel) => path.join(dir, ...rel.split('/'));
const cfgOf = (dir) => readJ(p(dir, '.claude/orchestrator/orchestrator.config.json'));

test('el registro del repositorio es válido', () => {
  const r = validateRegistry();
  assert.deepEqual(r.errors, []);
  assert.ok(r.packages.length >= 2);
});

test('list muestra los paquetes y marca los instalados', () => {
  const dir = tmpProject();
  try {
    let r = cli(['list', '-t', dir]);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /framework-migrator\s+agent/);
    assert.match(r.stdout, /bugfix-orchestrator\s+orchestrator/);
    cli(['add', 'framework-migrator', '-t', dir]);
    r = cli(['list', '-t', dir, '--json']);
    const pkgs = JSON.parse(r.stdout);
    assert.equal(pkgs.find((x) => x.name === 'framework-migrator').installed, true);
    assert.equal(pkgs.find((x) => x.name === 'bugfix-orchestrator').installed, false);
  } finally {
    cleanup(dir);
  }
});

test('add instala el núcleo si falta y el paquete con su modelo; remove lo retira limpio', () => {
  const dir = tmpProject();
  try {
    let r = cli(['add', 'bugfix-orchestrator', 'framework-migrator', '-t', dir]);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /claude --agent bugfix-orchestrator/);
    assert.ok(fs.existsSync(p(dir, '.claude/agents/developer.md')), 'núcleo instalado');
    const fm = read(p(dir, '.claude/agents/framework-migrator.md'));
    assert.match(fm, /^model: sonnet$/m);
    assert.match(fm, /^effort: high$/m);
    assert.ok(fs.existsSync(p(dir, '.claude/skills/bug-triage/SKILL.md')));
    let cfg = cfgOf(dir);
    assert.deepEqual(cfg.packages.installed, ['bugfix-orchestrator', 'framework-migrator']);
    assert.ok(cfg.agents.main.includes('bugfix-orchestrator'));
    assert.equal(cli(['doctor', dir]).status, 0);

    // el agente principal del paquete no se anuncia como subagente delegable
    const ctx = runHook(dir, 'session-start', { session_id: 's', source: 'startup', cwd: dir }).stdout;
    assert.match(ctx, /framework-migrator\(sonnet\)/);
    assert.doesNotMatch(ctx, /bugfix-orchestrator\(/);

    // idempotente
    r = cli(['add', 'framework-migrator', '-t', dir]);
    assert.doesNotMatch(r.stdout, /Creado|Actualizado/);

    // el modelo del paquete se puede cambiar como cualquier otro agente
    assert.equal(cli(['models', 'set', 'framework-migrator', 'opus', '-t', dir]).status, 0);
    assert.match(read(p(dir, '.claude/agents/framework-migrator.md')), /^model: opus$/m);

    r = cli(['remove', 'framework-migrator', 'bugfix-orchestrator', '-t', dir]);
    assert.equal(r.status, 0, r.stderr);
    for (const f of ['.claude/agents/framework-migrator.md', '.claude/agents/bugfix-orchestrator.md', '.claude/skills/bug-triage']) assert.ok(!fs.existsSync(p(dir, f)), f);
    cfg = cfgOf(dir);
    assert.deepEqual(cfg.packages.installed, []);
    assert.equal(cfg.models.agents['framework-migrator'], undefined);
    assert.equal(cfg.effort['framework-migrator'], undefined);
    assert.deepEqual(cfg.agents.main, ['orchestrator']);
    assert.ok(fs.existsSync(p(dir, '.claude/agents/developer.md')), 'el núcleo sigue instalado');
  } finally {
    cleanup(dir);
  }
});

test('install --with añade paquetes y uninstall retira también sus archivos', () => {
  const dir = tmpProject();
  try {
    assert.equal(cli(['install', dir, '--with', 'framework-migrator']).status, 0);
    assert.ok(fs.existsSync(p(dir, '.claude/agents/framework-migrator.md')));
    assert.equal(cli(['uninstall', dir]).status, 0);
    assert.ok(!fs.existsSync(p(dir, '.claude')));
  } finally {
    cleanup(dir);
  }
});

test('conserva un agente del paquete editado por el usuario', () => {
  const dir = tmpProject();
  try {
    cli(['add', 'framework-migrator', '-t', dir]);
    fs.appendFileSync(p(dir, '.claude/agents/framework-migrator.md'), '\nRegla propia.\n');
    const r = cli(['remove', 'framework-migrator', '-t', dir]);
    assert.match(r.stdout, /framework-migrator\.md.*modificado por ti/);
    assert.ok(read(p(dir, '.claude/agents/framework-migrator.md')).includes('Regla propia.'));
  } finally {
    cleanup(dir);
  }
});

test('errores claros: paquete desconocido y remove de uno no instalado', () => {
  const dir = tmpProject();
  try {
    let r = cli(['add', 'no-existe', '-t', dir]);
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /Paquete desconocido/);
    assert.ok(!fs.existsSync(p(dir, '.claude')), 'no escribe nada si falla');
    cli(['install', dir]);
    r = cli(['remove', 'framework-migrator', '-t', dir]);
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /no está instalado/);
  } finally {
    cleanup(dir);
  }
});

test('validate detecta choques con el núcleo, nombres y manifiestos inválidos', () => {
  const reg = fs.mkdtempSync(path.join(os.tmpdir(), 'orch-reg-'));
  try {
    const put = (rel, text) => {
      fs.mkdirSync(path.dirname(p(reg, rel)), { recursive: true });
      fs.writeFileSync(p(reg, rel), text);
    };
    // choca con el agente "developer" del núcleo
    put('dup/agent-package.json', JSON.stringify({ name: 'dup', kind: 'agent', version: '1.0.0', description: 'x' }));
    put('dup/agents/developer.md', '---\nname: developer\ndescription: x\n---\n');
    // orquestador sin main, versión inválida y marcador desconocido
    put('bad-orch/agent-package.json', JSON.stringify({ name: 'bad-orch', kind: 'orchestrator', version: 'v1', description: 'x' }));
    put('bad-orch/agents/bad-orch.md', '---\nname: bad-orch\ndescription: x\nmodel: {{modelo}}\n---\n');
    // carpeta sin manifiesto
    fs.mkdirSync(p(reg, 'vacio'));
    const { errors } = validateRegistry(reg);
    const all = errors.join('\n');
    assert.match(all, /dup: agente "developer" ya existe en core/);
    assert.match(all, /bad-orch: un paquete "orchestrator" necesita "main"/);
    assert.match(all, /bad-orch: "version" debe ser semver/);
    assert.match(all, /marcadores desconocidos modelo/);
    assert.match(all, /vacio: falta agent-package.json/);
  } finally {
    cleanup(reg);
  }
});

test('new crea paquetes que pasan la validación', () => {
  const reg = fs.mkdtempSync(path.join(os.tmpdir(), 'orch-reg-'));
  try {
    for (const kind of ['agent', 'orchestrator', 'skills']) scaffoldPackage(`demo-${kind}`, kind, reg);
    assert.deepEqual(validateRegistry(reg).errors, []);
    assert.equal(listPackages(reg).length, 3);
    assert.throws(() => scaffoldPackage('developer', 'agent', reg), /núcleo/);
    assert.throws(() => scaffoldPackage('Mal_Nombre', 'agent', reg), /Nombre no válido/);
  } finally {
    cleanup(reg);
  }
});

test('los disparadores del paquete llegan al hook de clasificación; el usuario puede anularlos', () => {
  const dir = tmpProject();
  try {
    cli(['add', 'framework-migrator', '-t', dir]);
    const routing = readJ(p(dir, '.claude/orchestrator/routing.json'));
    assert.equal(routing.triggers['framework-migrator'].role, 'implement');
    const ask = (prompt) => (runHook(dir, 'route', { session_id: 's', prompt }).json?.hookSpecificOutput?.additionalContext ?? '');
    assert.match(ask('actualiza el proyecto a la versión 11 de laravel'), /framework-migrator \(por "a la version"\)/);
    assert.doesNotMatch(ask('agrega paginación al listado de pedidos'), /framework-migrator/);

    // anulación del usuario en orchestrator.config.json
    const cfgFile = p(dir, '.claude/orchestrator/orchestrator.config.json');
    const cfg = readJ(cfgFile);
    cfg.triggers = { 'framework-migrator': { keywords: [] }, developer: { keywords: ['pantalla'], role: 'implement' } };
    fs.writeFileSync(cfgFile, JSON.stringify(cfg));
    assert.doesNotMatch(ask('actualiza el proyecto a la versión 11 de laravel'), /framework-migrator/);

    cli(['remove', 'framework-migrator', '-t', dir]);
    assert.deepEqual(readJ(p(dir, '.claude/orchestrator/routing.json')).triggers, {});
  } finally {
    cleanup(dir);
  }
});

test('validate rechaza disparadores inválidos', () => {
  const reg = fs.mkdtempSync(path.join(os.tmpdir(), 'orch-reg-'));
  try {
    fs.mkdirSync(p(reg, 'trig/agents'), { recursive: true });
    fs.writeFileSync(p(reg, 'trig/agents/trig.md'), '---\nname: trig\ndescription: x\n---\n');
    fs.writeFileSync(p(reg, 'trig/agent-package.json'), JSON.stringify({ name: 'trig', kind: 'agent', version: '1.0.0', description: 'x', triggers: { trig: { keywords: ['(.*)'], role: 'siempre' }, otro: { keywords: ['ok'] } } }));
    const all = validateRegistry(reg).errors.join('\n');
    assert.match(all, /palabra clave no válida "\(\.\*\)"/);
    assert.match(all, /role" debe ser uno de/);
    assert.match(all, /"triggers" menciona "otro"/);
  } finally {
    cleanup(reg);
  }
});
