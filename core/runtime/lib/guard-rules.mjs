// Reglas de seguridad puras (sin E/S) para el hook PreToolUse. Complementan, no reemplazan,
// los permisos nativos de Claude Code (permissions.allow/ask/deny).
import os from 'node:os';
import path from 'node:path';

const SAFE_TEMPLATE_SUFFIX = /\.(example|sample|dist|template)$/i;

/** ¿Este archivo suele contener secretos? (.env real, claves, credenciales). */
export function isSecretPath(p) {
  if (!p) return false;
  const norm = p.replace(/\\/g, '/');
  const base = norm.split('/').pop() || '';
  if (/^\.env(\..+)?$/i.test(base) && !SAFE_TEMPLATE_SUFFIX.test(base)) return true;
  if (/\.(pem|key|p12|pfx|keystore|jks)$/i.test(base)) return true;
  if (/^id_(rsa|ed25519|ecdsa|dsa)(\.pub)?$/i.test(base) && !base.endsWith('.pub')) return true;
  if (/^(\.npmrc|\.pypirc|\.netrc|credentials(\.json)?)$/i.test(base)) return true;
  if (/(^|\/)\.aws\/credentials$/i.test(norm)) return true;
  if (/(^|\/)secrets?\//i.test(norm)) return true;
  return false;
}

export function isInside(parent, child) {
  const rel = path.relative(path.resolve(parent), path.resolve(child));
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

const READERS = new Set(['cat', 'type', 'more', 'less', 'head', 'tail', 'bat', 'grep', 'rg', 'awk', 'sed', 'get-content', 'gc', 'cp', 'copy', 'mv', 'scp', 'xxd', 'strings', 'base64', 'nl', 'tac', 'sort', 'cut', 'findstr', 'select-string']);

const BUILD_DIRS = new Set(['node_modules', 'vendor', 'dist', 'build', 'target', '.cache', '__pycache__', '.next', '.nuxt', 'coverage', '.pytest_cache', 'bootstrap/cache']);

const DENY = [
  [/\b(curl|wget|iwr|invoke-webrequest)\b[^|;]*\|\s*(sudo\s+)?(sh|bash|zsh|pwsh|powershell|iex)\b/i, 'descarga y ejecuta un script remoto'],
  [/\bmkfs(\.\w+)?\b|\bdd\s+[^;|]*of=\/dev\//i, 'operación destructiva sobre dispositivos'],
  [/:\(\)\s*\{\s*:\|:&\s*\};:/, 'fork bomb'],
  [/\bgit\s+config\s+(--global|--system)\b/i, 'modifica la configuración global de git'],
  [/\bnpm\s+config\s+set\b[^;|]*(\s-g\b|--global\b)/i, 'modifica la configuración global de npm'],
  [/(>|>>|\btee\s+)\s*("|')?(~|\$HOME|%USERPROFILE%)[\\/]+\.(bashrc|zshrc|profile|bash_profile|claude|ssh|gitconfig|npmrc)/i, 'escribe en configuración global del usuario'],
  [/\b(chmod|chown)\s+-R\s+[^;|]*\s\/(\s|$)/i, 'cambio recursivo de permisos en la raíz'],
  [/\bformat\s+[a-z]:/i, 'formateo de unidad']
];

const ASK = [
  [/\bgit\s+push\b/i, 'git push (publica cambios)'],
  [/\bgit\s+reset\s+--hard\b/i, 'git reset --hard (descarta cambios)'],
  [/\bgit\s+clean\s+-[a-z]*f/i, 'git clean (borra archivos sin seguimiento)'],
  [/\bgit\s+(branch\s+-D|stash\s+(drop|clear))\b/i, 'borrado de ramas o stashes'],
  [/\bdrop\s+(database|table|schema)\b|\btruncate\s+(table\s+)?\w+/i, 'sentencia SQL destructiva'],
  [/\bdelete\s+from\s+[\w."]+\s*(;|$)/i, 'DELETE sin WHERE'],
  [/\b(migrate:(fresh|reset)|db:(wipe|drop|reset|schema:load)|migrate\s+reset|flush\b)/i, 'reinicio o borrado de base de datos'],
  [/\bdocker\s+(push|system\s+prune|volume\s+(rm|prune)|rm\s+-f|compose\s+down\s+[^;|]*-v)\b/i, 'operación Docker destructiva o de publicación'],
  [/\b(kubectl\s+(apply|delete|rollout|scale|exec)|helm\s+(install|upgrade|uninstall)|terraform\s+(apply|destroy)|ansible-playbook)\b/i, 'cambio de infraestructura'],
  [/\b(aws|gcloud|az)\s+\w+/i, 'CLI de nube'],
  [/\b(ssh|scp|sftp)\s+/i, 'conexión remota'],
  [/\b(npm|yarn|pnpm)\s+publish\b|\bcargo\s+publish\b|\bgem\s+push\b|\btwine\s+upload\b|\bmvn\s+deploy\b|\bgradlew?\s+publish/i, 'publicación de paquete'],
  [/\b(vercel|netlify\s+deploy|fly\s+deploy|railway\s+up|heroku|dokploy)\b/i, 'despliegue'],
  [/\bgh\s+(pr\s+merge|release\s+create|repo\s+delete)\b/i, 'acción irreversible en GitHub'],
  [/\b(npm\s+run\s+deploy|make\s+deploy|\.\/deploy\S*)\b/i, 'script de despliegue'],
  [/(^|[;&|\s])sudo\s|\brunas\b|\bset-executionpolicy\b|\breg\s+(add|delete)\b|\bsetx\b/i, 'elevación de privilegios o cambio del sistema'],
  [/\b(npm|yarn|pnpm)\s+(i|install|add|uninstall|remove)\b[^;|]*\s(-g|--global)\b/i, 'instalación global'],
  [/\b(del\s+\/[sq]|rmdir\s+\/s|remove-item\b[^;|]*-recurse)/i, 'borrado recursivo (Windows)'],
  [/(^|[;&|]\s*)(printenv|env)\s*($|[;&|])|\bget-childitem\s+env:/i, 'volcado de variables de entorno']
];

function tokenize(segment) {
  return (segment.match(/"[^"]*"|'[^']*'|\S+/g) || []).map((t) => t.replace(/^["']|["']$/g, ''));
}

/**
 * Evalúa un comando Bash. Devuelve { decision: 'deny'|'ask'|null, reason }.
 * @param {string} cmd
 * @param {{project: string, cwd?: string}} ctx
 */
export function evaluateBash(cmd, ctx) {
  const command = (cmd || '').trim();
  if (!command) return { decision: null };
  const cwd = ctx.cwd || ctx.project;

  for (const [re, reason] of DENY) if (re.test(command)) return { decision: 'deny', reason: `Bloqueado por el orquestador: ${reason}.` };

  const segments = command.split(/;|&&|\|\||\||\n/);
  for (const seg of segments) {
    const toks = tokenize(seg.trim());
    if (!toks.length) continue;
    let i = 0;
    while (toks[i] === 'sudo' || /^[A-Za-z_]+=/.test(toks[i] || '')) i++;
    const bin = (toks[i] || '').toLowerCase().replace(/^.*[\\/]/, '').replace(/\.exe$/, '');
    const args = toks.slice(i + 1);

    // rm recursivo
    if (bin === 'rm' && args.some((a) => /^-[a-zA-Z]*[rR]/.test(a) || a === '--recursive')) {
      const targets = args.filter((a) => !a.startsWith('-'));
      for (const t of targets) {
        const dangerous = t === '/' || t === '~' || t === '*' || t === '.*' || t === '..' || /^\$HOME|^%USERPROFILE%|^~[\\/]|^[A-Za-z]:[\\/]?$/.test(t);
        if (dangerous) return { decision: 'deny', reason: `Bloqueado por el orquestador: rm recursivo sobre "${t}".` };
        const abs = path.resolve(cwd, t);
        if (!isInside(ctx.project, abs)) return { decision: 'deny', reason: `Bloqueado por el orquestador: rm recursivo fuera del proyecto ("${t}").` };
        const base = path.basename(abs);
        if (!BUILD_DIRS.has(base)) return { decision: 'ask', reason: `rm recursivo sobre "${t}": requiere confirmación.` };
      }
    }

    // lectura/copia de secretos
    const secretTok = args.find((a) => isSecretPath(a.replace(/^[<>]+/, '')));
    if (secretTok) {
      if (READERS.has(bin) || /^</.test(secretTok)) return { decision: 'deny', reason: `Bloqueado por el orquestador: lectura de un archivo con posibles secretos ("${secretTok}").` };
      if (bin === 'git' && /^(add|commit|stage)$/.test(args[0] || '')) return { decision: 'deny', reason: `Bloqueado por el orquestador: se intentaría versionar un archivo con secretos ("${secretTok}").` };
      return { decision: 'ask', reason: `El comando toca un archivo con posibles secretos ("${secretTok}").` };
    }
  }
  if (/(>|>>)\s*\S*\.env(\.\w+)?\b/.test(command) && !/\.env\.(example|sample|dist|template)/.test(command)) {
    return { decision: 'ask', reason: 'Escritura sobre un archivo .env.' };
  }

  for (const [re, reason] of ASK) if (re.test(command)) return { decision: 'ask', reason: `Requiere confirmación: ${reason}.` };
  return { decision: null };
}

const PROTECTED_INTERNALS = [/\.claude\/orchestrator\/(hooks|lib|bin)\//, /\.claude\/settings(\.local)?\.json$/];

/**
 * Evalúa acceso a archivos (Read/Edit/Write/MultiEdit).
 * @param {string} tool
 * @param {string} filePath
 * @param {{project: string, cwd?: string, allowOutside?: boolean, allowedPaths?: string[]}} ctx
 */
export function evaluatePath(tool, filePath, ctx) {
  if (!filePath) return { decision: null };
  const abs = path.resolve(ctx.cwd || ctx.project, filePath);
  const isRead = tool === 'Read';
  const norm = abs.replace(/\\/g, '/');

  if (isSecretPath(abs)) {
    return isRead
      ? { decision: 'deny', reason: `Bloqueado por el orquestador: "${path.basename(abs)}" puede contener secretos.` }
      : { decision: 'ask', reason: `Escritura sobre un archivo con posibles secretos ("${path.basename(abs)}").` };
  }

  const allowedExtra = [os.tmpdir(), ...(ctx.allowedPaths || [])];
  if (!isInside(ctx.project, abs) && !allowedExtra.some((p) => isInside(p, abs))) {
    if (ctx.allowOutside) return { decision: null };
    return isRead
      ? { decision: 'ask', reason: `Lectura fuera del proyecto: ${abs}.` }
      : { decision: 'deny', reason: `Bloqueado por el orquestador: escritura fuera del proyecto (${abs}).` };
  }

  if (!isRead && PROTECTED_INTERNALS.some((re) => re.test(norm))) {
    return { decision: 'ask', reason: 'Modificación de la configuración de seguridad/orquestación del proyecto.' };
  }
  return { decision: null };
}
