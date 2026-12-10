import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { tmpProject, cleanup, cli, read, readJ, runHook } from './helpers.mjs';
import { evaluateBash, evaluatePath, criticalFileReason } from '../core/runtime/lib/guard-rules.mjs';

const project = path.resolve('/work/proj');
const ctx = { project, cwd: project };
const at = (rel) => path.join(project, ...rel.split('/'));

test('archivos críticos: piden confirmación antes de escribirlos', () => {
  const critical = [
    '.env.example', 'package.json', 'composer.lock', 'requirements.txt', 'app/build.gradle.kts', 'gradle/libs.versions.toml', 'pubspec.yaml',
    '.github/workflows/ci.yml', '.gitlab-ci.yml', 'Jenkinsfile', 'Dockerfile', 'docker-compose.yml', 'infra/main.tf', 'k8s/deploy.yaml', 'scripts/deploy.sh',
    'database/migrations/2026_01_01_create_users.php', 'db/migrate/001_init.rb', 'app/migrations/0002_auto.py', 'prisma/schema.prisma',
    'app/Providers/AuthServiceProvider.php', 'src/auth/login.ts', 'app/Policies/PostPolicy.php', 'src/main/java/com/x/SecurityConfig.java',
    'config/app.php', 'config/routes.rb', 'myproj/settings.py', 'src/main/resources/application.yml', 'app/src/main/AndroidManifest.xml'
  ];
  for (const f of critical) {
    assert.ok(criticalFileReason(f), f);
    const v = evaluatePath('Edit', at(f), ctx);
    assert.equal(v.decision, 'ask', f);
    assert.match(v.reason, /qué cambias y por qué/);
  }
});

test('archivos normales, lecturas y documentos no piden confirmación', () => {
  for (const f of ['src/App.vue', 'app/Http/Controllers/PedidoController.php', 'lib/main.dart', 'docs/security.md', 'README.md', 'tests/Feature/AuthTest.php', 'src/components/AuthorCard.tsx']) {
    assert.equal(criticalFileReason(f), null, f);
    assert.equal(evaluatePath('Write', at(f), ctx).decision, null, f);
  }
  assert.equal(evaluatePath('Read', at('package.json'), ctx).decision, null);
});

test('archivos críticos: se puede desactivar o ampliar la lista', () => {
  assert.equal(evaluatePath('Edit', at('package.json'), { ...ctx, confirmCritical: false }).decision, null);
  assert.equal(evaluatePath('Edit', at('src/payments/charge.ts'), { ...ctx, criticalPaths: ['^src/payments/'] }).decision, 'ask');
});

test('bash: borrar o modificar datos y cambiar dependencias piden confirmación', () => {
  for (const c of [
    'psql -c "DELETE FROM users WHERE id = 3"', 'mysql -e "UPDATE users SET active = 0"', 'php artisan migrate:rollback', 'php artisan migrate:refresh',
    'bin/rails db:rollback', 'npx prisma migrate reset', 'npx prisma db push --force-reset', 'alembic downgrade -1', 'redis-cli flushall', 'dropdb app',
    'npm install lodash', 'npm i -D vitest', 'pnpm add zod', 'yarn add axios', 'composer require laravel/sanctum', 'pip install requests',
    'cargo add serde', 'go get github.com/x/y', 'flutter pub add http', 'dotnet add package Serilog'
  ]) {
    assert.equal(evaluateBash(c, ctx).decision, 'ask', c);
  }
  for (const c of ['npm install', 'npm ci', 'composer install', 'pip install -r requirements.txt', 'flutter pub get', 'mysql -e "UPDATE users SET active = 0 WHERE id = 1"', 'php artisan migrate']) {
    assert.equal(evaluateBash(c, ctx).decision, null, c);
  }
});

test('instalado: el guardián pregunta por archivos críticos y respeta confirmCriticalChanges', () => {
  const dir = tmpProject();
  try {
    cli(['install', dir]);
    const decision = () => {
      const r = runHook(dir, 'guard', { session_id: 's', cwd: dir, tool_name: 'Edit', tool_input: { file_path: path.join(dir, 'composer.json'), old_string: 'a', new_string: 'b' } }).json;
      return r && r.hookSpecificOutput.permissionDecision;
    };
    assert.equal(decision(), 'ask');
    const cfgFile = path.join(dir, '.claude', 'orchestrator', 'orchestrator.config.json');
    const cfg = readJ(cfgFile);
    cfg.guard.confirmCriticalChanges = false;
    fs.writeFileSync(cfgFile, JSON.stringify(cfg, null, 2));
    assert.equal(decision(), null);
    assert.match(read(path.join(dir, 'CLAUDE.md')), /Seguridad y consulta/);
  } finally {
    cleanup(dir);
  }
});
