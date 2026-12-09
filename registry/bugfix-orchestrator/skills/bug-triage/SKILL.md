---
name: bug-triage
description: Método para diagnosticar y corregir errores: reproducir, aislar, causa raíz, prueba de regresión. Úsalo al investigar un bug, una excepción o una regresión.
---
Método de triaje de errores:

1. **Datos de entrada**: mensaje de error exacto, traza, versión/commit, entorno y pasos. Si falta algo imposible de inferir, pregunta una sola vez.
2. **Reproducir antes de tocar código**: escribe primero una prueba que falle por el error. Sin reproducción no hay corrección verificable.
3. **Aislar**: reduce el caso (entrada mínima, una sola capa). Usa `git log -S` / `git blame` sobre las líneas sospechosas para encontrar el cambio que lo introdujo.
4. **Causa raíz**: explica por qué falla, no solo dónde. Comprueba si el mismo patrón existe en otros puntos (Grep) y corrígelos solo si comparten la causa.
5. **Corrección mínima**: el menor cambio que hace pasar la prueba sin romper otras. Nada de refactors oportunistas.
6. **Regresión**: la prueba del paso 2 queda en la suite. Ejecuta la suite completa del módulo afectado.
7. **Informe**: causa raíz en una frase, archivos tocados, prueba añadida, resultado.
