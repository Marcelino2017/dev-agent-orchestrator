# Optimización de tokens

| Estrategia | Mecanismo |
|---|---|
| No enviar el contexto completo | Grep/Glob antes de Read; `explorer` devuelve punteros, no archivos; skills cargadas bajo demanda |
| Leer solo archivos relevantes | La ruta sugerida omite `explorer` cuando el usuario ya nombró rutas/símbolos |
| Delegar lo sencillo a modelos económicos | `explorer` y `doc-writer` en `economy`; implementación en `balanced`; `architect` en `premium` solo para `complex` |
| Reutilizar análisis | `bin/cache.mjs`: resumen + hashes de archivos; `fresh` si nada cambió, `stale` si cambió |
| Evitar repetición | Perfil del proyecto inyectado una vez por sesión; reglas fijas en CLAUDE.md (que Claude Code cachea) |
| Perfil compacto | `project-profile.json` cacheado por firma de archivos marcadores |
| Menos comunicación entre agentes | Instrucciones específicas con rutas; respuestas con tope de palabras; delegación sin anidar |
| Respuestas breves | Cada agente declara un máximo de palabras en su formato de salida |
| Escalar solo si hace falta | `architect` solo en `complex`; `model` puntual ante bloqueos |
| Límites configurables | `limits.maxSubagentsPerTurn`, `maxIdenticalDelegations`, `maxSessionTokens`, profundidad 1 |
| Registrar consumo | `ledger.mjs` → `state/usage.jsonl`; `/orchestrator-status` agrega por modelo, agente y tarea |

## Coste del propio orquestador

- Clasificación y seguridad: código local, **0 tokens de modelo**.
- Inyección por solicitud: una línea (< 900 caracteres, configurable); las consultas y charlas no inyectan nada.
- Bloque de CLAUDE.md: ~450 palabras, siempre presente (se beneficia del caché de prompt).
- Descripciones de agentes y skills: solo nombre y descripción cortos; el cuerpo se carga al usarse. Solo se instalan las skills del stack detectado.
- Si un proyecto no se beneficia, `orchestrator disable` deja los hooks inertes y retira el bloque de CLAUDE.md.

## Higiene de sesión (la palanca más grande)

`/clear` entre tareas no relacionadas; `/compact` con foco; modelo de sesión `sonnet` u `opusplan`; esfuerzo bajo para tareas sencillas (`/effort`).

## Medición

```bash
orchestrator status            # o /orchestrator-status en Claude Code
orchestrator status --json
```
Las cifras salen de las transcripciones locales (aproximadas). Para facturación usa `/usage`.
