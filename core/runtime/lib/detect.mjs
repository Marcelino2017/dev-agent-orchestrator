// Detección de tecnologías del proyecto. Solo lee archivos pequeños de configuración
// (nunca .env reales) y cachea el resultado por firma de mtime/tamaño.
import fs from 'node:fs';
import path from 'node:path';

const MARKERS = [
  'composer.json', 'package.json', 'requirements.txt', 'pyproject.toml', 'Pipfile', 'manage.py',
  'Gemfile', 'build.gradle', 'build.gradle.kts', 'settings.gradle', 'settings.gradle.kts', 'pom.xml',
  'Cargo.toml', 'Dockerfile', 'docker-compose.yml', 'docker-compose.yaml', 'compose.yml', 'compose.yaml',
  '.env.example', 'pnpm-workspace.yaml', 'nx.json', 'turbo.json', 'lerna.json',
  'pnpm-lock.yaml', 'yarn.lock', 'package-lock.json', 'bun.lockb', 'bun.lock', 'artisan', 'gradlew', 'mvnw',
  'pubspec.yaml', 'app/build.gradle', 'app/build.gradle.kts'
];
const SKIP_DIRS = new Set(['node_modules', 'vendor', '.git', 'dist', 'build', 'target', '.next', '.nuxt', '__pycache__', '.venv', 'venv', 'storage', '.claude', 'coverage', '.gradle', '.dart_tool']);

const read = (dir, name) => {
  try {
    return fs.readFileSync(path.join(dir, name), 'utf8');
  } catch {
    return null;
  }
};
const exists = (dir, name) => fs.existsSync(path.join(dir, name));
const json = (text) => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

export function signature(dir) {
  const parts = [];
  for (const m of MARKERS) {
    try {
      const st = fs.statSync(path.join(dir, m));
      parts.push(`${m}:${st.size}:${Math.floor(st.mtimeMs)}`);
    } catch {
      /* no existe */
    }
  }
  return parts.join('|');
}

function packageManager(dir) {
  if (exists(dir, 'pnpm-lock.yaml')) return 'pnpm';
  if (exists(dir, 'yarn.lock')) return 'yarn';
  if (exists(dir, 'bun.lockb') || exists(dir, 'bun.lock')) return 'bun';
  return 'npm';
}

function countDockerfiles(dir, depth = 0) {
  let n = 0;
  let entries = [];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return 0;
  }
  for (const e of entries) {
    if (e.isFile() && /^Dockerfile(\..+)?$/.test(e.name)) n++;
    if (e.isDirectory() && depth < 2 && !SKIP_DIRS.has(e.name) && !e.name.startsWith('.')) {
      n += countDockerfiles(path.join(dir, e.name), depth + 1);
    }
  }
  return n;
}

