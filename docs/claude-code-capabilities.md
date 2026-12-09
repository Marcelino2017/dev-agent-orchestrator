# Capacidades de Claude Code verificadas (y sus límites)

Contrastado con la documentación oficial de Claude Code (subagentes, hooks, plugins, configuración de modelos, costes y settings) en diciembre de 2026. Los números de versión citados provienen de esa documentación; si tu Claude Code es más antiguo, ejecuta `orchestrator doctor` y consulta `/hooks`, `/agents` y `/status`.

## Qué se usa y por qué

| Mecanismo nativo | Uso en el orquestador | Estado |
|---|---|---|
| **Subagentes** (`.claude/agents/*.md`) | Especialistas con `model`, `effort`, `tools`/`disallowedTools`, `maxTurns` | Soportado. `model` acepta `sonnet`, `opus`, `haiku`, `fable`, ID completo o `inherit` |
| **Skills** (`.claude/skills/*/SKILL.md`) | Conocimiento por tecnología, cargado bajo demanda (solo nombre+descripción en contexto) | Soportado. `disable-model-invocation: true` para comandos manuales |
| **Hooks** (`settings.json`) | `SessionStart`, `UserPromptSubmit` (inyecta `additionalContext`), `PreToolUse` (`permissionDecision` allow/deny/ask), `Stop`, `SubagentStop` | Soportado. Forma exec (`command` + `args`) y shell |
| **CLAUDE.md** | Reglas de flujo, estándares, prohibiciones (lo cargan también los subagentes) | Soportado |
| **Permisos** (`permissions.allow/ask/deny`, `defaultMode`) | Autonomía con salvaguardas | Soportado |
| **`env` en settings** | `CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH=1` (sin delegación anidada) | Soportado |
| **`attribution`** | `commit` y `pr` vacíos: sin firmas automáticas | Soportado |
| **Configuración por proyecto** (`.claude/`) | Todo queda dentro del proyecto; nada global | Soportado |

## Qué NO es posible de forma nativa (y la alternativa adoptada)

1. **Cambiar el modelo del hilo principal desde un hook o skill por solicitud.** No existe. Alternativa: el hilo principal delega en subagentes con modelo fijo; el modelo de la sesión se elige con `/model`, `--model` o `model` en settings (`--session-model` del instalador). Recomendado: `sonnet` u `opusplan` (Opus en modo plan, Sonnet en ejecución).
2. **Clasificar con un modelo sin coste.** Alternativa: reglas locales deterministas (0 tokens). Es una heurística: puede equivocarse, y el hilo principal tiene la última palabra.
3. **Medición exacta de tokens por agente.** Claude Code ofrece `/usage` (autoridad para facturación), campos de línea de estado y OpenTelemetry. El registro local del orquestador lee las transcripciones JSONL (incluidas las de subagentes en `…/{sessionId}/subagents/agent-{id}.jsonl`); ese formato no es un contrato público, por lo que las cifras son aproximadas y degradan en silencio.
4. **Detener el turno principal al agotar el presupuesto.** Los hooks pueden denegar nuevas delegaciones, no abortar el hilo en curso. `limits.maxSessionTokens` limita la delegación.
5. **Activación "automática" sin intervención.** La activación es automática dentro del proyecto (hooks + `CLAUDE.md`), pero Claude Code pide aceptar la confianza de la carpeta antes de ejecutar hooks de proyecto, y las acciones fuera de las reglas `allow` siguen pidiendo permiso. No se usa `bypassPermissions`.
6. **Plugins para instalación por proyecto sin marketplace.** Un plugin es la unidad de distribución nativa, pero requiere marketplace o `--plugin-dir`; sus subagentes ignoran `hooks`, `mcpServers` y `permissionMode`. Se eligió instalación directa en `.claude/` (ADR-0001); empaquetar como plugin está en el roadmap.

## Variantes de ejecución

- **Modo estándar (por defecto)**: mantiene el prompt de sistema de Claude Code; el orquestador actúa vía `CLAUDE.md` + hooks.
- **Modo estricto (opcional)**: `claude --agent orchestrator`. El agente principal queda restringido a delegar solo en los agentes del proyecto. Ojo: el cuerpo de un agente **reemplaza** el prompt de sistema por defecto de Claude Code, por eso no es el modo por defecto.

## Lista de verificación en tu primera sesión real

1. Abre Claude Code en el proyecto y acepta la confianza de la carpeta.
2. `/hooks`: deben verse SessionStart, UserPromptSubmit, PreToolUse, Stop y SubagentStop.
3. `/agents`: nueve agentes con sus modelos.
4. Pide una tarea pequeña: debe aparecer contexto "[orquestador] …" y no debe pedir confirmación para editar.
5. Tras la tarea: `/orchestrator-status`.
Si algo no coincide, `orchestrator doctor` y `claude --debug-file ./debug.txt` ayudan a ver qué hook falló.
