import path from 'node:path';
import { VERSION } from './lib/util.mjs';
import { sync, uninstall, setEnabled, editConfig, allSkillNames, loadDefaults, installedPackages, REL } from './lib/sync.mjs';
import { listPackages, getPackage, validateRegistry, scaffoldPackage } from './lib/registry.mjs';
import { loadProfiles } from './lib/profiles.mjs';
import fs from 'node:fs';
import { readJson, REPO_ROOT } from './lib/util.mjs';
import { detectProject } from '../core/runtime/lib/detect.mjs';
import { looksLikeModel } from '../core/runtime/lib/models.mjs';
import { doctor } from './doctor.mjs';
import { smokeTest } from './smoke.mjs';
import { spawnSync } from 'node:child_process';
import { installedVersion, fetchLatest, updateSettings, updateCommand, compareVersions, DEFAULT_REPO } from '../core/runtime/lib/updates.mjs';

const HELP = `dev-agent-orchestrator ${VERSION}

Uso: orchestrator <comando> [opciones]
Sin clonar: npx -y github:Marcelino2017/dev-agent-orchestrator <comando> [opciones]

Comandos
  install [dir]            Instala (o completa) el orquestador en el proyecto. Idempotente.
  update [dir]             Actualiza archivos del orquestador conservando tu configuración.
  check-update [dir]       Compara la versión instalada con la última publicada en GitHub.
  smoke-test               Prueba real con la CLI claude en un proyecto temporal (gasta pocos tokens).
                           Opciones: --model haiku|sonnet, --only routing,guard,subagent, --keep
  uninstall [dir]          Desinstala y restaura settings.json y CLAUDE.md.
  enable | disable [dir]   Activa o desactiva el orquestador en el proyecto.
  status [dir]             Estado, límites y consumo de tokens registrado.
  detect [dir]             Muestra las tecnologías detectadas.
  doctor [dir]             Diagnóstico de la instalación.
  models list|set <agente|nivel> <modelo>   Ver o cambiar modelos por configuración.
  skills list|enable|disable <skill>        Gestionar skills individuales.

Registro de agentes y orquestadores
  list                     Paquetes disponibles (marca los instalados en el proyecto).
  info <paquete>           Detalle de un paquete: tipo, agentes, skills, modelos.
  add <paquete...>         Instala paquetes en el proyecto (instala el núcleo si falta).
  remove <paquete...>      Retira paquetes del proyecto.
  new <nombre> --kind agent|orchestrator|skills   Crea un paquete nuevo en registry/ (para contribuir).
  validate                 Valida el registro (nombres, manifiestos, choques).

Perfiles de coste
  profile                  Muestra el perfil activo y los disponibles.
  profile set <perfil>     ahorro | equilibrado | calidad: ajusta modelos, esfuerzo y límites.

Opciones
  -t, --target <dir>   Proyecto destino (por defecto, el directorio actual)
  --dry-run            Muestra qué haría sin escribir nada
  --force              Reemplaza (con copia .bak) archivos modificados o ajenos
  --all-skills         Instala todas las skills, no solo las del stack detectado
  --shell-hooks        Hooks en forma shell (Claude Code antiguo sin soporte de "args")
  --no-autonomy        No fija permissions.defaultMode=acceptEdits
  --session-model <m>  Fija "model" en .claude/settings.json (p. ej. sonnet u opusplan)
  --with <a,b>         (install) Instala además estos paquetes del registro
  --profile <perfil>   (install) Aplica un perfil de coste: ahorro | equilibrado | calidad
  --kind <tipo>        (new) agent | orchestrator | skills
  --keep-config        (uninstall) conserva orchestrator.config.json
  --allow-self         Permite instalar dentro del repo del orquestador (solo pruebas)
  --json               Salida JSON donde aplique
`;

function parse(argv) {
  const flags = {};
  const pos = [];
  const valued = new Set(['-t', '--target', '--session-model', '--with', '--kind', '--profile', '--model', '--only']);
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (valued.has(a)) flags[a.replace(/^-+/, '')] = argv[++i];
    else if (a.startsWith('--')) flags[a.slice(2)] = true;
    else if (a === '-t') flags.t = argv[++i];
    else pos.push(a);
  }
  return { flags, pos };
}

const section = (title, items) => {
  if (items && items.length) console.log(`\n${title}\n${items.map((i) => `  - ${i}`).join('\n')}`);
};

