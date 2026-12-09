---
name: stack-vue
description: Convenciones para Vue.js (Vue 3, Nuxt, Pinia): Composition API, props/emits tipados, composables y pruebas con Vitest. Úsala al tocar componentes Vue.
---
Revisa la versión de Vue en `package.json` y el estilo existente (Options API vs Composition API, `<script setup>`, JS vs TS). Respeta el que ya use el proyecto.

## Prácticas
- **Componentes pequeños** con una responsabilidad; props hacia abajo, eventos hacia arriba; `defineProps`/`defineEmits` tipados.
- **Estado**: local en el componente; compartido en Pinia solo cuando varios componentes lo necesiten; no duplicar estado derivado (usa `computed`).
- **Reactividad**: no desestructures objetos reactivos sin `toRefs`; limpia efectos/listeners en `onUnmounted`.
- **Composables** para lógica reutilizable (`useX`), sin acoplarlos a componentes concretos.
- **Plantillas**: `v-for` con `:key` estable; evita lógica pesada en la plantilla; accesibilidad básica (labels, roles).
- **Nuxt**: respeta la estructura de directorios y los composables de datos del framework.

## Validar
Vitest + Vue Test Utils si existen (`<pm> test`); lint y typecheck (`vue-tsc --noEmit`) si están configurados.
