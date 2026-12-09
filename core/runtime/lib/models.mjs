// Resolución de modelos: agente -> nivel (tier) -> alias/ID de modelo.
// La configuración nunca toca la arquitectura: solo cambia este mapa.

/** Devuelve el alias o ID de modelo para un agente según la configuración. */
export function resolveModel(cfg, agentName) {
  const models = (cfg && cfg.models) || {};
  const tiers = models.tiers || {};
  const assigned = (models.agents || {})[agentName] ?? 'balanced';
  return tiers[assigned] ?? assigned; // permite tier ("premium") o valor literal ("opus", "claude-opus-5-5", "inherit")
}

export function resolveEffort(cfg, agentName) {
  return ((cfg && cfg.effort) || {})[agentName] ?? null;
}

const ALIASES = new Set(['sonnet', 'opus', 'haiku', 'fable', 'inherit']);

/** true si el valor parece un alias conocido o un ID completo de modelo. */
export function looksLikeModel(value) {
  return typeof value === 'string' && (ALIASES.has(value) || /^claude-[a-z0-9.-]+$/.test(value));
}

export const EFFORTS = new Set(['low', 'medium', 'high', 'xhigh', 'max']);
