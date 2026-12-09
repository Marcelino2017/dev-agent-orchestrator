// Registro de paquetes: agentes, orquestadores y packs de skills que se instalan en un proyecto
// encima del núcleo (core/). Cada paquete vive en registry/<nombre>/ con un agent-package.json.
import fs from 'node:fs';
import path from 'node:path';
import { REPO_ROOT, CORE, readJson, readText, writeText, writeJson } from './util.mjs';
import { TRIGGER_ROLES, isValidKeyword } from '../../core/runtime/lib/classify.mjs';

export const REGISTRY = path.join(REPO_ROOT, 'registry');
export const MANIFEST = 'agent-package.json';
export const KINDS = ['agent', 'orchestrator', 'skills'];

const NAME_RE = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
const SEMVER_RE = /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/;

const subdirs = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort() : []);
const mdFiles = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir).filter((n) => n.endsWith('.md')).sort() : []);

/** Lee el campo `name` del frontmatter YAML de un Markdown (sin dependencias). */
export function frontmatterName(text) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text || '');
  if (!m) return null;
  const line = m[1].split(/\r?\n/).find((l) => /^name:\s*/.test(l));
  return line ? line.replace(/^name:\s*/, '').trim().replace(/^["']|["']$/g, '') : null;
}

/** Agentes y skills del núcleo: los paquetes no pueden reutilizar esos nombres. */
export function coreNames() {
  return {
    agents: mdFiles(path.join(CORE, 'agents')).map((f) => f.replace(/\.md$/, '')),
    skills: subdirs(path.join(CORE, 'skills'))
  };
}

function loadPackage(dir) {
  const manifest = readJson(path.join(dir, MANIFEST), null);
  if (!manifest) return null;
  return {
    name: manifest.name,
    kind: manifest.kind,
    version: manifest.version,
    description: manifest.description || '',
    author: manifest.author || '',
    main: manifest.main || null,
    models: manifest.models || {},
    effort: manifest.effort || {},
    triggers: manifest.triggers || {},
    agents: mdFiles(path.join(dir, 'agents')).map((f) => f.replace(/\.md$/, '')),
    skills: subdirs(path.join(dir, 'skills')),
    dir,
    manifest
  };
}

/** Todos los paquetes del registro, ordenados por nombre. */
export function listPackages(registryDir = REGISTRY) {
  return subdirs(registryDir).map((d) => loadPackage(path.join(registryDir, d))).filter(Boolean);
}

export function getPackage(name, registryDir = REGISTRY) {
  if (!NAME_RE.test(String(name))) return null;
  const dir = path.join(registryDir, name);
  return fs.existsSync(path.join(dir, MANIFEST)) ? loadPackage(dir) : null;
}

/** Valida el registro completo. Devuelve { errors: string[], warnings: string[], packages }. */
export function validateRegistry(registryDir = REGISTRY) {
  const errors = [];
  const warnings = [];
  const core = coreNames();
  const owners = { agents: new Map(core.agents.map((a) => [a, 'core'])), skills: new Map(core.skills.map((s) => [s, 'core'])) };
  const packages = [];

  for (const d of subdirs(registryDir)) {
    const dir = path.join(registryDir, d);
    const err = (m) => errors.push(`${d}: ${m}`);
    let pkg;
    try {
      pkg = loadPackage(dir);
    } catch (e) {
      err(e.message);
      continue;
    }
    if (!pkg) {
      err(`falta ${MANIFEST}`);
      continue;
    }
    packages.push(pkg);
    if (pkg.name !== d) err(`"name" (${pkg.name}) debe coincidir con la carpeta`);
    if (!NAME_RE.test(String(pkg.name))) err('"name" debe ir en minúsculas y con guiones (sin ":")');
    if (!KINDS.includes(pkg.kind)) err(`"kind" debe ser uno de: ${KINDS.join(', ')}`);
    if (!SEMVER_RE.test(String(pkg.version))) err('"version" debe ser semver (p. ej. 0.1.0)');
    if (!pkg.description.trim()) err('falta "description"');
    if (!pkg.agents.length && !pkg.skills.length) err('el paquete no tiene agents/*.md ni skills/*/SKILL.md');
    if (pkg.kind === 'skills' && pkg.agents.length) err('un paquete "skills" no puede incluir agentes');
    if (pkg.kind === 'agent' && !pkg.agents.length) err('un paquete "agent" necesita al menos un agents/*.md');
    if (pkg.kind === 'orchestrator') {
      if (!pkg.main) err('un paquete "orchestrator" necesita "main" (agente principal para claude --agent)');
      else if (!pkg.agents.includes(pkg.main)) err(`"main" (${pkg.main}) no está en agents/`);
    } else if (pkg.main) warnings.push(`${d}: "main" solo aplica a paquetes "orchestrator"; se ignora`);
    for (const extra of ['hooks', 'runtime']) if (fs.existsSync(path.join(dir, extra))) warnings.push(`${d}: la carpeta ${extra}/ se ignora; los hooks los aporta solo el núcleo`);

    for (const a of pkg.agents) {
      if (!NAME_RE.test(a)) err(`agente "${a}": nombre en minúsculas y con guiones`);
      const text = readText(path.join(dir, 'agents', `${a}.md`));
      const fm = frontmatterName(text);
      if (fm !== a) err(`agents/${a}.md: el frontmatter debe tener "name: ${a}"`);
      if (!/^description:\s*\S/m.test(text)) err(`agents/${a}.md: falta "description" en el frontmatter`);
      const placeholders = (text.match(/\{\{\s*([a-z]+)\s*\}\}/g) || []).map((p) => p.replace(/[{}\s]/g, ''));
      const unknown = placeholders.filter((p) => !['model', 'effort'].includes(p));
      if (unknown.length) err(`agents/${a}.md: marcadores desconocidos ${[...new Set(unknown)].join(', ')} (solo {{model}} y {{effort}})`);
      if (owners.agents.has(a)) err(`agente "${a}" ya existe en ${owners.agents.get(a)}`);
      else owners.agents.set(a, pkg.name);
    }
    for (const s of pkg.skills) {
      const text = readText(path.join(dir, 'skills', s, 'SKILL.md'));
      if (text === null) err(`skills/${s}: falta SKILL.md`);
      else if (frontmatterName(text) !== s) err(`skills/${s}/SKILL.md: el frontmatter debe tener "name: ${s}"`);
      if (owners.skills.has(s)) err(`skill "${s}" ya existe en ${owners.skills.get(s)}`);
      else owners.skills.set(s, pkg.name);
    }
    for (const a of Object.keys(pkg.models)) if (!pkg.agents.includes(a)) err(`"models" menciona "${a}", que no está en agents/`);
    for (const a of Object.keys(pkg.effort)) if (!pkg.agents.includes(a)) err(`"effort" menciona "${a}", que no está en agents/`);
    for (const [a, t] of Object.entries(pkg.triggers)) {
      if (!pkg.agents.includes(a)) err(`"triggers" menciona "${a}", que no está en agents/`);
      else if (a === pkg.main) err(`"triggers": "${a}" es el agente principal (claude --agent); los disparadores son para subagentes`);
      if (!t || !Array.isArray(t.keywords) || !t.keywords.length) err(`"triggers.${a}.keywords" debe ser una lista no vacía`);
      else for (const k of t.keywords) if (!isValidKeyword(k)) err(`"triggers.${a}": palabra clave no válida "${k}" (2-60 caracteres: letras, números, espacios, . / + - y * como comodín)`);
      if (t && t.role !== undefined && !TRIGGER_ROLES.includes(t.role)) err(`"triggers.${a}.role" debe ser uno de: ${TRIGGER_ROLES.join(', ')}`);
    }
  }
  return { errors, warnings, packages };
}

/** Crea el esqueleto de un paquete nuevo en el registro. */
export function scaffoldPackage(name, kind, registryDir = REGISTRY) {
  if (!NAME_RE.test(String(name))) throw new Error(`Nombre no válido: "${name}" (minúsculas y guiones, p. ej. api-designer)`);
  if (!KINDS.includes(kind)) throw new Error(`--kind debe ser uno de: ${KINDS.join(', ')}`);
  const core = coreNames();
  if (core.agents.includes(name) || core.skills.includes(name)) throw new Error(`"${name}" ya es un agente o skill del núcleo`);
  const dir = path.join(registryDir, name);
  if (fs.existsSync(dir)) throw new Error(`Ya existe ${dir}`);

  const manifest = { name, kind, version: '0.1.0', description: 'Describe en una frase qué aporta este paquete.', author: '' };
  const created = [];
  const put = (rel, text) => {
    writeText(path.join(dir, ...rel.split('/')), text);
    created.push(`registry/${name}/${rel}`);
  };
  if (kind !== 'skills') {
    manifest.models = { [name]: 'balanced' };
    if (kind === 'orchestrator') manifest.main = name;
    else manifest.triggers = { [name]: { role: 'implement', keywords: ['cambia esta palabra clave'] } };
    const tools = kind === 'orchestrator'
      ? 'tools: Agent(explorer, developer, tester, reviewer), Read, Grep, Glob, Edit, Write, Bash, Skill'
      : 'disallowedTools: Agent';
    const description = kind === 'orchestrator'
      ? 'Solo para uso como agente principal (claude --agent ' + name + '). No delegar a este agente.'
      : 'Cuándo delegar en este agente (una frase concreta).';
    put(`agents/${name}.md`, `---\nname: ${name}\ndescription: ${description}\n${tools}\nmodel: {{model}}\neffort: {{effort}}\nmaxTurns: 30\n---\nRol, reglas y flujo del agente.\n\nRespuesta final (máx. 150 palabras): qué hiciste, qué se ejecutó y qué queda.\n`);
  } else {
    put(`skills/${name}/SKILL.md`, `---\nname: ${name}\ndescription: Cuándo usar esta skill (una frase concreta).\n---\nInstrucciones de la skill.\n`);
  }
  writeJson(path.join(dir, MANIFEST), manifest);
  created.unshift(`registry/${name}/${MANIFEST}`);
  return { dir, created };
}
