import path from 'node:path';
import { VERSION } from './lib/util.mjs';
import { sync, uninstall, setEnabled, editConfig, allSkillNames, loadDefaults } from './lib/sync.mjs';
import { detectProject } from '../core/runtime/lib/detect.mjs';
import { looksLikeModel } from '../core/runtime/lib/models.mjs';
import { doctor } from './doctor.mjs';
import { spawnSync } from 'node:child_process';

const HELP = `dev-agent-orchestrator ${VERSION}

Uso: orchestrator <comando> [opciones]

Comandos
  install [dir]            Instala (o completa) el orquestador en el proyecto. Idempotente.
  update [dir]             Actualiza archivos del orquestador conservando tu configuración.
  uninstall [dir]          Desinstala y restaura settings.json y CLAUDE.md.
  enable | disable [dir]   Activa o desactiva el orquestador en el proyecto.
  status [dir]             Estado, límites y consumo de tokens registrado.
  detect [dir]             Muestra las tecnologías detectadas.
  doctor [dir]             Diagnóstico de la instalación.
  models list|set <agente|nivel> <modelo>   Ver o cambiar modelos por configuración.
  skills list|enable|disable <skill>        Gestionar skills individuales.

Opciones
  -t, --target <dir>   Proyecto destino (por defecto, el directorio actual)
  --dry-run            Muestra qué haría sin escribir nada
  --force              Reemplaza (con copia .bak) archivos modificados o ajenos
  --all-skills         Instala todas las skills, no solo las del stack detectado
  --shell-hooks        Hooks en forma shell (Claude Code antiguo sin soporte de "args")
  --no-autonomy        No fija permissions.defaultMode=acceptEdits
  --session-model <m>  Fija "model" en .claude/settings.json (p. ej. sonnet u opusplan)
  --keep-config        (uninstall) conserva orchestrator.config.json
  --allow-self         Permite instalar dentro del repo del orquestador (solo pruebas)
  --json               Salida JSON donde aplique
`;

function parse(argv) {
  const flags = {};
  const pos = [];
  const valued = new Set(['-t', '--target', '--session-model']);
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
  const subcommands = new Set(['models', 'skills']);
  const targetArg = flags.target || flags.t || (!subcommands.has(cmd) && rest[0]) || process.cwd();
  const target = path.resolve(targetArg);
  const common = { force: !!flags.force, dry: !!flags['dry-run'], allSkills: !!flags['all-skills'], shellHooks: !!flags['shell-hooks'], noAutonomy: !!flags['no-autonomy'], sessionModel: flags['session-model'], allowSelf: !!flags['allow-self'] };

  switch (cmd) {
    case 'install':
      return printSync(sync(target, common), common.dry);
    case 'update':
      return printSync(sync(target, { ...common, requireInstalled: true }), common.dry);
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
