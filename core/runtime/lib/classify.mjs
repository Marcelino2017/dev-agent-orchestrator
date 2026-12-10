// Clasificador de solicitudes SIN llamadas a modelos: reglas deterministas (coste 0 tokens).
// Decide complejidad, banderas de especialidad y ruta de agentes sugerida.

const strip = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const ACTION = /\b(implement\w*|crea\w*|agrega\w*|anade\w*|arregla\w*|corrige\w*|soluciona\w*|resuelve\w*|refactoriza\w*|optimiza\w*|migra\w*|elimina\w*|borra\w*|renombra\w*|actualiza\w*|cambia\w*|modifica\w*|desarrolla\w*|construye\w*|escribe\w*|integra\w*|configura\w*|depura\w*|disena\w*|planifica\w*|propon\w*|evalua\w*|mejora\w*|extrae\w*|separa\w*|divide\w*|unifica\w*|convierte\w*|reemplaza\w*|mueve|expon\w*|habilita\w*|soporta\w*|haz|hacer|necesito|quiero que|design\w*|plan|propose|improve|extract|split|replace|move|support|enable|fix\w*|add|create|refactor\w*|optimi[sz]e|migrate|remove|delete|rename|update|change|build|write|develop|integrate|configure|debug\w*|make|need)\b/;
const DEV_NOUN = /\b(error|bug|falla|fallo|excepcion|exception|test|prueba|endpoint|ruta|route|controlador|controller|componente|component|modelo|model|migracion|migration|query|consulta|api|funcion|function|clase|class|servicio|service|modulo|module|pantalla|formulario|form|vista|view)\b/;
const QUESTION = /^(que|como|por que|porque|cual|cuales|cuando|donde|quien|explica\w*|what|how|why|which|when|where|who|explain)\b/;

// Petición de commit: se atiende con la skill commit-standard y el agente barato "committer", sin la ruta de desarrollo.
// "commit" como verbo o petición explícita; no como sustantivo dentro de otra tarea ("arregla el bug del commit").
const COMMIT_INTENT = /\b((haz|hacer|hagamos|crea|crear|prepara|preparar|genera|generar|realiza|realizar|redacta|redactar) (el |un |los |unos |mis |estos |nuestros )?(nuevos? )?commits?|comitea\w*|commitea\w*|comiteo|guarda (los |mis |estos )?cambios|deja (el trabajo|los cambios) listos?)\b|^commits?\b.{0,40}$/;
const COMMIT_BLOCK = /\b(revierte|deshaz|reset|revert|amend|rebase|cherry.?pick|squash|fusiona|merge|push)\b/;

// Uso del navegador: probar/validar en pantalla o consultar un sitio. Lo hace el agente barato "browser-tester".
const BROWSER_INTENT = /\b(navegador|browser|e2e|end.to.end|playwright|cypress|selenium)\b|\b(prueba\w*|valida\w*|verifica\w*|comprueba\w*|revisa\w*|busca\w*|abre|abrir|entra\w*|navega\w*|test\w*|check)\b[^.;\n]{0,60}?(\ben (la|una) (web|pagina|pantalla)\b|\ben el sitio\b|\blocalhost\b|https?:\/\/|\bwww\.|\b[a-z0-9-]+\.(com|co|net|org|io|app|dev)\b)/;
// verbos genéricos que no convierten una petición de navegador en una tarea de desarrollo
const GENERIC_ACTION = /^(haz|hacer|necesito|quiero que|make|need)$/;

const FLAGS = {
  security: /\b(auth\w*|login|password|contrasena|token|jwt|oauth|xss|csrf|sql injection|inyeccion|vulnerab\w*|permiso\w*|cifrad\w*|encrypt\w*|secret\w*|sanitiz\w*|cors|rbac|roles?)\b/,
  db: /\b(migracion\w*|migration\w*|schema|esquema|query|queries|consulta\w*|indice\w*|index\w*|postgres\w*|mysql|mariadb|sql|eloquent|orm|base de datos|database|tabla|seeder|transaccion\w*)\b/,
  devops: /\b(docker\w*|compose|ci\/cd|ci|cd|pipeline|deploy\w*|despliegue\w*|kubernetes|k8s|github actions|nginx|dokploy|cloudpanel|terraform)\b/,
  docs: /\b(documenta\w*|readme|changelog|docstring|jsdoc|phpdoc|documentacion)\b/,
  perf: /\b(lent[oa]s?|rendimiento|performance|optimiza\w*|n\+1|memoria|latencia|cuello de botella|slow|cache)\b/,
  tests: /\b(tests?|pruebas?|tdd|cobertura|coverage|spec|phpunit|pest|jest|vitest|pytest)\b/,
  review: /\b(revisa\w*|review|code review|revision|auditoria|audita\w*)\b/
};

