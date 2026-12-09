# Arquitectura

El orquestador es una capa de configuración **nativa de Claude Code**, instalada por proyecto. No es un servidor ni un motor externo: reutiliza subagentes, skills, hooks, `CLAUDE.md` y permisos que Claude Code ya soporta.

## Capas

| Capa | Qué contiene | Dónde vive en el proyecto |
|---|---|---|
| **Core** | Reglas de ejecución (bloque de `CLAUDE.md`), hooks (clasificación, seguridad, límites, registro de tokens), configuración | `CLAUDE.md`, `.claude/settings.json`, `.claude/orchestrator/` |
| **Agents** | Subagentes especialistas con modelo y herramientas acotados | `.claude/agents/*.md` |
| **Skills** | Conocimiento por tecnología y flujos, cargados bajo demanda | `.claude/skills/<nombre>/SKILL.md` |

## Flujo de una solicitud

```
Solicitud del usuario
  │
  ├─ [hook UserPromptSubmit] classify.mjs (reglas locales, 0 tokens de modelo)
  │     └─ inyecta 1 línea: complejidad, ruta sugerida, banderas, comando de pruebas
  │
  ▼
Hilo principal (modelo de la sesión) — sigue el bloque de CLAUDE.md
  ├─ trivial  → ejecuta directamente
  ├─ standard → explorer? → developer (+db/devops) → tester
  └─ complex  → explorer? → architect → developer… → tester → reviewer (+security)
        │
        ├─ [hook PreToolUse] guard.mjs: seguridad (secretos, destructivos, fuera del proyecto)
        │                    y límites (subagentes por turno, bucles, presupuesto)
        ├─ [hook Stop] gate.mjs: exige pruebas si se editó código (1 vez por turno)
        └─ [hooks Stop/SubagentStop] ledger.mjs: tokens por modelo/agente/tarea
```

`SessionStart` inyecta además un perfil compacto del proyecto (stack, comandos de prueba, agentes y límites), recalculado solo si cambian los archivos de configuración.

## Selección de modelos

Claude Code no permite que un hook cambie el modelo del hilo principal. La selección dinámica se logra **delegando** en subagentes cuyo frontmatter fija `model` (`haiku`, `sonnet`, `opus`, `fable` o un ID completo). Esos valores se generan desde `orchestrator.config.json` (niveles `economy/balanced/premium` → alias), de modo que cambiar un modelo es editar configuración y ejecutar `orchestrator update` (o `orchestrator models set …`). El hilo principal puede además pasar `model` en una delegación concreta para escalar puntualmente.

## Agentes (y por qué no hay más)

`explorer` (económico, solo lectura) · `architect` (premium, solo lectura) · `developer` · `db-specialist` · `tester` · `reviewer` · `security-auditor` · `devops` · `doc-writer`, más `orchestrator` (agente principal opcional, `claude --agent orchestrator`).

El clasificador no es un agente (es código determinista). Backend y frontend son un único `developer` más skills por tecnología; rendimiento se cubre en `reviewer` y `db-specialist`. Ver ADR-0007.

## Seguridad y límites

Capa nativa (`permissions` allow/ask/deny, `defaultMode: acceptEdits`) + hook `guard.mjs` (ver `security.md`). La delegación está limitada a profundidad 1 (`CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH=1`), máximo de subagentes por turno, detección de delegaciones idénticas repetidas y presupuesto opcional de tokens.

## Instalación

`orchestrator install|update|uninstall` copia/renderiza archivos, fusiona `settings.json` y gestiona un bloque delimitado en `CLAUDE.md`. Un manifiesto (`.install-manifest.json`) registra hashes y exactamente qué claves se añadieron, lo que permite actualizar sin pisar ediciones del usuario y desinstalar restaurando el estado original.

## Estructura del repositorio

```
bin/orchestrator.mjs        CLI
src/                        instalador (sync, settings, claudemd, doctor)
core/runtime/               lo que se copia al proyecto: hooks/, lib/, bin/
core/agents/                plantillas de agentes ({{model}}, {{effort}})
core/skills/                skills core y por tecnología (+ skills.json)
core/claude-md/block.md     bloque gestionado de CLAUDE.md
core/settings.fragment.json hooks, permisos, env y attribution
core/defaults/              configuración por defecto
docs/ examples/ test/
```
