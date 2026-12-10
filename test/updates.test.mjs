import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { compareVersions, latestFromTags, isStale, updateNotice, updateCommand } from '../core/runtime/lib/updates.mjs';
import { tmpProject, cleanup, cli, runHook, readJ } from './helpers.mjs';

test('compara versiones y elige la última etiqueta', () => {
  assert.equal(compareVersions('0.10.0', '0.9.3'), 1);
  assert.equal(compareVersions('v1.0.0', '1.0.0'), 0);
  assert.equal(compareVersions('0.2.0', '0.3.0'), -1);
  assert.equal(latestFromTags([{ name: 'v0.2.0' }, { name: 'v0.10.1' }, { name: 'beta' }, { name: 'v0.9.0' }]), '0.10.1');
  assert.equal(latestFromTags([{ name: 'experimento' }]), null);
});

test('caché diaria y texto del aviso', () => {
  const now = Date.now();
  assert.ok(isStale(null, 24, now));
  assert.ok(!isStale({ checkedAt: now - 3600e3 }, 24, now));
  assert.ok(isStale({ checkedAt: now - 25 * 3600e3 }, 24, now));
  assert.equal(updateNotice('0.3.0', '0.3.0', 'a/b'), null);
  assert.equal(updateNotice('0.4.0', '0.3.0', 'a/b'), null);
  const n = updateNotice('0.2.0', '0.3.0', 'a/b');
  assert.match(n, /0\.3\.0/);
  assert.ok(n.includes(updateCommand('a/b', '0.3.0')));
  assert.equal(updateCommand('a/b', '0.3.0'), 'npx -y github:a/b#v0.3.0 update');
});

test('el inicio de sesión avisa una vez al día de una versión nueva', () => {
  const dir = tmpProject();
  try {
    cli(['install', dir]);
    const state = path.join(dir, '.claude', 'orchestrator', 'state', 'update-check.json');
    fs.mkdirSync(path.dirname(state), { recursive: true });
    fs.writeFileSync(state, JSON.stringify({ checkedAt: Date.now(), latest: '99.0.0' }));
    const start = () => runHook(dir, 'session-start', { session_id: 's' }, { DEV_ORCH_OFFLINE: '' }).json.hookSpecificOutput.additionalContext;

    assert.match(start(), /versión nueva del orquestador: 99\.0\.0/);
    assert.doesNotMatch(start(), /versión nueva/); // ya avisado hoy
    assert.equal(readJ(state).notified.version, '99.0.0');

    // desactivado por configuración: no avisa
    fs.writeFileSync(state, JSON.stringify({ checkedAt: Date.now(), latest: '99.0.0' }));
    const cfgFile = path.join(dir, '.claude', 'orchestrator', 'orchestrator.config.json');
    const cfg = readJ(cfgFile);
    cfg.updates.check = false;
    fs.writeFileSync(cfgFile, JSON.stringify(cfg));
    assert.doesNotMatch(start(), /versión nueva/);
  } finally {
    cleanup(dir);
  }
});

test('check-update compara con la última etiqueta publicada', () => {
  const dir = tmpProject();
  try {
    cli(['install', dir]);
    const tags = path.join(dir, 'tags.json');
    fs.writeFileSync(tags, JSON.stringify([{ name: 'v0.0.1' }, { name: 'v99.1.0' }]));
    const r = cli(['check-update', dir, '--json'], { env: { ...process.env, DEV_ORCH_TAGS_FILE: tags } });
    const out = JSON.parse(r.stdout);
    assert.equal(out.latest, '99.1.0');
    assert.match(out.command, /#v99\.1\.0 update$/);

    fs.writeFileSync(tags, JSON.stringify([{ name: 'v0.0.1' }]));
    const same = cli(['check-update', dir], { env: { ...process.env, DEV_ORCH_TAGS_FILE: tags } });
    assert.match(same.stdout, /al día/);
    assert.equal(same.status, 0);
  } finally {
    cleanup(dir);
  }
});
