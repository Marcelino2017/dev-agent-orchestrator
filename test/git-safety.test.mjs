import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { tmpProject, cleanup, cli, readJ, runHook } from './helpers.mjs';
import { evaluateBash, findSecret } from '../core/runtime/lib/guard-rules.mjs';
import { currentBranch } from '../core/runtime/lib/git-state.mjs';

const ctx = { project: path.resolve('/work/proj'), cwd: path.resolve('/work/proj') };
const git = (dir, ...args) => spawnSync('git', ['-c', 'user.name=Prueba', '-c', 'user.email=prueba@example.com', ...args], { cwd: dir, encoding: 'utf8' });

/** Proyecto instalado y versionado en git, en la rama indicada. */
function repo(branch = 'main') {
  const dir = tmpProject();
  cli(['install', dir]);
  git(dir, 'init', '-q', '-b', branch);
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'inicio');
  return dir;
}
const decision = (r) => r.json && r.json.hookSpecificOutput.permissionDecision;
const edit = (dir, session, file = 'app/x.php') =>
  runHook(dir, 'guard', { session_id: session, cwd: dir, tool_name: 'Edit', tool_input: { file_path: path.join(dir, file), old_string: 'a', new_string: 'b' } });

test('bash: descartar cambios, merge, rebase y producción piden confirmación', () => {
  for (const c of ['git checkout -- src/a.js', 'git checkout .', 'git checkout -f main', 'git restore src/a.js', 'git switch -f dev', 'git merge feature', 'git rebase main', 'git commit --amend -m x', 'git cherry-pick abc123', 'php artisan migrate --env=production', 'RAILS_ENV=production bin/rails db:migrate', 'vercel deploy --prod']) {
    assert.equal(evaluateBash(c, ctx).decision, 'ask', c);
  }
  for (const c of ['git checkout -b nueva', 'git switch -c nueva', 'git restore --staged src/a.js', 'git merge --abort', 'git status', 'git stash']) {
    assert.equal(evaluateBash(c, ctx).decision, null, c);
  }
});

test('secretos: detecta claves y tokens reales, no texto normal', () => {
  const fake = (prefix, n) => prefix + 'A1b2C3d4E5'.repeat(Math.ceil(n / 10)).slice(0, n);
  for (const t of ['-----BEGIN RSA PRIVATE KEY-----', `const k = "${fake('AKIA', 16).toUpperCase()}"`, fake('ghp_', 36), fake('sk-ant-', 40), fake('xoxb-', 20), fake('sk_live_', 24)]) {
    assert.ok(findSecret(t), t);
  }
  for (const t of ['const apiKey = process.env.API_KEY;', 'sk-learn', 'token: ${{ secrets.GITHUB_TOKEN }}', 'PRIVATE KEY se guarda en el gestor']) assert.equal(findSecret(t), null, t);
});

test('rama protegida: pregunta una sola vez por sesión antes del primer cambio', () => {
  const dir = repo('main');
  try {
    assert.equal(currentBranch(dir), 'main');
    const first = edit(dir, 's1');
    assert.equal(decision(first), 'ask');
    assert.match(first.json.hookSpecificOutput.permissionDecisionReason, /rama protegida "main"/);
    assert.equal(decision(edit(dir, 's1')), null, 'la segunda vez en la misma sesión no pregunta');
    assert.equal(decision(edit(dir, 's2')), 'ask', 'una sesión nueva vuelve a preguntar');
    assert.equal(decision(edit(dir, 's3', '.claude/orchestrator/notas.md')), null, 'los archivos internos no cuentan');
  } finally {
    cleanup(dir);
  }
});

test('rama de trabajo o confirmOnProtectedBranch=false: no pregunta', () => {
  const dir = repo('feature/x');
  try {
    assert.equal(decision(edit(dir, 's1')), null);
    git(dir, 'switch', '-q', '-c', 'main');
    assert.equal(decision(edit(dir, 's1')), 'ask');
    const cfgFile = path.join(dir, '.claude', 'orchestrator', 'orchestrator.config.json');
    const cfg = readJ(cfgFile);
    cfg.git.confirmOnProtectedBranch = false;
    fs.writeFileSync(cfgFile, JSON.stringify(cfg, null, 2));
    assert.equal(decision(edit(dir, 's9')), null);
  } finally {
    cleanup(dir);
  }
});

test('route avisa de la rama protegida, los cambios sin guardar y el plan en tareas grandes', () => {
  const dir = repo('main');
  try {
    fs.writeFileSync(path.join(dir, 'pendiente.txt'), 'trabajo del usuario');
    const r = runHook(dir, 'route', { session_id: 's', cwd: dir, prompt: 'rediseña la arquitectura del módulo de pagos y migra la base de datos a otro esquema' });
    const ctxText = r.json.hookSpecificOutput.additionalContext;
    assert.match(ctxText, /rama protegida "main"/);
    assert.match(ctxText, /1 archivo\(s\) con cambios sin guardar/);
    assert.match(ctxText, /Clasificación: complex/);
    assert.match(ctxText, /espera la aprobación/);
    assert.ok(ctxText.length <= 900);
  } finally {
    cleanup(dir);
  }
});

test('session-start avisa si hay secretos versionados en git', () => {
  const dir = repo('main');
  try {
    fs.writeFileSync(path.join(dir, '.env'), 'APP_KEY=x');
    git(dir, 'add', '-f', '.env');
    git(dir, 'commit', '-q', '-m', 'env');
    const r = runHook(dir, 'session-start', { session_id: 's', cwd: dir, source: 'startup' });
    assert.match(r.json.hookSpecificOutput.additionalContext, /AVISO DE SEGURIDAD.*\.env/);
  } finally {
    cleanup(dir);
  }
});
