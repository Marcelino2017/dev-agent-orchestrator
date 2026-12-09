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