function printSync(r, dry) {
  console.log(`${dry ? '[simulación] ' : ''}${r.mode === 'install' ? 'Instalación' : 'Actualización'} en ${r.target}`);
  console.log(`Stack detectado: ${r.profile.stacks.join(', ') || '(ninguno)'}`);
  if (r.profile) console.log(`Perfil de coste: ${r.profile}`);
  section('Paquetes añadidos', r.packagesAdded);
  section('Paquetes retirados', r.packagesRemoved);
  section('Creado', r.created);
  section('Actualizado', r.updated);
  section('Reemplazado', r.overwritten);
  section('Eliminado (obsoleto)', r.removed);
  section('Conservado sin cambios por ti (revisar)', r.kept);
  section('Avisos', [...r.conflicts, ...r.notes]);
  console.log(`\nSin cambios: ${r.unchanged.length} archivo(s).`);
  if (!dry && r.mode === 'install') console.log('\nRecomendación de coste: el hilo principal usa el modelo de tu sesión (puede ser Opus por defecto). Para que el ahorro sea real, usa Sonnet u opusplan:\n  orchestrator install --session-model sonnet   (o /model sonnet dentro de Claude Code)');
  if (!dry) console.log('\nListo. Abre Claude Code en este proyecto (acepta la confianza de la carpeta) y pide una tarea: el orquestador actúa solo aquí.');
}

