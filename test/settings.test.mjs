import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeSettings, unmergeSettings } from '../src/lib/settings.mjs';
import { applyBlock, removeBlock, hasBlock } from '../src/lib/claudemd.mjs';

const fragment = {
  hooks: { Stop: [{ hooks: [{ type: 'command', command: 'node', args: ['${CLAUDE_PROJECT_DIR}/.claude/orchestrator/hooks/ledger.mjs'] }] }] },
  permissions: { allow: ['Bash(a)'], deny: ['Read(./.env)'] },
  env: { X: '1' },
  attribution: { commit: '', pr: '' }
};

test('merge conserva lo del usuario y es idempotente', () => {
  const user = { model: 'opus', permissions: { allow: ['Bash(ls)'], deny: ['Read(./.env)'] }, env: { X: '9' }, hooks: { Stop: [{ hooks: [{ type: 'command', command: 'echo hi' }] }] } };
  const a = mergeSettings(user, fragment);
  assert.equal(a.settings.model, 'opus');
  assert.deepEqual(a.settings.permissions.allow, ['Bash(ls)', 'Bash(a)']);
  assert.equal(a.settings.env.X, '9'); // no se pisa
  assert.ok(a.conflicts.some((c) => c.includes('env.X')));
  assert.equal(a.settings.hooks.Stop.length, 2);
  const b = mergeSettings(a.settings, fragment, { prevRecord: a.record });
  assert.deepEqual(b.settings, a.settings);
});

test('unmerge restaura exactamente el estado original', () => {
  const user = { model: 'opus', permissions: { allow: ['Bash(ls)'], deny: ['Read(./.env)'] }, hooks: { Stop: [{ hooks: [{ type: 'command', command: 'echo hi' }] }] } };
  const a = mergeSettings(user, fragment, { scalars: { 'permissions.defaultMode': 'acceptEdits' } });
  assert.deepEqual(unmergeSettings(a.settings, a.record), user);
});

test('unmerge sobre un archivo creado por nosotros deja {}', () => {
  const a = mergeSettings({}, fragment, { scalars: { 'permissions.defaultMode': 'acceptEdits' } });
  assert.deepEqual(unmergeSettings(a.settings, a.record), {});
});

test('no pisa attribution ni defaultMode definidos por el usuario', () => {
  const user = { attribution: { commit: 'x' }, permissions: { defaultMode: 'default' } };
  const a = mergeSettings(user, fragment, { scalars: { 'permissions.defaultMode': 'acceptEdits' } });
  assert.equal(a.settings.attribution.commit, 'x');
  assert.equal(a.settings.permissions.defaultMode, 'default');
  assert.equal(a.settings.attribution.pr, '');
  assert.deepEqual(unmergeSettings(a.settings, a.record), user);
});

test('formas shell de hooks para Claude Code antiguo', () => {
  const a = mergeSettings({}, fragment, { shellHooks: true });
  const h = a.settings.hooks.Stop[0].hooks[0];
  assert.equal(h.args, undefined);
  assert.match(h.command, /^node ".*ledger\.mjs"$/);
});

test('bloque de CLAUDE.md: insertar, reemplazar y retirar', () => {
  const original = '# Proyecto\n\nReglas del equipo.\n';
  const withBlock = applyBlock(original, 'contenido v1');
  assert.ok(hasBlock(withBlock));
  assert.equal(applyBlock(withBlock, 'contenido v1'), withBlock);
  const v2 = applyBlock(withBlock, 'contenido v2');
  assert.ok(v2.includes('contenido v2') && !v2.includes('contenido v1'));
  assert.equal(removeBlock(v2).trimEnd(), original.trimEnd());
  assert.equal(removeBlock(applyBlock('', 'x')).trim(), '');
});

test('un escalar registrado se conserva en el registro al reinstalar sin la opción', async () => {
  const { mergeSettings, unmergeSettings } = await import('../src/lib/settings.mjs');
  const frag = { hooks: {}, permissions: {}, env: {}, attribution: {} };
  const a = mergeSettings({}, frag, { scalars: { model: 'sonnet' } });
  const b = mergeSettings(a.settings, frag, { prevRecord: a.record, scalars: {} });
  assert.equal(b.settings.model, 'sonnet');
  const out = unmergeSettings(b.settings, b.record);
  assert.equal(out.model, undefined);
});