const COMPLEX =
  /\b(arquitectura|architecture|redisen\w*|redesign\w*|disena\w* (el|la|un|una) (sistema|modulo|arquitectura|plataforma)|desde cero|from scratch|multi.?tenant|microservicio\w*|migracion completa|plan de|planifica\w*|estrategia|trade.?off|escalab\w*|race condition|deadlock|incidente|produccion (caida|down)|root cause|causa raiz|evalua\w* (alternativas|opciones)|monolito|event sourcing|cqrs)\b/;
const TRIVIAL =
  /\b(typo|errata|texto|label|etiqueta|color|nombre de (la )?variable|renombra\w*|comentario|import|console\.log|log|espacios?|formato|format|indent\w*|rename|comment|traduce\w*|copy)\b/;
const PATHLIKE = /(`[^`]+`|[\w.-]+\/[\w./-]+|\b[\w-]+\.(php|js|ts|tsx|jsx|vue|py|rb|kt|java|rs|go|css|scss|json|ya?ml|md|sql)\b|\b[A-Z][a-z0-9]+[A-Z]\w+)/;

// Disparadores de agentes especializados (paquetes del registro o cfg.triggers).
// Palabras clave simples, sin regex del usuario: minúsculas, sin acentos, "*" = resto de la palabra.
export const TRIGGER_ROLES = ['implement', 'before', 'after'];
const KEYWORD_OK = /^[a-z0-9][a-z0-9 ./+*-]*$/;

export function isValidKeyword(k) {
  if (typeof k !== 'string') return false;
  const s = strip(k.trim());
  return s.length >= 2 && s.length <= 60 && KEYWORD_OK.test(s);
}

export function keywordRegex(k) {
  const s = strip(k.trim()).replace(/\s+/g, ' ');
  const body = s
    .replace(/[.+/-]/g, (c) => `\\${c}`)
    .replace(/\*/g, '\\w*')
    .replace(/ /g, '\\s+');
  return new RegExp(`(?<![a-z0-9])${body}(?![a-z0-9])`);
}

/** Agentes cuyos disparadores aparecen en el texto (ya normalizado con strip). */
export function matchTriggers(text, triggers = {}, disabled = new Set()) {
  const out = [];
  for (const [agent, t] of Object.entries(triggers || {})) {
    if (disabled.has(agent) || !t || !Array.isArray(t.keywords)) continue;
    const keyword = t.keywords.find((k) => isValidKeyword(k) && keywordRegex(k).test(text));
    if (keyword) out.push({ agent, role: TRIGGER_ROLES.includes(t.role) ? t.role : 'implement', keyword });
  }
  return out;
}

function applyTriggers(route, matches) {
  const r = route.slice();
  const implement = matches.filter((m) => m.role === 'implement').map((m) => m.agent);
  const before = matches.filter((m) => m.role === 'before').map((m) => m.agent);
  const after = matches.filter((m) => m.role === 'after').map((m) => m.agent);
  if (implement.length) {
    const i = r.indexOf('developer');
    if (i >= 0) r.splice(i, 1, ...implement);
    else {
      const t = r.indexOf('tester');
      r.splice(t >= 0 ? t : r.length, 0, ...implement);
    }
  }
  if (before.length) {
    const first = r.findIndex((a) => a === 'developer' || implement.includes(a));
    r.splice(first >= 0 ? first : r.length, 0, ...before);
  }
  if (after.length) {
    const t = r.indexOf('tester');
    r.splice(t >= 0 ? t + 1 : r.length, 0, ...after);
  }
  return [...new Set(r)];
}

/**
 * @param {string} prompt
 * @param {{disabledAgents?: string[], hasTestCommand?: boolean, planStandard?: boolean, triggers?: Record<string, {keywords: string[], role?: string}>}} [opts]
 */
export function classify(prompt, opts = {}) {
  const raw = (prompt || '').trim();
  const text = strip(raw);
  const disabled = new Set(opts.disabledAgents || []);
  const words = raw ? raw.split(/\s+/).length : 0;

  const out = { tier: 'chat', flags: [], route: [], matched: [], reason: '' };

  if (!raw || raw.startsWith('/')) {
    out.reason = raw ? 'comando' : 'vacío';
    return out;
  }

  const commitMatch = !COMMIT_BLOCK.test(text) && !(QUESTION.test(text) || raw.endsWith('?')) ? COMMIT_INTENT.exec(text) : null;
  let commitAlso = false;
  if (commitMatch) {
    // ¿solo commit, o una tarea de desarrollo y además el commit?
    const rest = text.replace(commitMatch[0], ' ');
    if (ACTION.test(rest) || (!QUESTION.test(text.replace(/^[¿¡\s]+/, "")) && BROWSER_INTENT.test(rest))) commitAlso = true;
    else {
      out.flags = ['commit'];
      out.commitOnly = true;
      out.reason = 'solicitud de commit';
      if (!disabled.has('committer')) {
        out.tier = 'standard';
        out.route = ['committer'];
      } else out.tier = 'trivial'; // sin agente: lo hace el hilo principal con la skill, sin subagentes
      return out;
    }
  }

  // ¿usar el navegador? solo eso (consulta o prueba) o además una tarea de desarrollo
  const browserMatch = QUESTION.test(text.replace(/^[¿¡\s]+/, "")) ? null : BROWSER_INTENT.exec(text); // "¿qué navegador…?" es una consulta
  let browserAlso = false;
  if (browserMatch) {
    const devActions = (text.replace(browserMatch[0], ' ').match(new RegExp(ACTION.source, 'g')) || []).filter((w) => !GENERIC_ACTION.test(w));
    if (devActions.length) browserAlso = true;
    else {
      out.flags = ['browser'];
      out.browserOnly = true;
      out.reason = 'prueba o consulta en el navegador';
      if (!disabled.has('browser-tester')) {
        out.tier = 'standard';
        out.route = ['browser-tester'];
      } else out.tier = 'trivial'; // sin agente: lo hace el hilo principal con la skill browser-testing
      if (commitAlso && !disabled.has('committer')) out.route.push('committer');
      return out;
    }
  }

  const actionCount = (text.match(new RegExp(ACTION.source, 'g')) || []).length;
  const hasAction = actionCount > 0;
  const flags = Object.entries(FLAGS)
    .filter(([, re]) => re.test(text))
    .map(([k]) => k);
  out.flags = flags;

  const matches = matchTriggers(text, opts.triggers, disabled);
  const isQuestion = QUESTION.test(text) || raw.endsWith('?');
  if (!hasAction && (isQuestion || (!matches.length && !DEV_NOUN.test(text)))) {
    out.reason = 'consulta sin cambios';
    return out;
  }

  const complex = COMPLEX.test(text) || words > 80 || (actionCount >= 3 && words > 40);
  const risky = flags.some((f) => ['db', 'security', 'devops'].includes(f));
  const hasPath = PATHLIKE.test(raw);

  if (complex) {
    out.tier = 'complex';
    out.reason = 'indicadores de diseño/alcance amplio';
  } else if (!risky && ((words <= 20 && TRIVIAL.test(text)) || (words <= 8 && hasPath && hasAction))) {
    out.tier = 'trivial';
    out.reason = 'cambio acotado';
  } else {
    out.tier = 'standard';
    out.reason = 'implementación o corrección normal';
  }

  if (matches.length && out.tier === 'trivial') {
    out.tier = 'standard';
    out.reason = 'agente especializado por disparador';
  }

  out.route = buildRoute(out.tier, flags, hasPath, disabled, !!opts.hasTestCommand, !!opts.planStandard);
  if (matches.length) {
    out.route = applyTriggers(out.route, matches);
    out.matched = matches;
  }
  if (browserAlso) {
    // tras implementar (y las pruebas unitarias), validar en el navegador
    out.flags = [...out.flags, 'browser'];
    if (!disabled.has('browser-tester') && !out.route.includes('browser-tester')) {
      const t = out.route.indexOf('tester');
      out.route.splice(t >= 0 ? t + 1 : out.route.length, 0, 'browser-tester');
    }
  }
  if (commitAlso) {
    out.flags = [...out.flags, 'commit'];
    if (!disabled.has('committer') && !out.route.includes('committer')) out.route.push('committer');
  }
  return out;
}

function buildRoute(tier, flags, hasPath, disabled, hasTestCommand, planStandard = false) {
  if (tier === 'trivial') return [];
  const r = [];
  const add = (a) => {
    if (!disabled.has(a) && !r.includes(a)) r.push(a);
  };
  if (tier === 'complex') {
    if (!hasPath) add('explorer');
    add('architect');
  } else {
    if (!hasPath) add('explorer');
    if (planStandard) add('architect'); // perfil "calidad": el diseño también en tareas normales
  }

  if (flags.includes('db')) add('db-specialist');
  if (flags.includes('devops')) add('devops');
  add('developer');
  if (hasTestCommand || flags.includes('tests') || tier === 'complex') add('tester');
  if (flags.includes('security')) add('security-auditor');
  if (tier === 'complex' || flags.includes('review') || flags.includes('perf')) add('reviewer');
  if (flags.includes('docs')) add('doc-writer');
  return r;
}

export function describeRoute(result) {
  if (result.tier === 'trivial') return 'ruta directa, sin subagentes';
  return result.route.join(' → ');
}
