import fs from 'node:fs';
import path from 'node:path';
import { readJson, readText, assertSafeTarget, sha256 } from './lib/util.mjs';
import { REL } from './lib/sync.mjs';
import { HOOK_MARKER } from './lib/settings.mjs';
import { hasBlock } from './lib/claudemd.mjs';
import { looksLikeModel, resolveModel } from '../core/runtime/lib/models.mjs';
import { getPackage } from './lib/registry.mjs';

/** Diagnóstico del proyecto: devuelve [{level:'ok'|'warn'|'fail', msg}] */
export function doctor(targetDir, opts = {}) {
  const target = assertSafeTarget(targetDir, { allowSelf: opts.allowSelf });
  const out = [];
  const add = (level, msg) => out.push({ level, msg });
  const p = (rel) => path.join(target, ...rel.split('/'));

  const major = Number(process.versions.node.split('.')[0]);
  major >= 18 ? add('ok', `Node ${process.versions.node}`) : add('fail', `Node ${process.versions.node}: se requiere >= 18`);

  const manifest = readJson(p(REL.manifest), null);
  if (!manifest) {
    add('fail', 'No instalado: falta .claude/orchestrator/.install-manifest.json');
    return out;
  }
  add('ok', `Instalado (v${manifest.version}, actualizado ${manifest.updatedAt})`);

  let cfg = null;
  try {
    cfg = readJson(p(REL.config), null);
    cfg ? add('ok', cfg.enabled === false ? 'Configuración válida (orquestador DESACTIVADO)' : 'Configuración válida (activo)') : add('fail', 'Falta orchestrator.config.json');
  } catch (e) {
    add('fail', e.message);
  }

  let missing = 0;
  let modified = 0;
  for (const [rel, info] of Object.entries(manifest.files || {})) {
    const t = readText(p(rel));
    if (t === null) missing++;
    else if (sha256(t) !== info.sha256) modified++;
  }
  missing ? add('fail', `${missing} archivo(s) del orquestador faltan; ejecuta "update"`) : add('ok', 'Todos los archivos instalados están presentes');
  if (modified) add('warn', `${modified} archivo(s) modificados por ti (se conservarán en las actualizaciones)`);

  const settings = readJson(p(REL.settings), null);
  const text = JSON.stringify(settings || {}).replace(/\\\\/g, '/');
  const events = ['SessionStart', 'UserPromptSubmit', 'PreToolUse', 'Stop', 'SubagentStop'];
  const lacking = events.filter((e) => !(settings && settings.hooks && JSON.stringify(settings.hooks[e] || []).replace(/\\\\/g, '/').includes(HOOK_MARKER)));
  lacking.length ? add('fail', `Hooks sin registrar en settings.json: ${lacking.join(', ')}`) : add('ok', 'Hooks registrados en .claude/settings.json');
  if (text.includes('"commit":""') === false) add('warn', 'attribution.commit no está vacío: Claude Code podría añadir firmas en los commits');

  const md = readText(p(REL.claudeMd));
  if (cfg && cfg.enabled === false) add('ok', 'CLAUDE.md sin bloque (desactivado)');
  else md && hasBlock(md) ? add('ok', 'Bloque del orquestador presente en CLAUDE.md') : add('warn', 'Falta el bloque del orquestador en CLAUDE.md');

  if (cfg) {
    for (const a of Object.keys((cfg.models && cfg.models.agents) || {})) {
      const m = resolveModel(cfg, a);
      if (!looksLikeModel(m)) add('warn', `Modelo no reconocido para ${a}: "${m}" (usa sonnet/opus/haiku/fable/inherit o un ID completo)`);
    }
  }
  const pkgs = (cfg && cfg.packages && cfg.packages.installed) || [];
  const gone = pkgs.filter((n) => !getPackage(n));
  if (gone.length) add('warn', `Paquetes que ya no están en el registro: ${gone.join(', ')} (orchestrator remove <paquete>)`);
  else if (pkgs.length) add('ok', `Paquetes del registro: ${pkgs.join(', ')}`);
  if (fs.existsSync(p('.claude/orchestrator/state')) && !fs.existsSync(p('.claude/orchestrator/.gitignore'))) add('warn', 'Falta .claude/orchestrator/.gitignore');
  return out;
}
