import test from 'node:test';
import assert from 'node:assert/strict';
import { classify } from '../core/runtime/lib/classify.mjs';

test('consultas y charla no generan ruta', () => {
  assert.equal(classify('¿Cómo funciona el middleware de autenticación?').tier, 'chat');
  assert.equal(classify('hola').tier, 'chat');
  assert.equal(classify('explica la diferencia entre let y const').tier, 'chat');
  assert.equal(classify('/clear').tier, 'chat');
});

test('cambios acotados son triviales y van por ruta directa', () => {
  const r = classify('cambia el texto del botón en resources/js/Header.vue');
  assert.equal(r.tier, 'trivial');
  assert.deepEqual(r.route, []);
});

test('implementaciones normales son standard con explorer si no hay rutas', () => {
  const r = classify('agrega un endpoint para exportar pedidos a CSV con filtros por fecha');
  assert.equal(r.tier, 'standard');
  assert.deepEqual(r.route.slice(0, 2), ['explorer', 'developer']);
});

test('con rutas conocidas se omite explorer', () => {
  const r = classify('corrige el error de validación en app/Http/Requests/StoreOrder.php cuando falta el campo email');
  assert.equal(r.tier, 'standard');
  assert.ok(!r.route.includes('explorer'));
});

test('arquitectura y diseño son complex con architect antes de developer', () => {
  const r = classify('diseña la arquitectura para pasar el monolito a multi-tenant con base de datos por cliente');
  assert.equal(r.tier, 'complex');
  assert.ok(r.route.indexOf('architect') < r.route.indexOf('developer'));
  assert.ok(r.route.includes('reviewer'));
});

test('banderas: seguridad, base de datos y devops añaden especialistas', () => {
  const r = classify('implementa login con JWT y una migración para la tabla de sesiones, y dockeriza el servicio');
  assert.ok(r.flags.includes('security') && r.flags.includes('db') && r.flags.includes('devops'));
  assert.ok(r.route.includes('security-auditor'));
  assert.ok(r.route.includes('db-specialist'));
  assert.ok(r.route.includes('devops'));
  assert.notEqual(r.tier, 'trivial');
});

test('agentes deshabilitados no se sugieren', () => {
  const r = classify('implementa la exportación de reportes en el módulo de ventas', { disabledAgents: ['explorer', 'tester'], hasTestCommand: true });
  assert.ok(!r.route.includes('explorer'));
  assert.ok(!r.route.includes('tester'));
});

test('tester se añade cuando hay comando de pruebas', () => {
  const r = classify('arregla el bug del cálculo de impuestos en `TaxService`', { hasTestCommand: true });
  assert.ok(r.route.includes('tester'));
});

test('disparadores: insertan agentes especializados según su rol', () => {
  const triggers = {
    'framework-migrator': { keywords: ['a la version', 'vue 2 a vue 3', 'migra* de version'], role: 'implement' },
    'perf-profiler': { keywords: ['perfila*'], role: 'before' },
    a11y: { keywords: ['accesibilidad'], role: 'after' }
  };
  let r = classify('actualiza el proyecto a la versión 11 de Laravel', { triggers, hasTestCommand: true });
  assert.equal(r.tier, 'standard');
  assert.ok(r.route.includes('framework-migrator') && !r.route.includes('developer'), r.route.join());
  assert.equal(r.matched[0].keyword, 'a la version');

  // sin verbo de acción, el disparador basta para tratarlo como tarea
  r = classify('pasa el frontend de Vue 2 a Vue 3', { triggers });
  assert.ok(r.route.includes('framework-migrator'));

  r = classify('perfila y optimiza el endpoint de pedidos y revisa la accesibilidad del formulario', { triggers, hasTestCommand: true });
  assert.ok(r.route.indexOf('perf-profiler') < r.route.indexOf('developer'));
  assert.ok(r.route.indexOf('a11y') > r.route.indexOf('tester'));

  // preguntas, palabras parciales y agentes desactivados no disparan
  assert.equal(classify('¿vale la pena subir a la versión 11?', { triggers }).tier, 'chat');
  assert.deepEqual(classify('agrega una migración a la tabla users', { triggers }).matched, []);
  assert.deepEqual(classify('migra de version el proyecto', { triggers, disabledAgents: ['framework-migrator'] }).matched, []);
});
