---
name: orchestrate
description: Fuerza el flujo completo del orquestador (clasificar, delegar, validar, resumir) para la tarea indicada. Úsalo con /orchestrate <tarea>.
disable-model-invocation: true
argument-hint: <tarea a realizar>
---
Tarea: $ARGUMENTS

Ejecuta el flujo del orquestador de forma autónoma:

1. **Contexto**: usa el perfil del proyecto inyectado (stack y comandos). Si falta, detecta el stack leyendo solo los archivos de configuración.
2. **Clasificar** (sin consultar a ningún modelo): `trivial` (cambio acotado, hazlo directo), `standard` (implementación normal), `complex` (diseño, varias capas, riesgo alto).
3. **Archivos mínimos**: busca con Grep/Glob; si hace falta explorar varios archivos, delega en `explorer`. Revisa antes la caché: `node .claude/orchestrator/bin/cache.mjs get <tema>`.
4. **Plan** solo si es `complex`: delega en `architect` y exige pasos con archivos y criterio de terminado.
5. **Ejecutar**: `developer` (y `db-specialist` / `devops` según la tarea). Instrucciones concretas, rutas conocidas, respuesta compacta.
6. **Validar** con los comandos de prueba/lint del proyecto. Si falla, corrige y repite (máximo 2 rondas).
7. **Revisión adicional** solo si es `complex`, toca seguridad/datos o el cambio es amplio: `reviewer` y/o `security-auditor`.
8. **Cierre**: 3-6 líneas con qué cambió, cómo se probó y qué queda pendiente.

Restricciones: no pedir confirmación salvo acciones destructivas o irreversibles; no desplegar; no leer secretos; respetar límites de delegación.
