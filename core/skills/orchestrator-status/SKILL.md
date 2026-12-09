---
name: orchestrator-status
description: Muestra el estado del orquestador y el consumo de tokens por modelo, agente y tarea. Úsalo con /orchestrator-status.
disable-model-invocation: true
allowed-tools: Bash(node .claude/orchestrator/bin/status.mjs *)
---
Ejecuta `node .claude/orchestrator/bin/status.mjs` (admite `--json`, `--session <id>`, `--tasks N`) y presenta el resultado de forma resumida: estado (activo/desactivado), modelos asignados, límites y los mayores consumos. No interpretes más de lo que muestran los datos; indica que son cifras aproximadas de transcripciones locales.
