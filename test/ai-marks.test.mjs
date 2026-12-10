import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { findAiMark, addedText, messageOfCommand } from '../core/runtime/lib/ai-marks.mjs';
import { checkMessage } from '../core/runtime/lib/commit-rules.mjs';
import { tmpProject, cleanup, cli, runHook, readJ } from './helpers.mjs';

// Las marcas se arman por partes para que este archivo no contenga ninguna literal.
const CO = 'Co-Authored-' + 'By: Claude Sonnet <noreply@' + 'anthropic.com>';
const GEN = 'Generated ' + 'with Claude Code';
const LINK = 'https://claude' + '.com/claude-code';

test('detecta marcas de agua de IA en código y mensajes', () => {
  for (const s of [`// ${GEN}`, CO, '# Escrito ' + 'por ChatGPT', '/* creado ' + 'con la IA */', `see ${LINK}`, '// made ' + 'with Copilot']) {
    assert.ok(findAiMark(s, 'code'), s);
    assert.ok(findAiMark(s, 'message'), s);
  }
  assert.ok(findAiMark('feat: x\n\n\u{1F916} listo', 'message'));
  assert.equal(findAiMark('// estado \u{1F916} del bot', 'code'), null);
});

test('no bloquea menciones normales de herramientas de IA', () => {
  for (const s of ['integrar la API de OpenAI', 'const cursor = db.cursor()', '// made by Devin', 'respuesta generada por la API', 'cliente de Claude para resúmenes']) {
    assert.equal(findAiMark(s, 'code'), null, s);
  }
});

test('extrae el texto nuevo y el mensaje de commits y PR', () => {
  assert.equal(addedText('Edit', { new_string: 'a' }), 'a');
  assert.equal(addedText('MultiEdit', { edits: [{ new_string: 'a' }, { new_string: 'b' }] }), 'a\nb');
  assert.equal(messageOfCommand('npm test', () => ''), null);
  assert.match(messageOfCommand('git commit -F msg.txt', () => 'CUERPO'), /CUERPO/);
  assert.match(messageOfCommand('gh pr create --body-file pr.md', () => 'PR'), /PR$/);
});

test('el estándar de commits rechaza trailers de IA', () => {
  const msg = `docs(readme): aclarar instalación\n\nQué se hizo\n- Se aclara la instalación.\n\nPor qué\n- Había dudas al instalar.\n\nArchivos modificados\n- README.md: aclara la instalación con npx.\n\n${CO}\n`;
  const r = checkMessage(msg, { staged: ['README.md'] });
  assert.ok(r.errors.some((e) => /marcas de IA/.test(e)));
  assert.ok(checkMessage(msg.replace(CO, ''), { staged: ['README.md'] }).ok);
});

test('el guardián instalado bloquea marcas de IA y se puede desactivar', () => {
  const dir = tmpProject();
  try {
    cli(['install', dir]);
    const settings = readJ(path.join(dir, '.claude', 'settings.json'));
    assert.equal(settings.includeCoAuthoredBy, false);
    assert.equal(settings.attribution.commit, '');

    const guard = (tool_name, tool_input) => runHook(dir, 'guard', { session_id: 's', cwd: dir, tool_name, tool_input }).json;
    const decision = (j) => j && j.hookSpecificOutput.permissionDecision;
    const file = path.join(dir, 'src', 'x.js');

    assert.equal(decision(guard('Write', { file_path: file, content: `// ${GEN}\nexport const a = 1;\n` })), 'deny');
    assert.equal(decision(guard('Edit', { file_path: file, old_string: 'a', new_string: 'export const a = 1;' })), null);
    assert.equal(decision(guard('Bash', { command: `git commit -m "feat: x" -m "${CO}"` })), 'deny');
    fs.writeFileSync(path.join(dir, 'msg.txt'), `fix: y\n\n${CO}\n`);
    assert.equal(decision(guard('Bash', { command: 'git commit -F msg.txt' })), 'deny');
    assert.equal(decision(guard('Bash', { command: `gh pr create --title t --body "${GEN}"` })), 'deny');

    const cfgFile = path.join(dir, '.claude', 'orchestrator', 'orchestrator.config.json');
    const cfg = readJ(cfgFile);
    cfg.guard.blockAiMarks = false;
    fs.writeFileSync(cfgFile, JSON.stringify(cfg));
    assert.notEqual(decision(guard('Write', { file_path: file, content: `// ${GEN}\n` })), 'deny');
  } finally {
    cleanup(dir);
  }
});
