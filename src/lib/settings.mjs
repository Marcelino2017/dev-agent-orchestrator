// Fusión idempotente y reversible de la configuración del orquestador en .claude/settings.json.
// Principios: nunca pisar claves del usuario; registrar exactamente qué se añadió; poder revertirlo.
export const HOOK_MARKER = '.claude/orchestrator/hooks/';

const isOurHandler = (h) => {
  const text = [h && h.command, ...((h && h.args) || [])].filter(Boolean).join(' ').replace(/\\/g, '/');
  return text.includes(HOOK_MARKER);
};

const clone = (o) => JSON.parse(JSON.stringify(o));
const get = (obj, pathStr) => pathStr.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
function set(obj, pathStr, value) {
  const keys = pathStr.split('.');
  let cur = obj;
  keys.slice(0, -1).forEach((k) => {
    if (typeof cur[k] !== 'object' || cur[k] === null) cur[k] = {};
    cur = cur[k];
  });
  cur[keys[keys.length - 1]] = value;
}
function unset(obj, pathStr) {
  const keys = pathStr.split('.');
  const chain = [obj];
  for (const k of keys.slice(0, -1)) {
    if (!chain[chain.length - 1] || typeof chain[chain.length - 1][k] !== 'object') return;
    chain.push(chain[chain.length - 1][k]);
  }
  delete chain[chain.length - 1][keys[keys.length - 1]];
  for (let i = keys.length - 2; i >= 0; i--) {
    if (Object.keys(chain[i + 1]).length === 0) delete chain[i][keys[i]];
    else break;
  }
}

/** Quita de `settings.hooks` todos los handlers del orquestador. */
export function stripHooks(settings) {
  if (!settings.hooks) return;
  for (const [event, groups] of Object.entries(settings.hooks)) {
    const kept = [];
    for (const g of groups) {
      const hooks = (g.hooks || []).filter((h) => !isOurHandler(h));
      if (hooks.length) kept.push({ ...g, hooks });
    }
    if (kept.length) settings.hooks[event] = kept;
    else delete settings.hooks[event];
  }
  if (Object.keys(settings.hooks).length === 0) delete settings.hooks;
}

/**
 * @param {object} existing   contenido actual de settings.json ({} si no existe)
 * @param {object} fragment   hooks, permissions, env, attribution propuestos
 * @param {object} [opts]     { prevRecord, scalars: {'permissions.defaultMode': 'acceptEdits'}, extraAllow: [] , shellHooks: bool }
 * @returns {{settings: object, record: object, conflicts: string[]}}
 */
export function mergeSettings(existing, fragment, opts = {}) {
  const settings = clone(existing || {});
  const prev = opts.prevRecord || { permissions: {}, env: [], scalars: [] };
  const record = { permissions: { allow: [], ask: [], deny: [] }, env: [], scalars: [] };
  const conflicts = [];

  // hooks: se reemplazan siempre los nuestros, se conservan los del usuario
  stripHooks(settings);
  settings.hooks = settings.hooks || {};
  for (const [event, groups] of Object.entries(fragment.hooks || {})) {
    settings.hooks[event] = settings.hooks[event] || [];
    for (const g of groups) {
      const group = clone(g);
      if (opts.shellHooks) {
        for (const h of group.hooks) {
          if (h.args) {
            h.command = `node "${h.args[0]}"`;
            delete h.args;
          }
        }
      }
      settings.hooks[event].push(group);
    }
  }

  // permisos: añadir solo los que faltan; recordar los añadidos (o ya añadidos antes por nosotros)
  const perms = { ...(fragment.permissions || {}) };
  if (opts.extraAllow && opts.extraAllow.length) perms.allow = [...(perms.allow || []), ...opts.extraAllow];
  settings.permissions = settings.permissions || {};
  for (const list of ['allow', 'ask', 'deny']) {
    const wanted = perms[list] || [];
    if (!wanted.length) continue;
    settings.permissions[list] = settings.permissions[list] || [];
    for (const rule of wanted) {
      const present = settings.permissions[list].includes(rule);
      const wasOurs = (prev.permissions && prev.permissions[list]) || [];
      if (!present) {
        settings.permissions[list].push(rule);
        record.permissions[list].push(rule);
      } else if (wasOurs.includes(rule)) record.permissions[list].push(rule);
    }
  }
  // permisos añadidos antes por nosotros que ya no se proponen: se retiran
  for (const list of ['allow', 'ask', 'deny']) {
    const oldOurs = (prev.permissions && prev.permissions[list]) || [];
    const stillWanted = new Set(perms[list] || []);
    for (const rule of oldOurs) {
      if (!stillWanted.has(rule) && settings.permissions[list]) {
        settings.permissions[list] = settings.permissions[list].filter((r) => r !== rule);
      }
    }
  }

  // env: nunca sobrescribir
  for (const [k, v] of Object.entries(fragment.env || {})) {
    settings.env = settings.env || {};
    if (!(k in settings.env)) {
      settings.env[k] = v;
      record.env.push(k);
    } else if ((prev.env || []).includes(k)) {
      settings.env[k] = v;
      record.env.push(k);
    } else if (String(settings.env[k]) !== String(v)) conflicts.push(`env.${k} ya está definido (${settings.env[k]}); se conserva`);
  }

  // escalares (attribution.commit, permissions.defaultMode, ...): solo si no existen
  const scalars = { ...(opts.scalars || {}) };
  for (const [k, v] of Object.entries(fragment.attribution || {})) scalars[`attribution.${k}`] = v;
  for (const [pathStr, value] of Object.entries(scalars)) {
    const current = get(settings, pathStr);
    if (current === undefined) {
      set(settings, pathStr, value);
      record.scalars.push(pathStr);
    } else if ((prev.scalars || []).includes(pathStr)) {
      set(settings, pathStr, value);
      record.scalars.push(pathStr);
    } else if (JSON.stringify(current) !== JSON.stringify(value)) conflicts.push(`${pathStr} ya está definido; se conserva`);
  }

  // escalares registrados antes y no pedidos ahora: se conservan en el registro (para poder revertirlos)
  for (const k of prev.scalars || []) if (!record.scalars.includes(k) && get(settings, k) !== undefined) record.scalars.push(k);

  // limpieza de contenedores vacíos
  if (settings.permissions && Object.values(settings.permissions).every((v) => Array.isArray(v) && v.length === 0)) delete settings.permissions;
  else if (settings.permissions) for (const l of ['allow', 'ask', 'deny']) if (Array.isArray(settings.permissions[l]) && !settings.permissions[l].length) delete settings.permissions[l];
  if (settings.hooks && Object.keys(settings.hooks).length === 0) delete settings.hooks;
  return { settings, record, conflicts };
}

/** Revierte lo que registró `record` y los hooks marcados. */
export function unmergeSettings(existing, record) {
  const settings = clone(existing || {});
  stripHooks(settings);
  for (const list of ['allow', 'ask', 'deny']) {
    const ours = (record && record.permissions && record.permissions[list]) || [];
    if (settings.permissions && Array.isArray(settings.permissions[list])) {
      settings.permissions[list] = settings.permissions[list].filter((r) => !ours.includes(r));
      if (!settings.permissions[list].length) delete settings.permissions[list];
    }
  }
  if (settings.permissions && Object.keys(settings.permissions).length === 0) delete settings.permissions;
  for (const k of (record && record.env) || []) {
    if (settings.env) {
      delete settings.env[k];
      if (!Object.keys(settings.env).length) delete settings.env;
    }
  }
  for (const p of (record && record.scalars) || []) unset(settings, p);
  return settings;
}
