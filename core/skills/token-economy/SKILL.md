---
name: token-economy
description: Reglas para minimizar tokens y coste: contexto mínimo, delegación barata, caché de análisis y respuestas compactas. Consúltala antes de explorar o delegar mucho trabajo.
---
## Principios
- **Contexto mínimo**: Grep/Glob antes de Read; lee rangos de líneas; no cargues el repositorio completo.
- **Modelo mínimo suficiente**: exploración, resúmenes y documentación -> `explorer`/`doc-writer` (económicos). Implementación -> `developer`. Diseño y decisiones críticas -> `architect`.
- **Reutiliza análisis**: antes de explorar, `node .claude/orchestrator/bin/cache.mjs get <tema>`. Si es `missing` o `stale`, explora y guarda: `echo "<resumen>" | node .claude/orchestrator/bin/cache.mjs save <tema> <archivos>`.
- **Comunicación breve**: pide a cada subagente un máximo de palabras; no repitas instrucciones ni contexto que ya tiene; no pegues archivos en el prompt, pasa rutas.
- **Salida acotada**: filtra logs y resultados de pruebas (últimas líneas, solo fallos).
- **Rutas directas**: un cambio trivial no justifica subagentes; el coste de delegar debe ser menor que el ahorro.
- **Escalado**: sube de modelo solo ante un bloqueo real (dos intentos fallidos o decisión arquitectónica), no por defecto.
- **Higiene de sesión**: `/clear` entre tareas no relacionadas; `/compact` con foco cuando la conversación crezca.

## Medir
`/orchestrator-status` muestra el consumo registrado por modelo, agente y tarea. Para facturación usa `/usage`.
