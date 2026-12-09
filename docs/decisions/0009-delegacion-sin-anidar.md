# ADR-0009: Delegación de profundidad 1

**Contexto.** Por defecto los subagentes pueden crear sus propios subagentes (hasta tres niveles). Eso multiplica contexto y coste y habilita bucles.

**Decisión.** `CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH=1` en `settings.json`, `disallowedTools: Agent` en los agentes que escriben y límites por turno en el guardián (`maxSubagentsPerTurn`, `maxIdenticalDelegations`).

**Alternativas.** Permitir anidación para tareas grandes (más autonomía interna, menos control de coste).

**Consecuencias.** Toda coordinación pasa por el hilo principal, que ve los resultados y decide. Para una tarea muy grande se divide en turnos o se sube el límite conscientemente.
