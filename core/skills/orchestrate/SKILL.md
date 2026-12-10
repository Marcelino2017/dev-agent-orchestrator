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
0. **Git**: mira la rama y los cambios sin guardar. En `main`/`master`, avisa al usuario y ofrece una rama nueva antes de tocar código; nunca descartes su trabajo.
4. **Plan** solo si es `complex`: delega en `architect` (pasos, archivos, riesgos, cómo revertir y criterio de terminado), preséntalo y **espera la aprobación** antes de implementar.
5. **Ejecutar**: `developer` (y `db-specialist` / `devops` según la tarea). Instrucciones concretas, rutas conocidas, respuesta compacta.
6. **Validar** con los comandos de prueba/lint/build del proyecto. Si falla, corrige y repite; si falla dos veces, para, explica el problema y consulta. Si no puedes verificar algo, dilo.
7. **Revisión adicional** solo si es `complex`, toca seguridad/datos o el cambio es amplio: `reviewer` y/o `security-auditor`.
8. **Cierre**: qué cambió, qué archivos tocaste, cómo lo verificaste y qué queda pendiente; aparte, recomendaciones breves si aportan valor.

Restricciones: pedir confirmación en los casos de "Seguridad y consulta" del CLAUDE.md (archivos críticos, datos, irreversibles, dudas de alcance); no desplegar; no leer secretos; respetar límites de delegación.
