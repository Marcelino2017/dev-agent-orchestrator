#!/usr/bin/env node
// Resumen del orquestador: estado, límites y consumo de tokens por modelo, agente y tarea.
//   node status.mjs [--json] [--session <id>] [--tasks N]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readUsage, billable } from '../lib/ledger.mjs';
import { resolveModel } from '../lib/models.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const orch = path.resolve(here, '..');
const proj = process.env.CLAUDE_PROJECT_DIR || path.resolve(orch, '..', '..');
process.env.CLAUDE_PROJECT_DIR = proj;

const args = process.argv.slice(2);
const flag = (n) => args.includes(n);
const val = (n, d) => (args.includes(n) ? args[args.indexOf(n) + 1] : d);

let cfg = {};
try {
  cfg = JSON.parse(fs.readFileSync(path.join(orch, 'orchestrator.config.json'), 'utf8'));
} catch {
  /* sin config */
}

let rows = [];
try {
  rows = readUsage(proj);
} catch {
  /* sin datos */
}
const session = val('--session');
if (session) rows = rows.filter((r) => r.session === session);

const agg = (key) => {
  const m = new Map();
  for (const r of rows) {
    const k = typeof key === 'function' ? key(r) : r[key];
    const a = m.get(k) || { in: 0, out: 0, cr: 0, cw: 0, calls: 0 };
    a.in += r.in; a.out += r.out; a.cr += r.cr; a.cw += r.cw; a.calls++;
    m.set(k, a);
  }
  return [...m.entries()].map(([k, v]) => ({ key: k, ...v, billable: v.in + v.out + v.cw })).sort((a, b) => b.billable - a.billable);
};

const byModel = agg('model');
const byAgent = agg('agent');
const byTask = agg((r) => `${r.session?.slice(0, 8) || '-'}/${r.task || '-'}`).slice(0, Number(val('--tasks', 8)));

if (flag('--json')) {
  console.log(JSON.stringify({ enabled: cfg.enabled !== false, limits: cfg.limits, byModel, byAgent, byTask }, null, 2));
  process.exit(0);
}

const fmt = (n) => n.toLocaleString('en-US');
const table = (title, list) => {
  console.log(`\n${title}`);
  if (!list.length) return console.log('  (sin datos todavía)');
  for (const r of list) console.log(`  ${String(r.key).padEnd(34)} facturable ${fmt(r.billable).padStart(11)}  (entrada ${fmt(r.in)}, salida ${fmt(r.out)}, caché-escritura ${fmt(r.cw)}, caché-lectura ${fmt(r.cr)}, mensajes ${r.calls})`);
};

console.log(`Orquestador: ${cfg.enabled === false ? 'DESACTIVADO' : 'activo'}  |  autonomía: ${cfg.autonomy?.level ?? 'full'}`);
const agents = Object.keys(cfg.models?.agents || {});
if (agents.length) console.log(`Modelos: ${agents.map((a) => `${a}=${resolveModel(cfg, a)}`).join(', ')}`);
console.log(`Límites: ${JSON.stringify(cfg.limits || {})}`);
table('Por modelo', byModel);
table('Por agente', byAgent);
table('Por tarea (más costosas)', byTask);
console.log('\nNota: cifras aproximadas a partir de las transcripciones locales. Para facturación usa /usage en Claude Code.');
