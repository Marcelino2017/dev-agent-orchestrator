import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { tmpProject, cleanup } from './helpers.mjs';
import { detectProject } from '../core/runtime/lib/detect.mjs';
import { isCodeFile, isTestCommand } from '../core/runtime/lib/completion.mjs';
import { effectiveSkills } from '../src/lib/sync.mjs';

function project(files) {
  const dir = tmpProject({ sample: false });
  for (const [rel, content] of Object.entries(files)) {
    const f = path.join(dir, ...rel.split('/'));
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, content);
  }
  return dir;
}

const skillsOf = (profile) => effectiveSkills({}, profile);

test('Android con Kotlin: stack, comandos de Gradle y skills', () => {
  const dir = project({
    'settings.gradle.kts': 'include(":app")\n',
    'build.gradle.kts': 'plugins {\n  alias(libs.plugins.android.application) apply false\n  alias(libs.plugins.kotlin.android) apply false\n}\n',
    'app/build.gradle.kts': 'plugins { id("com.android.application"); id("org.jetbrains.kotlin.android") }\nandroid {\n  namespace = "com.ejemplo.app"\n}\n',
    'app/src/main/AndroidManifest.xml': '<manifest />',
    gradlew: '#!/bin/sh\n'
  });
  try {
    const p = detectProject(dir);
    for (const s of ['android', 'kotlin', 'jvm']) assert.ok(p.stacks.includes(s), s);
    assert.ok(!p.stacks.includes('spring'));
    assert.equal(p.commands.test, './gradlew test');
    assert.equal(p.commands.lint, './gradlew lint');
    assert.ok(p.allowRules.includes('Bash(./gradlew testDebugUnitTest)'));
    const skills = skillsOf(p);
    assert.ok(skills.includes('stack-android') && skills.includes('stack-java'));
    assert.ok(!skills.includes('stack-spring-kotlin'), 'una app Android no recibe la skill de Spring');
  } finally {
    cleanup(dir);
  }
});

test('Java con Maven: usa el wrapper si existe', () => {
  const dir = project({ 'pom.xml': '<project><artifactId>demo</artifactId></project>', mvnw: '#!/bin/sh\n', 'src/main/java/App.java': 'class App {}' });
  try {
    const p = detectProject(dir);
    assert.ok(p.stacks.includes('java'));
    assert.ok(!p.stacks.includes('android'));
    assert.equal(p.commands.test, './mvnw test');
    assert.ok(skillsOf(p).includes('stack-java'));
  } finally {
    cleanup(dir);
  }
});

test('Java con Gradle y plugin java; Spring suma su skill', () => {
  const dir = project({ 'build.gradle': "plugins {\n  id 'java'\n  id 'org.springframework.boot' version '3.3.0'\n}\n" });
  try {
    const p = detectProject(dir);
    assert.ok(p.stacks.includes('java') && p.stacks.includes('spring'));
    assert.equal(p.commands.test, 'gradle test');
    const skills = skillsOf(p);
    assert.ok(skills.includes('stack-java') && skills.includes('stack-spring-kotlin'));
  } finally {
    cleanup(dir);
  }
});

test('Flutter: stack, comandos y skill; Dart puro usa dart test', () => {
  const flutter = project({ 'pubspec.yaml': 'name: app\ndependencies:\n  flutter:\n    sdk: flutter\n' });
  const dart = project({ 'pubspec.yaml': 'name: cli\nenvironment:\n  sdk: ^3.4.0\ndev_dependencies:\n  test: ^1.25.0\n' });
  try {
    const p = detectProject(flutter);
    assert.ok(p.stacks.includes('flutter') && p.stacks.includes('dart'));
    assert.equal(p.commands.test, 'flutter test');
    assert.equal(p.commands.lint, 'flutter analyze');
    assert.ok(skillsOf(p).includes('stack-flutter'));
    const d = detectProject(dart);
    assert.ok(d.stacks.includes('dart') && !d.stacks.includes('flutter'));
    assert.equal(d.commands.test, 'dart test');
  } finally {
    cleanup(flutter);
    cleanup(dart);
  }
});

test('Docker solo se detecta con Dockerfile o compose', () => {
  const sin = project({ 'pubspec.yaml': 'name: app\n' });
  const con = project({ 'pubspec.yaml': 'name: app\n', 'compose.yaml': 'services:\n  api:\n    image: x\n' });
  try {
    assert.ok(!detectProject(sin).stacks.includes('docker'));
    assert.ok(detectProject(con).stacks.includes('docker'));
  } finally {
    cleanup(sin);
    cleanup(con);
  }
});

test('la puerta de finalización reconoce las pruebas de Android, Java y Flutter', () => {
  for (const c of ['./gradlew test', './gradlew testDebugUnitTest', './gradlew :app:testDebugUnitTest', '.\\gradlew.bat test', './gradlew connectedDebugAndroidTest', './mvnw test', 'mvn -q verify', 'flutter test', 'flutter test test/widget_test.dart', 'dart test', 'fvm flutter test']) {
    assert.ok(isTestCommand(c), c);
  }
  for (const c of ['./gradlew assembleDebug', 'flutter run', 'flutter pub get', 'dart format .']) assert.ok(!isTestCommand(c), c);
  for (const f of ['app/src/main/java/com/x/MainActivity.kt', 'lib/main.dart', 'src/main/java/App.java']) assert.ok(isCodeFile(f), f);
  for (const f of ['lib/l10n/app_es.arb', 'gradle.properties', '.dart_tool/x.dart', 'app/build/generated/R.java']) assert.ok(!isCodeFile(f), f);
});
