# Referencia de configuración

Archivo: `.claude/orchestrator/orchestrator.config.json` (tuyo; `update` nunca pisa tus valores).

| Clave | Por defecto | Descripción |
|---|---|---|
| `enabled` | `true` | `false` vuelve inertes los hooks (usa `orchestrator disable` para además retirar el bloque de CLAUDE.md) |
| `autonomy.level` | `full` | `full`: resolver sin confirmar salvo los casos de consulta ([security.md](security.md#consulta-antes-de-cambios-con-riesgo)). `guided`: preguntar también ante ambigüedades; además el instalador no fija `acceptEdits` |
| `autonomy.planApproval` | `true` | En tareas `complex`, presentar un plan corto y esperar la aprobación antes de implementar |
| `git.protectedBranches` | `["main", "master"]` | Ramas en las que se avisa antes de cambiar código |
| `git.confirmOnProtectedBranch` | `true` | Pide confirmación en el primer cambio de archivos de cada sesión en una rama protegida |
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
| `guard.confirmCriticalChanges` | `true` | Pide confirmación antes de escribir archivos críticos: configuración, `.env`, dependencias, CI/CD, despliegue, migraciones, autenticación o permisos ([security.md](security.md#consulta-antes-de-cambios-con-riesgo)) |
| `guard.detectSecrets` | `true` | Avisa al abrir la sesión si hay secretos versionados en git y pide confirmación al escribir claves o tokens con formato reconocible |
| `guard.criticalPaths` | `[]` | Regex adicionales (sobre la ruta relativa al proyecto) de archivos que también requieren confirmación |
| `guard.blockAiMarks` | `true` | Bloquea marcas de agua de IA: trailers `Co-Authored-By` de una IA, "Generated with …", enlaces de atribución y frases como "generado por <IA>" en commits, PR y código escrito. También fija `includeCoAuthoredBy: false` en `settings.json` |
| `ledger.enabled` | `true` | Registro de consumo |
| `updates.check` | `true` | Avisa al iniciar sesión si hay una versión nueva publicada (como mucho una vez al día). Nunca actualiza sola |
| `updates.repo` | `Marcelino2017/dev-agent-orchestrator` | Repositorio de GitHub cuyas etiquetas `vX.Y.Z` se consultan |
| `updates.intervalHours` | `24` | Cada cuántas horas se vuelve a consultar GitHub |
| `browser.escalateTo` | `balanced` | Nivel con el que se repite una prueba de navegador si `browser-tester` responde `ESCALAR` ([browser-testing.md](browser-testing.md)) |
| `browser.maxActions` | `30` | Presupuesto orientativo de acciones por prueba en el navegador |

Tras editar a mano modelos, agentes o skills: `orchestrator update`.

## `profile`, `routing` y `completion`

- `profile`: perfil de coste activo (`ahorro`, `equilibrado`, `calidad`); se cambia con `orchestrator profile set` (ver [model-strategy.md](model-strategy.md#perfiles-de-coste)).
- `routing.planStandard`: si es `true`, `architect` participa también en tareas `standard` (lo activa el perfil `calidad`).
- `completion.requireTests` (por defecto `true`) y `completion.maxBlocksPerTurn` (por defecto `1`): puerta de finalización con pruebas ([security.md](security.md#puerta-de-finalización-no-terminar-sin-probar)).

## `triggers`: disparadores de agentes

Palabras clave que hacen que el clasificador ponga un agente en la ruta. Los paquetes del registro traen los suyos (se guardan en `.claude/orchestrator/routing.json`, gestionado por el instalador); lo que pongas aquí **gana** por agente:

```json
"triggers": {
  "framework-migrator": { "keywords": ["upgrade", "pasar a laravel 11"], "role": "implement" },
  "doc-writer": { "keywords": ["changelog"], "role": "after" },
  "otro-agente": { "keywords": [] }
}
```
`keywords: []` desactiva los disparadores de ese agente. Roles: `implement` (sustituye a `developer`), `before`, `after`. Detalle en [registry.md](registry.md#disparadores-que-el-agente-se-use-solo).
