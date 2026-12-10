// Núcleo del instalador: install / update (misma operación, idempotente), uninstall y utilidades.
import fs from 'node:fs';
import path from 'node:path';
import { CORE, VERSION, stableStringify, sha256, toPosix, readText, readJson, writeText, writeJson, listFiles, pruneEmptyDirs, assertSafeTarget } from './util.mjs';
import { mergeSettings, unmergeSettings } from './settings.mjs';
import { applyBlock, removeBlock, hasBlock } from './claudemd.mjs';
import { detectProject } from '../../core/runtime/lib/detect.mjs';
import { resolveModel, resolveEffort, EFFORTS } from '../../core/runtime/lib/models.mjs';
import { deepMerge } from '../../core/runtime/lib/common.mjs';
import { getPackage, coreNames } from './registry.mjs';
import { applyProfile } from './profiles.mjs';

export const REL = {
  orch: '.claude/orchestrator',
  agents: '.claude/agents',
  skills: '.claude/skills',
  settings: '.claude/settings.json',
  manifest: '.claude/orchestrator/.install-manifest.json',
  config: '.claude/orchestrator/orchestrator.config.json',
  routing: '.claude/orchestrator/routing.json',
  profile: '.claude/orchestrator/state/project-profile.json',
  claudeMd: 'CLAUDE.md'
};

const abs = (target, rel) => path.join(target, ...rel.split('/'));

/** Resuelve {{model:agente}} en skills (p. ej. la skill de commits usa el modelo del agente committer). */
export function renderSkill(content, cfg) {
  return content.replace(/{{model:([a-z][a-z0-9-]*)}}/g, (_, agent) => resolveModel(cfg, agent));
}

export function renderAgent(template, name, cfg) {
  const model = resolveModel(cfg, name);
  let effort = resolveEffort(cfg, name);
  if (effort && !EFFORTS.has(effort)) effort = null;
  let out = template.replace(/\{\{model\}\}/g, model);
  out = effort ? out.replace(/\{\{effort\}\}/g, effort) : out.split('\n').filter((l) => !l.includes('{{effort}}')).join('\n');
  return out;
}

export function loadDefaults() {
  return readJson(path.join(CORE, 'defaults', 'orchestrator.config.json'));
}

export function skillCatalog() {
  return readJson(path.join(CORE, 'skills', 'skills.json'));
}

