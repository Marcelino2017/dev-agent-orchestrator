import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { tmpProject, cleanup, cli, read, readJ, ROOT } from './helpers.mjs';

const p = (dir, rel) => path.join(dir, ...rel.split('/'));

test('instala en un proyecto de ejemplo: agentes, skills del stack, hooks, CLAUDE.md', () => {
  const dir = tmpProject();
  try {
    const r = cli(['install', dir]);
    assert.equal(r.status, 0, r.stderr);
    for (const a of ['explorer', 'architect', 'developer', 'tester', 'reviewer', 'security-auditor', 'db-specialist', 'devops', 'doc-writer', 'orchestrator']) {
      assert.ok(fs.existsSync(p(dir, `.claude/agents/${a}.md`)), a);
    }
    // skills por detección: Laravel + Vue + Postgres + Docker + TS, y no Django/Rails/Rust
    for (const s of ['stack-laravel', 'stack-vue', 'stack-node-ts', 'db-postgres', 'infra-docker', 'orchestrate', 'token-economy']) assert.ok(fs.existsSync(p(dir, `.claude/skills/${s}/SKILL.md`)), s);
    for (const s of ['stack-django', 'stack-rails', 'stack-rust', 'stack-react']) assert.ok(!fs.existsSync(p(dir, `.claude/skills/${s}`)), s);
    const settings = readJ(p(dir, '.claude/settings.json'));
    assert.ok(Object.keys(settings.hooks).sort().join() === 'PreToolUse,SessionStart,Stop,SubagentStop,UserPromptSubmit');
    assert.equal(settings.env.CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH, '1');
    assert.equal(settings.attribution.commit, '');
    assert.ok(read(p(dir, 'CLAUDE.md')).includes('dev-agent-orchestrator:start'));
    assert.equal(cli(['doctor', dir]).status, 0);
  } finally {
    cleanup(dir);
  }
});

test('los agentes se renderizan con el modelo de la configuración', () => {
  const dir = tmpProject();
  try {
    cli(['install', dir]);
    assert.match(read(p(dir, '.claude/agents/architect.md')), /^model: opus$/m);
    assert.match(read(p(dir, '.claude/agents/architect.md')), /^effort: high$/m);
    assert.match(read(p(dir, '.claude/agents/explorer.md')), /^model: haiku$/m);
    assert.match(read(p(dir, '.claude/agents/developer.md')), /^model: sonnet$/m);
    assert.ok(!read(p(dir, '.claude/agents/developer.md')).includes('{{'));
  } finally {
    cleanup(dir);
  }
});

test('es idempotente: la segunda ejecución no cambia nada', () => {
  const dir = tmpProject();
  try {
    cli(['install', dir]);
    const snapshot = () => Object.fromEntries(fs.readdirSync(dir, { recursive: true }).filter((f) => fs.statSync(path.join(dir, f)).isFile() && !String(f).includes('state')).map((f) => [f, read(path.join(dir, f))]).filter(([f]) => !f.endsWith('.install-manifest.json')));
    const before = snapshot();
    const r = cli(['install', dir]);
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(snapshot(), before);
    assert.ok(!/Creado|Actualizado/.test(r.stdout), r.stdout);
  } finally {
    cleanup(dir);
  }
});

test('no sobrescribe archivos existentes sin autorización y respeta ediciones del usuario', () => {
  const dir = tmpProject();
  try {
    fs.mkdirSync(p(dir, '.claude/agents'), { recursive: true });
    fs.writeFileSync(p(dir, '.claude/agents/developer.md'), '---\nname: developer\ndescription: mío\n---\nmi agente\n');
    let r = cli(['install', dir]);
    assert.match(r.stdout, /developer\.md.*ya existía/);
    assert.ok(read(p(dir, '.claude/agents/developer.md')).includes('mi agente'));
    // con --force se reemplaza y se guarda copia
    r = cli(['install', dir, '--force']);
    assert.ok(read(p(dir, '.claude/agents/developer.md')).includes('model: sonnet'));
    assert.ok(read(p(dir, '.claude/agents/developer.md.bak')).includes('mi agente'));
    // el usuario edita un agente instalado: update lo conserva
    fs.appendFileSync(p(dir, '.claude/agents/tester.md'), '\nRegla propia.\n');
    r = cli(['update', dir]);
    assert.match(r.stdout, /tester\.md.*modificado por ti/);
    assert.ok(read(p(dir, '.claude/agents/tester.md')).includes('Regla propia.'));
  } finally {
    cleanup(dir);
  }
});

test('update conserva la configuración y añade claves nuevas', () => {
  const dir = tmpProject();
  try {
    cli(['install', dir]);
    const cfgFile = p(dir, '.claude/orchestrator/orchestrator.config.json');
    const cfg = readJ(cfgFile);
    cfg.limits.maxSubagentsPerTurn = 3;
    delete cfg.ledger;
    fs.writeFileSync(cfgFile, JSON.stringify(cfg, null, 2));
    cli(['update', dir]);
    const after = readJ(cfgFile);
    assert.equal(after.limits.maxSubagentsPerTurn, 3);
    assert.deepEqual(after.ledger, { enabled: true });
  } finally {
    cleanup(dir);
  }
});