/** Analiza el proyecto y devuelve stacks, comandos útiles y reglas de permiso sugeridas. */
export function detectProject(dir) {
  const stacks = new Set();
  const commands = {};
  const notes = [];
  const allow = new Set();

  const composer = json(read(dir, 'composer.json') || 'null');
  const pkg = json(read(dir, 'package.json') || 'null');
  const reqs = `${read(dir, 'requirements.txt') || ''}\n${read(dir, 'pyproject.toml') || ''}\n${read(dir, 'Pipfile') || ''}`.toLowerCase();
  const gemfile = (read(dir, 'Gemfile') || '').toLowerCase();
  // en Android el plugin suele declararse en el módulo app/, no en la raíz
  const gradle = ['build.gradle', 'build.gradle.kts', 'pom.xml', 'app/build.gradle', 'app/build.gradle.kts'].map((f) => read(dir, f) || '').join('\n').toLowerCase();
  const pubspec = read(dir, 'pubspec.yaml') || '';
  const cargo = read(dir, 'Cargo.toml') || '';
  const compose = ['docker-compose.yml', 'docker-compose.yaml', 'compose.yml', 'compose.yaml'].map((f) => read(dir, f) || '').join('\n').toLowerCase();
  const envExample = (read(dir, '.env.example') || '').toLowerCase();

  // PHP / Laravel
  if (composer) {
    stacks.add('php');
    const deps = { ...(composer.require || {}), ...(composer['require-dev'] || {}) };
    if (deps['laravel/framework'] || exists(dir, 'artisan')) {
      stacks.add('laravel');
      commands.test = deps['pestphp/pest'] ? './vendor/bin/pest' : 'php artisan test';
      if (deps['laravel/pint']) commands.lint = './vendor/bin/pint --test';
      allow.add('php artisan test');
      allow.add('./vendor/bin/pest');
      allow.add('./vendor/bin/phpunit');
      allow.add('./vendor/bin/pint');
      allow.add('composer test');
    } else if (deps['phpunit/phpunit']) {
      commands.test = './vendor/bin/phpunit';
      allow.add('./vendor/bin/phpunit');
    }
  }

  // Node / TypeScript / Vue / React
  if (pkg) {
    const deps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
    const pm = packageManager(dir);
    const scripts = pkg.scripts || {};
    stacks.add('node');
    if (deps.typescript || exists(dir, 'tsconfig.json')) stacks.add('typescript');
    if (deps.vue || deps.nuxt) stacks.add('vue');
    if (deps.react || deps.next) stacks.add('react');
    if (deps['@nestjs/core']) notes.push('NestJS');
    if (deps.next) notes.push('Next.js');
    if (deps.nuxt) notes.push('Nuxt');
    const run = (s) => (pm === 'npm' && s === 'test' ? 'npm test' : `${pm} run ${s}`);
    if (!commands.test && scripts.test) commands.test = run('test');
    if (!commands.lint && scripts.lint) commands.lint = run('lint');
    if (!commands.build && scripts.build) commands.build = run('build');
    for (const s of ['test', 'lint', 'build', 'typecheck']) {
      if (scripts[s]) {
        allow.add(run(s));
        if (pm === 'npm') allow.add(`npm run ${s}`);
      }
    }
    if (pkg.workspaces) stacks.add('monorepo');
  }

  // Python / Django
  if (reqs.trim() || exists(dir, 'manage.py')) {
    stacks.add('python');
    if (reqs.includes('django') || exists(dir, 'manage.py')) {
      stacks.add('django');
      commands.test = reqs.includes('pytest') ? 'pytest' : 'python manage.py test';
    } else if (reqs.includes('pytest')) commands.test = 'pytest';
    if (commands.test) allow.add(commands.test);
  }

  // Ruby / Rails
  if (gemfile) {
    stacks.add('ruby');
    if (gemfile.includes('rails')) {
      stacks.add('rails');
      commands.test = exists(dir, 'spec') ? 'bundle exec rspec' : 'bin/rails test';
      allow.add(commands.test);
    }
  }

  // JVM: Java / Kotlin / Spring / Android
  if (gradle.trim()) {
    stacks.add('jvm');
    if (gradle.includes('spring-boot') || gradle.includes('org.springframework')) stacks.add('spring');
    if (gradle.includes('kotlin')) stacks.add('kotlin');
    const android = /com\.android\.(application|library)|plugins\.android\.|^\s*android\s*\{/m.test(gradle) ||
      exists(dir, 'app/src/main/AndroidManifest.xml') || exists(dir, 'src/main/AndroidManifest.xml');
    if (android) stacks.add('android');
    const javaPlugin = /id\s*\(?\s*['"]java(-library)?['"]|apply plugin:\s*['"]java|^\s*java(-library)?\s*$/m.test(gradle);
    if (exists(dir, 'pom.xml') || javaPlugin || exists(dir, 'src/main/java') || exists(dir, 'app/src/main/java')) stacks.add('java');
    const maven = exists(dir, 'pom.xml') && !exists(dir, 'build.gradle') && !exists(dir, 'build.gradle.kts');
    const gw = maven ? (exists(dir, 'mvnw') ? './mvnw' : 'mvn') : exists(dir, 'gradlew') ? './gradlew' : 'gradle';
    commands.test = `${gw} test`;
    allow.add(commands.test);
    if (maven) allow.add(`${gw} verify`);
    else {
      allow.add(`${gw} build`);
      if (android) {
        commands.lint = `${gw} lint`;
        ['lint', 'assembleDebug', 'testDebugUnitTest'].forEach((t) => allow.add(`${gw} ${t}`));
      }
    }
  }

  // Flutter / Dart
  if (pubspec) {
    stacks.add('dart');
    const flutter = /^\s*flutter\s*:/m.test(pubspec) || /sdk:\s*flutter\b/.test(pubspec);
    if (flutter) stacks.add('flutter');
    const tool = flutter ? 'flutter' : 'dart';
    commands.test = `${tool} test`;
    commands.lint = `${tool} analyze`;
    [`${tool} test`, `${tool} analyze`, 'dart format', 'dart test', 'dart analyze'].forEach((c) => allow.add(c));
  }

  // Rust
  if (cargo) {
    stacks.add('rust');
    commands.test = 'cargo test';
    commands.lint = 'cargo clippy';
    ['cargo test', 'cargo check', 'cargo clippy', 'cargo fmt', 'cargo build'].forEach((c) => allow.add(c));
    if (/^\[workspace\]/m.test(cargo)) stacks.add('monorepo');
  }

  // Bases de datos (solo por configuración de ejemplo, nunca .env real)
  const dbText = `${compose}\n${envExample}\n${reqs}\n${gemfile}\n${gradle}\n${JSON.stringify(composer || {})}\n${JSON.stringify(pkg || {})}`.toLowerCase();
  if (/postgres|pgsql|psycopg|node-postgres|"pg"|\bpg\b/.test(dbText)) stacks.add('postgres');
  if (/mysql|mariadb|mysql2/.test(dbText)) stacks.add('mysql');

  // Infraestructura y organización
  if (exists(dir, 'Dockerfile') || compose.trim()) stacks.add('docker');
  if (exists(dir, '.git')) stacks.add('git');
  if (exists(dir, 'pnpm-workspace.yaml') || exists(dir, 'nx.json') || exists(dir, 'turbo.json') || exists(dir, 'lerna.json')) stacks.add('monorepo');
  if (countDockerfiles(dir) >= 2) stacks.add('microservices');

  return {
    stacks: [...stacks].sort(),
    commands,
    notes,
    allowRules: [...allow].flatMap((c) => [`Bash(${c})`, `Bash(${c} *)`]),
    signature: signature(dir),
    detectedAt: new Date().toISOString()
  };
}

/** Perfil cacheado: se recalcula solo si cambian los archivos marcadores. */
export function getProfile(dir, cacheFile) {
  const sig = signature(dir);
  try {
    const cached = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
    if (cached.signature === sig) return cached;
  } catch {
    /* sin caché */
  }
  const profile = detectProject(dir);
  try {
    fs.mkdirSync(path.dirname(cacheFile), { recursive: true });
    fs.writeFileSync(cacheFile, JSON.stringify(profile));
  } catch {
    /* best effort */
  }
  return profile;
}
