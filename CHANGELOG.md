# Cambios

Formato: una sección por versión publicada (etiqueta `vX.Y.Z`), de la más nueva a la más antigua.
Quien tenga el orquestador instalado actualiza con:

```bash
npx -y github:Marcelino2017/dev-agent-orchestrator#vX.Y.Z update
```

## 0.3.0 — 2026-12-10

### Añadido
- Aviso de versión nueva: al iniciar Claude Code, el orquestador consulta (una vez al día y en segundo plano) las etiquetas publicadas en GitHub y, si hay una más nueva, avisa con el comando para actualizar. Nunca actualiza solo. Se desactiva con `updates.check: false`.
- Comando `orchestrator check-update` para comprobarlo a mano.
- `update` muestra la versión anterior y la nueva.
- Estándar de commits: skill `commit-standard`, agente `committer` (modelo barato) y validador `commit-check.mjs`; nunca hace `git add`/`git commit` sin aprobación.
- Bloqueo de marcas de agua de IA en commits, PR y código (`guard.blockAiMarks`).

## 0.2.0 — 2026-12-09

### Añadido
- Registro de agentes y orquestadores (`list`, `info`, `add`, `remove`, `new`, `validate`) e instalación con `npx` sin clonar.
- Disparadores por palabras clave, puerta de pruebas al terminar y perfiles de coste (`ahorro`, `equilibrado`, `calidad`).