export async function main(argv) {
  const { flags, pos } = parse(argv);
  const [cmd, ...rest] = pos;
  if (!cmd || flags.help || cmd === 'help') return console.log(HELP);
  const subcommands = new Set(['models', 'skills', 'list', 'info', 'add', 'remove', 'new', 'validate', 'profile', 'smoke-test']);
  const targetArg = flags.target || flags.t || (!subcommands.has(cmd) && rest[0]) || process.cwd();
  const target = path.resolve(targetArg);
  const common = { force: !!flags.force, dry: !!flags['dry-run'], allSkills: !!flags['all-skills'], shellHooks: !!flags['shell-hooks'], noAutonomy: !!flags['no-autonomy'], sessionModel: flags['session-model'], allowSelf: !!flags['allow-self'] };

  const profileOpt = typeof flags.profile === 'string' ? { profile: flags.profile } : {};
  const withPkgs = typeof flags.with === 'string' ? flags.with.split(',').map((s) => s.trim()).filter(Boolean) : [];

  switch (cmd) {
    case 'install':
      return printSync(sync(target, { ...common, ...profileOpt, ...(withPkgs.length ? { addPackages: withPkgs } : {}) }), common.dry);
    case 'profile': {
      const [sub, name] = rest;
      const tgt = path.resolve(flags.target || flags.t || process.cwd());
      const profiles = loadProfiles();
      if (!sub || sub === 'list') {
        const cfg = readJson(path.join(tgt, ...REL.config.split('/')), null);
        const current = cfg ? cfg.profile || 'equilibrado' : null;
        console.log(`Perfil activo: ${current || '(no instalado)'}\n`);
        for (const [n, p] of Object.entries(profiles)) console.log(`${n === current ? '*' : ' '} ${n.padEnd(12)} ${p.description}`);
        return console.log('\nCambiar: orchestrator profile set <perfil>');
      }
      if (sub !== 'set' || !name) throw new Error('uso: profile set <ahorro|equilibrado|calidad>');
      const r = sync(tgt, { ...common, profile: name, requireInstalled: true });
      const p = profiles[name];
      console.log(`${common.dry ? '[simulación] ' : ''}Perfil "${name}" aplicado en ${r.target}.\n${p.description}`);
      return console.log(`Modelo de sesión recomendado: ${p.sessionModel} (fíjalo con: orchestrator profile set ${name} --session-model ${p.sessionModel})`);
    }
    case 'add':
    case 'remove': {
      if (!rest.length) throw new Error(`uso: ${cmd} <paquete...> [-t <dir>]`);
      const key = cmd === 'add' ? 'addPackages' : 'removePackages';
      const installed = !!readJson(path.join(target, ...REL.manifest.split('/')), null);
      if (cmd === 'remove' && !installed) throw new Error('El orquestador no está instalado en este proyecto.');
      printSync(sync(target, { ...common, [key]: rest }), common.dry);
      if (cmd === 'add' && !common.dry) {
        for (const n of rest) {
          const p = getPackage(n);
          if (p && p.kind === 'orchestrator') console.log(`\nOrquestador "${n}": ábrelo con  claude --agent ${p.main}`);
        }
      }
      return;
    }
    case 'list': {
      const cfg = readJson(path.join(target, ...REL.config.split('/')), null);
      const mine = new Set(cfg ? installedPackages(cfg) : []);
      const pkgs = listPackages();
      if (flags.json) return console.log(JSON.stringify(pkgs.map(({ dir, manifest, ...p }) => ({ ...p, installed: mine.has(p.name) })), null, 2));
      console.log(`Núcleo: dev-agent-orchestrator ${VERSION} (${cfg ? 'instalado' : 'no instalado'} en ${target})\n`);
      if (!pkgs.length) return console.log('El registro está vacío. Crea un paquete con: orchestrator new <nombre> --kind agent');
      const w = Math.max(...pkgs.map((p) => p.name.length));
      for (const p of pkgs) console.log(`${mine.has(p.name) ? '*' : ' '} ${p.name.padEnd(w)}  ${p.kind.padEnd(12)} ${p.version.padEnd(8)} ${p.description}`);
      return console.log('\n* = instalado en este proyecto.  Instalar: orchestrator add <paquete>');
    }
    case 'info': {
      const p = getPackage(rest[0]);
      if (!p) throw new Error(`Paquete desconocido: "${rest[0] || ''}". Usa "orchestrator list".`);
      console.log(`${p.name} ${p.version} (${p.kind})${p.author ? ` — ${p.author}` : ''}\n${p.description}`);
      if (p.agents.length) console.log(`Agentes: ${p.agents.map((a) => `${a}(${p.models[a] || 'balanced'})`).join(', ')}`);
      if (p.skills.length) console.log(`Skills: ${p.skills.join(', ')}`);
      if (p.kind === 'orchestrator') console.log(`Uso: claude --agent ${p.main}`);
      return;
    }
    case 'new': {
      if (!fs.existsSync(path.join(REPO_ROOT, '.git'))) throw new Error('"new" crea el paquete dentro del repositorio: clónalo (git clone) y ejecútalo desde ahí, no con npx.');
      const r = scaffoldPackage(rest[0], flags.kind || 'agent');
      section('Creado', r.created);
      return console.log('\nEdita los archivos, ejecuta "orchestrator validate" y "npm test", y abre un PR.');
    }
    case 'validate': {
      const r = validateRegistry();
      r.warnings.forEach((m) => console.log(`[AVISO] ${m}`));
      r.errors.forEach((m) => console.log(`[FALLO] ${m}`));
      console.log(`${r.packages.length} paquete(s), ${r.errors.length} error(es), ${r.warnings.length} aviso(s).`);
      process.exitCode = r.errors.length ? 1 : 0;
      return;
    }
    case 'update': {
      const before = installedVersion(target);
      printSync(sync(target, { ...common, requireInstalled: true }), common.dry);
      if (!common.dry) console.log(before && before !== VERSION ? `Versión: ${before} -> ${VERSION}` : `Versión: ${VERSION} (la misma que ya tenías). Si esperabas una más nueva, npx pudo usar una copia en caché: fija la versión con ${updateCommand(DEFAULT_REPO, 'X.Y.Z')}.`);
      return;
    }
    case 'smoke-test': {
      const r = smokeTest({ model: flags.model || 'haiku', keep: !!flags.keep, only: flags.only ? String(flags.only).split(',') : null });
      if (flags.json) console.log(JSON.stringify(r));
      process.exitCode = r.failed ? 1 : 0;
      return;
    }
    case 'check-update': {
      const cfg = readJson(path.join(target, REL.config), null);
      const { repo } = updateSettings(cfg);
      const installed = installedVersion(target);
      let latest = null;
      try {
        latest = await fetchLatest(repo);
      } catch (err) {
        throw new Error(`No se pudo consultar GitHub (${err.message}). Revisa la conexión e inténtalo de nuevo.`);
      }
      if (flags.json) return console.log(JSON.stringify({ installed, latest, cli: VERSION, repo, command: latest ? updateCommand(repo, latest) : null }));
      console.log(`Instalada en el proyecto: ${installed || '(no instalado)'}\nÚltima publicada:        ${latest || '(sin versiones publicadas)'}`);
      if (latest && installed && compareVersions(latest, installed) > 0) {
        console.log(`\nHay una versión nueva. Para actualizar (conserva tu configuración y tus archivos editados):\n  ${updateCommand(repo, latest)}\nNovedades: https://github.com/${repo}/blob/main/CHANGELOG.md`);
        process.exitCode = 10;
      } else console.log('\nEstás al día.');
      return;
    }
    case 'uninstall': {
      const r = uninstall(target, { force: common.force, keepConfig: !!flags['keep-config'], allowSelf: common.allowSelf });
      console.log(`Desinstalado de ${r.target}`);
      section('Retirado', r.removed);
      section('Conservado (revisar)', r.kept);
      section('Notas', r.notes);
      return;
    }
    case 'enable':
    case 'disable': {
      setEnabled(target, cmd === 'enable', { allowSelf: common.allowSelf });
      return console.log(`Orquestador ${cmd === 'enable' ? 'ACTIVADO' : 'DESACTIVADO'} en ${target}`);
    }
    case 'detect': {
      const p = detectProject(target);
      return console.log(flags.json ? JSON.stringify(p, null, 2) : `Stacks: ${p.stacks.join(', ') || '(ninguno)'}\nComandos: ${JSON.stringify(p.commands)}\nNotas: ${p.notes.join(', ') || '-'}`);
    }
    case 'doctor': {
      const res = doctor(target, { allowSelf: common.allowSelf });
      const icon = { ok: 'OK  ', warn: 'AVISO', fail: 'FALLO' };
      res.forEach((r) => console.log(`[${icon[r.level]}] ${r.msg}`));
      process.exitCode = res.some((r) => r.level === 'fail') ? 1 : 0;
      return;
    }
    case 'status': {
      const script = path.join(target, '.claude', 'orchestrator', 'bin', 'status.mjs');
      const r = spawnSync(process.execPath, [script, ...(flags.json ? ['--json'] : [])], { stdio: 'inherit', env: { ...process.env, CLAUDE_PROJECT_DIR: target } });
      process.exitCode = r.status ?? 1;
      return;
    }
    case 'models': {
      const [sub, who, value] = rest;
      const tgt = path.resolve(flags.target || flags.t || process.cwd());
      if (sub === 'list' || !sub) {
        const cfg = (await import('./lib/util.mjs')).readJson(path.join(tgt, '.claude/orchestrator/orchestrator.config.json'), loadDefaults());
        console.log('Niveles:', JSON.stringify(cfg.models.tiers));
        for (const [a, t] of Object.entries(cfg.models.agents)) console.log(`  ${a.padEnd(18)} ${t}`);
        return;
      }
      if (sub !== 'set' || !who || !value) throw new Error('uso: models set <agente|nivel> <modelo|nivel>');
      editConfig(tgt, (cfg) => {
        if (cfg.models.tiers[who] !== undefined) {
          if (!looksLikeModel(value)) throw new Error(`Modelo no reconocido: ${value}`);
          cfg.models.tiers[who] = value;
        } else if (cfg.models.agents[who] !== undefined) {
          if (!looksLikeModel(value) && cfg.models.tiers[value] === undefined) throw new Error(`Valor no válido: ${value} (usa un nivel o un modelo)`);
          cfg.models.agents[who] = value;
        } else throw new Error(`"${who}" no es un agente ni un nivel`);
      }, { allowSelf: common.allowSelf });
      return console.log(`Listo: ${who} -> ${value}. Agentes re-generados.`);
    }
    case 'skills': {
      const [sub, name] = rest;
      const tgt = path.resolve(flags.target || flags.t || process.cwd());
      if (sub === 'list' || !sub) return console.log(allSkillNames().join('\n'));
      if (!['enable', 'disable'].includes(sub) || !name) throw new Error('uso: skills enable|disable <skill>');
      if (!allSkillNames().includes(name)) throw new Error(`Skill desconocida: ${name}. Disponibles: ${allSkillNames().join(', ')}`);
      editConfig(tgt, (cfg) => {
        cfg.skills = cfg.skills || { disabled: [], extra: [] };
        const dis = new Set(cfg.skills.disabled || []);
        const extra = new Set(cfg.skills.extra || []);
        if (sub === 'disable') { dis.add(name); extra.delete(name); } else { dis.delete(name); extra.add(name); }
        cfg.skills.disabled = [...dis];
        cfg.skills.extra = [...extra];
      }, { allowSelf: common.allowSelf });
      return console.log(`Skill ${name}: ${sub === 'enable' ? 'habilitada' : 'deshabilitada'}.`);
    }
    default:
      console.error(`Comando desconocido: ${cmd}\n`);
      console.log(HELP);
      process.exitCode = 2;
  }
}
