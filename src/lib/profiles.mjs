// Perfiles de coste: ajustan de una vez modelos, esfuerzo, límites y ruta de planificación.
import path from 'node:path';
import { CORE, readJson } from './util.mjs';

export const loadProfiles = () => readJson(path.join(CORE, 'defaults', 'profiles.json'));
export const profileNames = () => Object.keys(loadProfiles());

/** Aplica un perfil a la configuración (mutándola). Conserva los agentes de paquetes y lo que el perfil no gestiona. */
export function applyProfile(cfg, name, defaults) {
  const profiles = loadProfiles();
  const p = profiles[name];
  if (!p) throw new Error(`Perfil desconocido: "${name}". Disponibles: ${Object.keys(profiles).join(', ')}`);

  cfg.profile = name;
  cfg.models = cfg.models || {};
  cfg.models.tiers = { ...p.models.tiers };
  cfg.models.agents = cfg.models.agents || {};
  // los agentes del núcleo vuelven a su valor por defecto y encima se aplican los del perfil
  for (const [agent, value] of Object.entries(defaults.models.agents)) cfg.models.agents[agent] = value;
  for (const [agent, value] of Object.entries(p.models.agents || {})) if (cfg.models.agents[agent] !== undefined) cfg.models.agents[agent] = value;

  const managedEffort = new Set([...Object.keys(defaults.effort || {}), ...Object.values(profiles).flatMap((x) => Object.keys(x.effort || {}))]);
  cfg.effort = cfg.effort || {};
  for (const k of managedEffort) delete cfg.effort[k];
  Object.assign(cfg.effort, p.effort || {});

  cfg.limits = { ...(cfg.limits || {}), ...(p.limits || {}) };
  cfg.routing = { ...(cfg.routing || {}), ...(p.routing || {}) };
  return p;
}
