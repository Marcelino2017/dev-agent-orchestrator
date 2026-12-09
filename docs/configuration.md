# Referencia de configuración

Archivo: `.claude/orchestrator/orchestrator.config.json` (tuyo; `update` nunca pisa tus valores).

| Clave | Por defecto | Descripción |
|---|---|---|
| `enabled` | `true` | `false` vuelve inertes los hooks (usa `orchestrator disable` para además retirar el bloque de CLAUDE.md) |
| `autonomy.level` | `full` | `full`: resolver sin confirmar salvo acciones destructivas. `guided`: preguntar ante ambigüedades; además el instalador no fija `acceptEdits` |
| `models.tiers` | economy=haiku, balanced=sonnet, premium=opus | Alias o IDs completos (`claude-opus-5-5`) |
| `models.agents.<agente>` | ver defaults | Un nivel (`premium`) o un valor literal (`opus`, `inherit`) |
| `effort.<agente>` | `architect: high` | `low`, `medium`, `high`, `xhigh`, `max` (según modelo) |
| `limits.maxSubagentsPerTurn` | 6 | Delegaciones por solicitud |
| `limits.maxIdenticalDelegations` | 2 | Misma tarea al mismo agente más de N veces ⇒ bloqueo |
| `limits.maxSessionTokens` | 0 | Presupuesto facturable (entrada+salida+escritura de caché) para delegar; 0 = sin límite |
| `limits.maxReviewRounds` | 2 | Referencia para el flujo de revisión |
| `limits.contextInjectionMaxChars` | 900 | Tope de la inyección por solicitud |
| `agents.disabled` | `[]` | Agentes que no se instalan ni se sugieren |
| `skills.disabled` / `skills.extra` | `[]` | Quitar o añadir skills sobre las detectadas |
| `guard.allowOutsideProject` / `allowedPaths` | `false` / `[]` | Excepciones a la regla de rutas |
| `guard.extraAskPatterns` | `[]` | Regex adicionales que piden confirmación en Bash |
| `ledger.enabled` | `true` | Registro de consumo |

Tras editar a mano modelos, agentes o skills: `orchestrator update`.
