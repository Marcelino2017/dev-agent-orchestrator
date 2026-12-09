# Registro de decisiones arquitectónicas (ADR)

| ADR | Decisión |
|---|---|
| [0001](0001-instalacion-nativa-por-proyecto.md) | Instalación nativa por proyecto en `.claude/` (no motor externo ni plugin como vía principal) |
| [0002](0002-clasificador-determinista.md) | Clasificación con reglas locales, sin llamadas a modelos |
| [0003](0003-seleccion-de-modelos-por-subagentes.md) | La selección dinámica de modelos se hace delegando en subagentes |
| [0004](0004-hooks-en-nodejs.md) | Hooks e instalador en Node.js sin dependencias |
| [0005](0005-manifiesto-y-fusion-no-destructiva.md) | Manifiesto, marcadores y fusión no destructiva para instalar/actualizar/desinstalar |
| [0006](0006-modelo-de-autonomia.md) | Autonomía = permisos nativos + guardián + límites; sin `bypassPermissions` |
| [0007](0007-roster-minimo-de-agentes.md) | Roster mínimo: un `developer` + skills por tecnología |
| [0008](0008-registro-de-consumo-aproximado.md) | Registro de consumo desde transcripciones, como mejor esfuerzo |
| [0009](0009-delegacion-sin-anidar.md) | Delegación de profundidad 1 y límites por turno |
| [0010](0010-registro-de-paquetes.md) | Registro de agentes/orquestadores en `registry/` e instalación con `npx` |

Formato: Contexto → Decisión → Alternativas → Consecuencias. Estado: Aceptada salvo indicación.