export function allSkillNames() {
  return fs.readdirSync(path.join(CORE, 'skills'), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort();
}

export function effectiveSkills(cfg, profile, { allSkills = false } = {}) {
  const cat = skillCatalog();
  const set = new Set(cat.core);
  if (allSkills) allSkillNames().forEach((s) => set.add(s));
  for (const stack of profile.stacks) (cat.stacks[stack] || []).forEach((s) => set.add(s));
  ((cfg.skills && cfg.skills.extra) || []).forEach((s) => set.add(s));
  const disabled = new Set((cfg.skills && cfg.skills.disabled) || []);
  return [...set].filter((s) => !disabled.has(s)).sort();
}

/** Calcula los archivos que debe tener el proyecto: relPath -> { content, kind } */
export function planFiles(cfg, profile, opts = {}) {
  const plan = new Map();
  const runtimeDir = path.join(CORE, 'runtime');
  for (const f of listFiles(runtimeDir)) {
    const rel = toPosix(path.relative(runtimeDir, f));
    const dest = rel === 'gitignore.template' ? `${REL.orch}/.gitignore` : `${REL.orch}/${rel}`;
    plan.set(dest, { content: fs.readFileSync(f, 'utf8'), kind: 'runtime' });
  }
  const disabledAgents = new Set((cfg.agents && cfg.agents.disabled) || []);
  const agentsDir = path.join(CORE, 'agents');
  for (const f of fs.readdirSync(agentsDir).filter((n) => n.endsWith('.md'))) {
    const name = f.replace(/\.md$/, '');
    if (disabledAgents.has(name)) continue;
    plan.set(`${REL.agents}/${f}`, { content: renderAgent(fs.readFileSync(path.join(agentsDir, f), 'utf8'), name, cfg), kind: 'agent' });
  }
  for (const skill of effectiveSkills(cfg, profile, opts)) {
    const dir = path.join(CORE, 'skills', skill);
    for (const f of listFiles(dir)) {
      plan.set(`${REL.skills}/${skill}/${toPosix(path.relative(dir, f))}`, { content: renderSkill(fs.readFileSync(f, 'utf8'), cfg), kind: 'skill' });
    }
  }
  // paquetes del registro (agentes, orquestadores, packs de skills)
  const disabledSkills = new Set((cfg.skills && cfg.skills.disabled) || []);
  const triggers = {};
  for (const name of installedPackages(cfg)) {
    const pkg = getPackage(name);
    if (!pkg) continue; // retirado del registro: sus archivos se eliminan como obsoletos
    for (const a of pkg.agents) {
      if (disabledAgents.has(a)) continue;
      if (pkg.triggers[a]) triggers[a] = { keywords: pkg.triggers[a].keywords, role: pkg.triggers[a].role || 'implement', package: name };
      plan.set(`${REL.agents}/${a}.md`, { content: renderAgent(fs.readFileSync(path.join(pkg.dir, 'agents', `${a}.md`), 'utf8'), a, cfg), kind: `package:${name}` });
    }
    for (const skill of pkg.skills) {
      if (disabledSkills.has(skill)) continue;
      const dir = path.join(pkg.dir, 'skills', skill);
      for (const f of listFiles(dir)) {
        plan.set(`${REL.skills}/${skill}/${toPosix(path.relative(dir, f))}`, { content: renderSkill(fs.readFileSync(f, 'utf8'), cfg), kind: `package:${name}` });
      }
    }
  }
  // disparadores de los paquetes: los lee el hook de clasificación (los del usuario van en cfg.triggers)
  plan.set(REL.routing, { content: JSON.stringify({ triggers }, null, 2) + '\n', kind: 'runtime' });
  return plan;
}

export const installedPackages = (cfg) => ((cfg.packages && cfg.packages.installed) || []).slice();

/**
 * Añade o retira paquetes del registro en la configuración (mutándola).
 * Registra el modelo/esfuerzo por defecto de sus agentes sin pisar valores del usuario.
 */
export function applyPackageChanges(cfg, { add = [], remove = [] } = {}) {
  cfg.packages = cfg.packages || {};
  cfg.models = cfg.models || {};
  cfg.models.agents = cfg.models.agents || {};
  cfg.effort = cfg.effort || {};
  cfg.agents = cfg.agents || {};
  const installed = new Set(installedPackages(cfg));
  const main = new Set(cfg.agents.main || ['orchestrator']);
  const changes = { added: [], removed: [] };

  for (const name of remove) {
    if (!installed.has(name)) throw new Error(`El paquete "${name}" no está instalado en este proyecto.`);
    const pkg = getPackage(name);
    installed.delete(name);
    for (const a of (pkg && pkg.agents) || []) {
      delete cfg.models.agents[a];
      delete cfg.effort[a];
      main.delete(a);
    }
    changes.removed.push(name);
  }

  const core = coreNames();
  for (const name of add) {
    const pkg = getPackage(name);
    if (!pkg) throw new Error(`Paquete desconocido: "${name}". Consulta los disponibles con "orchestrator list".`);
    if (installed.has(name)) continue;
    for (const a of pkg.agents) {
      if (core.agents.includes(a)) throw new Error(`El agente "${a}" de ${name} choca con un agente del núcleo.`);
      for (const other of installed) {
        const o = getPackage(other);
        if (o && o.agents.includes(a)) throw new Error(`El agente "${a}" de ${name} ya lo instala el paquete ${other}.`);
      }
    }
    installed.add(name);
    for (const a of pkg.agents) {
      if (cfg.models.agents[a] === undefined) cfg.models.agents[a] = pkg.models[a] || 'balanced';
      if (pkg.effort[a] && cfg.effort[a] === undefined) cfg.effort[a] = pkg.effort[a];
    }
    if (pkg.kind === 'orchestrator' && pkg.main) main.add(pkg.main);
    changes.added.push(name);
  }

  cfg.packages.installed = [...installed].sort();
  cfg.agents.main = [...main];
  return changes;
}

function backup(file) {
  try {
    fs.copyFileSync(file, `${file}.bak`);
  } catch {
    /* sin copia */
  }
}

/**
 * install/update idempotente.
 * @param {string} targetDir
 * @param {{force?:boolean, dry?:boolean, allSkills?:boolean, shellHooks?:boolean, noAutonomy?:boolean, sessionModel?:string, allowSelf?:boolean, requireInstalled?:boolean}} opts
 */
export function sync(targetDir, opts = {}) {
  const target = assertSafeTarget(targetDir, { allowSelf: opts.allowSelf });
  const dry = !!opts.dry;
  const manifestFile = abs(target, REL.manifest);
  const prevManifest = readJson(manifestFile, null);
  if (opts.requireInstalled && !prevManifest) throw new Error('El orquestador no está instalado en este proyecto. Usa "install".');

  const report = { target, mode: prevManifest ? 'update' : 'install', created: [], updated: [], unchanged: [], kept: [], removed: [], overwritten: [], conflicts: [], notes: [] };
  const W = (file, text) => {
    if (!dry) writeText(file, text);
  };

  // 1) configuración del usuario (se completa con claves nuevas, nunca se pisa)
  const defaults = loadDefaults();
  const cfgFile = abs(target, REL.config);
  const existingCfg = readJson(cfgFile, null);
  const cfg = existingCfg ? deepMerge(defaults, existingCfg) : defaults;
  if (opts.addPackages || opts.removePackages) {
    const ch = applyPackageChanges(cfg, { add: opts.addPackages || [], remove: opts.removePackages || [] });
    report.packagesAdded = ch.added;
    report.packagesRemoved = ch.removed;
  }
  if (opts.profile) {
    applyProfile(cfg, opts.profile, defaults);
    report.profile = opts.profile;
  }
  for (const name of installedPackages(cfg)) {
    if (!getPackage(name)) report.notes.push(`El paquete "${name}" ya no existe en el registro: sus archivos se retiran. Quítalo con "orchestrator remove ${name}".`);
  }
  if (!existingCfg) {
    W(cfgFile, JSON.stringify(cfg, null, 2) + '\n');
    report.created.push(REL.config);
  } else if (JSON.stringify(cfg) !== JSON.stringify(existingCfg)) {
    W(cfgFile, JSON.stringify(cfg, null, 2) + '\n');
    report.updated.push(`${REL.config} (claves nuevas añadidas)`);
  }

  // 2) detección de tecnologías
  const profile = detectProject(target);
  report.profile = profile;

  // 3) archivos
  const plan = planFiles(cfg, profile, opts);
  const prevFiles = (prevManifest && prevManifest.files) || {};
  const files = {};
  for (const [rel, { content, kind }] of plan) {
    const file = abs(target, rel);
    const existing = readText(file);
    const prev = prevFiles[rel];
    const hash = sha256(content);
    if (existing === null) {
      W(file, content);
      files[rel] = { sha256: hash, kind };
      report.created.push(rel);
    } else if (existing === content) {
      files[rel] = { sha256: hash, kind };
      report.unchanged.push(rel);
    } else if (prev && sha256(existing) === prev.sha256) {
      W(file, content);
      files[rel] = { sha256: hash, kind };
      report.updated.push(rel);
    } else if (opts.force) {
      if (!dry) backup(file);
      W(file, content);
      files[rel] = { sha256: hash, kind };
      report.overwritten.push(`${rel} (copia en ${rel}.bak)`);
    } else {
      report.kept.push(`${rel} ${prev ? '(modificado por ti; usa --force para reemplazarlo)' : '(ya existía y no es del orquestador; usa --force para reemplazarlo)'}`);
      if (prev) files[rel] = prev;
    }
  }
  // archivos que ya no corresponden (skill/agente desactivado, stack retirado)
  for (const [rel, prev] of Object.entries(prevFiles)) {
    if (plan.has(rel)) continue;
    const file = abs(target, rel);
    const existing = readText(file);
    if (existing === null) continue;
    if (sha256(existing) === prev.sha256 || opts.force) {
      if (!dry) {
        fs.rmSync(file, { force: true });
        pruneEmptyDirs(path.dirname(file), abs(target, '.claude'));
      }
      report.removed.push(rel);
    } else {
      report.kept.push(`${rel} (obsoleto pero modificado por ti)`);
      files[rel] = prev;
    }
  }

  // 4) settings.json (fusión no destructiva)
  const settingsFile = abs(target, REL.settings);
  const existingSettings = readJson(settingsFile, null);
  const fragment = readJson(path.join(CORE, 'settings.fragment.json'));
  const scalars = {};
  if (!opts.noAutonomy && (cfg.autonomy && cfg.autonomy.level) !== 'guided') scalars['permissions.defaultMode'] = 'acceptEdits';
  if (opts.sessionModel) scalars.model = opts.sessionModel;
  // sin firmas de IA en commits y PR: attribution.commit/pr = "" (fragmento) y la clave antigua
  if ((cfg.guard || {}).blockAiMarks !== false) scalars.includeCoAuthoredBy = false;
  const merged = mergeSettings(existingSettings || {}, fragment, {
    prevRecord: prevManifest && prevManifest.settings,
    scalars,
    extraAllow: profile.allowRules,
    shellHooks: !!opts.shellHooks
  });
  if (stableStringify(merged.settings) !== stableStringify(existingSettings || {})) {
    W(settingsFile, JSON.stringify(merged.settings, null, 2) + '\n');
    report.updated.push(`${REL.settings} (fusión no destructiva)`);
  } else report.unchanged.push(REL.settings);
  report.conflicts.push(...merged.conflicts);

  // 5) CLAUDE.md (bloque entre marcadores)
  const mdFile = abs(target, REL.claudeMd);
  const mdText = readText(mdFile);
  const block = fs.readFileSync(path.join(CORE, 'claude-md', 'block.md'), 'utf8');
  let claudeMdCreated = prevManifest ? !!(prevManifest.claudeMd && prevManifest.claudeMd.created) : mdText === null;
  if (cfg.enabled !== false) {
    const next = applyBlock(mdText || '', block);
    if (next !== mdText) {
      W(mdFile, next);
      (mdText === null ? report.created : report.updated).push(`${REL.claudeMd} (bloque del orquestador)`);
    } else report.unchanged.push(REL.claudeMd);
  } else report.notes.push('Orquestador desactivado: no se escribe el bloque de CLAUDE.md.');

  // 6) estado y manifiesto
  const prevProfile = readJson(abs(target, REL.profile), null);
  if (!prevProfile || prevProfile.signature !== profile.signature || stableStringify(prevProfile.allowRules) !== stableStringify(profile.allowRules)) {
    W(abs(target, REL.profile), JSON.stringify(profile));
  }
  const core = {
    name: 'dev-agent-orchestrator',
    version: VERSION,
    hookForm: opts.shellHooks ? 'shell' : 'exec',
    files,
    settings: merged.record,
    settingsCreated: prevManifest ? !!prevManifest.settingsCreated : existingSettings === null,
    configCreated: prevManifest ? !!prevManifest.configCreated : !existingCfg,
    claudeMd: { created: claudeMdCreated }
  };
  const prevCore = prevManifest ? { ...prevManifest, installedAt: undefined, updatedAt: undefined } : null;
  const now = new Date().toISOString();
  const unchangedManifest = prevCore && stableStringify({ ...prevCore, installedAt: undefined, updatedAt: undefined }) === stableStringify(core);
  const manifest = unchangedManifest ? prevManifest : { ...core, installedAt: (prevManifest && prevManifest.installedAt) || now, updatedAt: now };
  if (!dry && !unchangedManifest) writeJson(manifestFile, manifest);
  report.manifest = manifest;
  return report;
}

export function uninstall(targetDir, opts = {}) {
  const target = assertSafeTarget(targetDir, { allowSelf: opts.allowSelf });
  const manifestFile = abs(target, REL.manifest);
  const manifest = readJson(manifestFile, null);
  if (!manifest) throw new Error('El orquestador no está instalado en este proyecto.');
  const report = { target, removed: [], kept: [], notes: [] };

  for (const [rel, info] of Object.entries(manifest.files || {})) {
    const file = abs(target, rel);
    const existing = readText(file);
    if (existing === null) continue;
    if (sha256(existing) === info.sha256 || opts.force) {
      if (opts.force && sha256(existing) !== info.sha256) backup(file);
      fs.rmSync(file, { force: true });
      report.removed.push(rel);
    } else report.kept.push(`${rel} (modificado por ti; usa --force para eliminarlo)`);
  }

  const settingsFile = abs(target, REL.settings);
  const settings = readJson(settingsFile, null);
  if (settings) {
    const restored = unmergeSettings(settings, manifest.settings);
    if (Object.keys(restored).length === 0 && manifest.settingsCreated) {
      fs.rmSync(settingsFile, { force: true });
      report.removed.push(`${REL.settings} (lo había creado el orquestador)`);
    } else {
      writeJson(settingsFile, restored);
      report.removed.push(`${REL.settings} (entradas del orquestador retiradas)`);
    }
  }

  const mdFile = abs(target, REL.claudeMd);
  const md = readText(mdFile);
  if (md !== null && hasBlock(md)) {
    const rest = removeBlock(md);
    if (rest.trim() === '' && manifest.claudeMd && manifest.claudeMd.created) {
      fs.rmSync(mdFile, { force: true });
      report.removed.push(`${REL.claudeMd} (lo había creado el orquestador)`);
    } else {
      writeText(mdFile, rest);
      report.removed.push(`${REL.claudeMd} (bloque retirado)`);
    }
  }

  const orch = abs(target, REL.orch);
  for (const d of ['state', 'cache']) fs.rmSync(path.join(orch, d), { recursive: true, force: true });
  fs.rmSync(manifestFile, { force: true });
  if (!opts.keepConfig) {
    fs.rmSync(abs(target, REL.config), { force: true });
    report.removed.push(REL.config);
  } else report.notes.push(`Se conservó ${REL.config}.`);

  pruneEmptyDirs(path.join(orch, 'hooks'), target);
  for (const d of ['lib', 'bin', 'hooks']) pruneEmptyDirs(path.join(orch, d), target);
  pruneEmptyDirs(orch, target);
  for (const d of [REL.agents, REL.skills]) pruneEmptyDirs(abs(target, d), target);
  for (const s of fs.existsSync(abs(target, REL.skills)) ? fs.readdirSync(abs(target, REL.skills)) : []) pruneEmptyDirs(path.join(abs(target, REL.skills), s), target);
  pruneEmptyDirs(abs(target, '.claude'), target);
  return report;
}

/** Activa o desactiva el orquestador (hooks inertes + bloque de CLAUDE.md fuera). */
export function setEnabled(targetDir, enabled, opts = {}) {
  const target = assertSafeTarget(targetDir, { allowSelf: opts.allowSelf });
  const manifest = readJson(abs(target, REL.manifest), null);
  if (!manifest) throw new Error('El orquestador no está instalado en este proyecto.');
  const cfg = readJson(abs(target, REL.config), loadDefaults());
  cfg.enabled = !!enabled;
  writeJson(abs(target, REL.config), cfg);
  const mdFile = abs(target, REL.claudeMd);
  const md = readText(mdFile);
  if (enabled) {
    const block = fs.readFileSync(path.join(CORE, 'claude-md', 'block.md'), 'utf8');
    writeText(mdFile, applyBlock(md || '', block));
  } else if (md !== null && hasBlock(md)) {
    const rest = removeBlock(md);
    if (rest.trim() === '' && manifest.claudeMd && manifest.claudeMd.created) fs.rmSync(mdFile, { force: true });
    else writeText(mdFile, rest);
  }
  return { target, enabled: !!enabled };
}

/** Edita la configuración con una función y vuelve a sincronizar (re-renderiza agentes/skills). */
export function editConfig(targetDir, mutate, opts = {}) {
  const target = assertSafeTarget(targetDir, { allowSelf: opts.allowSelf });
  const file = abs(target, REL.config);
  const cfg = readJson(file, null);
  if (!cfg) throw new Error('El orquestador no está instalado en este proyecto.');
  mutate(cfg);
  writeJson(file, cfg);
  return sync(target, { ...opts, requireInstalled: true });
}