test('conserva settings.json y CLAUDE.md previos; desinstala restaurándolos', () => {
  const dir = tmpProject();
  try {
    fs.mkdirSync(p(dir, '.claude'), { recursive: true });
    const settings = { model: 'opus', permissions: { allow: ['Bash(ls *)'] }, hooks: { Stop: [{ hooks: [{ type: 'command', command: 'echo usuario' }] }] } };
    fs.writeFileSync(p(dir, '.claude/settings.json'), JSON.stringify(settings, null, 2) + '\n');
    const md = '# Mi proyecto\n\nNotas del equipo.\n';
    fs.writeFileSync(p(dir, 'CLAUDE.md'), md);
    assert.equal(cli(['install', dir]).status, 0);
    const mid = readJ(p(dir, '.claude/settings.json'));
    assert.equal(mid.model, 'opus');
    assert.ok(mid.hooks.Stop.some((g) => g.hooks.some((h) => h.command === 'echo usuario')));
    const un = cli(['uninstall', dir]);
    assert.equal(un.status, 0, un.stderr);
    assert.deepEqual(readJ(p(dir, '.claude/settings.json')), settings);
    assert.equal(read(p(dir, 'CLAUDE.md')).trimEnd(), md.trimEnd());
    assert.ok(!fs.existsSync(p(dir, '.claude/orchestrator')));
    assert.ok(!fs.existsSync(p(dir, '.claude/agents')));
    assert.ok(!fs.existsSync(p(dir, '.claude/skills')));
  } finally {
    cleanup(dir);
  }
});

test('desinstalar un proyecto limpio no deja rastro en .claude ni CLAUDE.md', () => {
  const dir = tmpProject();
  try {
    cli(['install', dir]);
    assert.equal(cli(['uninstall', dir]).status, 0);
    assert.ok(!fs.existsSync(p(dir, '.claude')));
    assert.ok(!fs.existsSync(p(dir, 'CLAUDE.md')));
  } finally {
    cleanup(dir);
  }
});

test('activar / desactivar', () => {
  const dir = tmpProject();
  try {
    cli(['install', dir]);
    cli(['disable', dir]);
    assert.equal(readJ(p(dir, '.claude/orchestrator/orchestrator.config.json')).enabled, false);
    assert.ok(!fs.existsSync(p(dir, 'CLAUDE.md')) || !read(p(dir, 'CLAUDE.md')).includes('dev-agent-orchestrator:start'));
    cli(['enable', dir]);
    assert.equal(readJ(p(dir, '.claude/orchestrator/orchestrator.config.json')).enabled, true);
    assert.ok(read(p(dir, 'CLAUDE.md')).includes('dev-agent-orchestrator:start'));
  } finally {
    cleanup(dir);
  }
});

test('cambiar modelos y skills por configuración, sin tocar la arquitectura', () => {
  const dir = tmpProject();
  try {
    cli(['install', dir]);
    assert.equal(cli(['models', 'set', 'explorer', 'sonnet', '--target', dir]).status, 0);
    assert.match(read(p(dir, '.claude/agents/explorer.md')), /^model: sonnet$/m);
    assert.equal(cli(['models', 'set', 'premium', 'claude-opus-5-5', '--target', dir]).status, 0);
    assert.match(read(p(dir, '.claude/agents/architect.md')), /^model: claude-opus-5-5$/m);
    assert.notEqual(cli(['models', 'set', 'explorer', 'modelo-inventado', '--target', dir]).status, 0);
    assert.equal(cli(['skills', 'disable', 'stack-vue', '--target', dir]).status, 0);
    assert.ok(!fs.existsSync(p(dir, '.claude/skills/stack-vue')));
    assert.equal(cli(['skills', 'enable', 'stack-rust', '--target', dir]).status, 0);
    assert.ok(fs.existsSync(p(dir, '.claude/skills/stack-rust/SKILL.md')));
  } finally {
    cleanup(dir);
  }
});

test('rechaza destinos peligrosos: home, raíz y el propio repositorio', () => {
  assert.notEqual(cli(['install', os.homedir()]).status, 0);
  assert.notEqual(cli(['install', path.parse(os.homedir()).root]).status, 0);
  assert.notEqual(cli(['install', ROOT]).status, 0);
  assert.notEqual(cli(['install', '/ruta/que/no/existe']).status, 0);
});

test('--dry-run no escribe nada', () => {
  const dir = tmpProject();
  try {
    const r = cli(['install', dir, '--dry-run']);
    assert.equal(r.status, 0, r.stderr);
    assert.ok(!fs.existsSync(p(dir, '.claude')));
    assert.ok(!fs.existsSync(p(dir, 'CLAUDE.md')));
  } finally {
    cleanup(dir);
  }
});

test('no toca configuraciones globales del usuario', () => {
  const dir = tmpProject();
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'orch-home-'));
  try {
    const r = cli(['install', dir], { env: { ...process.env, HOME: fakeHome, USERPROFILE: fakeHome } });
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(fs.readdirSync(fakeHome, { recursive: true }), [], `HOME tocado: ${fs.readdirSync(fakeHome, { recursive: true }).join(", ")}`);
  } finally {
    cleanup(dir);
    cleanup(fakeHome);
  }
});
