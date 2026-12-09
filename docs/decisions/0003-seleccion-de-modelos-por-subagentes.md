# ADR-0003: Selección de modelos mediante subagentes

**Contexto.** Se pidió elegir automáticamente el modelo según la tarea. En Claude Code el modelo del hilo principal se fija por `/model`, `--model`, variable de entorno o settings; un hook o skill no puede cambiarlo por solicitud.

**Decisión.** Cada agente fija `model` en su frontmatter; el valor se genera desde `orchestrator.config.json` (niveles → alias o ID). El hilo principal delega según la ruta sugerida y puede pasar `model` en una delegación concreta (la precedencia documentada es: parámetro de la llamada > frontmatter > `CLAUDE_CODE_SUBAGENT_MODEL` > modelo del padre).

**Alternativas.** `CLAUDE_CODE_SUBAGENT_MODEL` global (un solo modelo para todos, pierde granularidad); cambiar de modelo con `/model` a mano (no es automático); `opusplan` como único mecanismo (solo separa plan/ejecución en el hilo principal).

**Consecuencias.** La configuración es la única fuente de verdad de modelos. El ahorro depende de que el hilo principal use un modelo económico (recomendado `sonnet`/`opusplan`; ver `model-strategy.md`). Si `CLAUDE_CODE_SUBAGENT_MODEL_FORCE=1` está activo, los `model` de los agentes se ignoran.
