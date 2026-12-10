# dev-agent-orchestrator

Orquestador **autónomo** de agentes de IA para [Claude Code](https://code.claude.com) y **registro** de agentes y orquestadores instalables. Se instala **por proyecto** (nunca global), clasifica cada solicitud sin gastar tokens, delega en subagentes con el modelo adecuado (Opus / Sonnet / Haiku configurables), protege el proyecto con un guardián de seguridad y registra el consumo.

> Pides algo ("agrega exportación a CSV", "arregla este bug") y el agente trabaja solo: entiende el stack, elige la ruta, implementa, ejecuta las pruebas y te devuelve un resumen. Solo se detiene ante acciones destructivas o irreversibles.

## Instalación rápida

Requisitos: Node.js >= 18, git y Claude Code. Desde la carpeta de tu proyecto, sin clonar este repositorio:

```bash
cd /ruta/a/tu-proyecto
npx -y github:Marcelino2017/dev-agent-orchestrator install --session-model sonnet
```
Después abre Claude Code en el proyecto, acepta la confianza de la carpeta y pide una tarea.

Alternativa clonando (para contribuir o trabajar sin red): `git clone` y `node bin/orchestrator.mjs install /ruta/a/tu-proyecto` (Windows: `.\install.ps1 C:\ruta\a\tu-proyecto`).

## Registro: más agentes y orquestadores

La carpeta [`registry/`](registry) aloja paquetes que se instalan en cualquier proyecto encima del núcleo:

```bash
npx -y github:Marcelino2017/dev-agent-orchestrator list                     # qué hay disponible
npx -y github:Marcelino2017/dev-agent-orchestrator add framework-migrator   # agente extra
npx -y github:Marcelino2017/dev-agent-orchestrator add bugfix-orchestrator  # otro orquestador
claude --agent bugfix-orchestrator
```
Para subir uno propio: `node bin/orchestrator.mjs new mi-agente --kind agent|orchestrator|skills`, `npm run validate` y un pull request. Guía: [docs/registry.md](docs/registry.md).

`--session-model sonnet` (o `opusplan`) fija el modelo del hilo principal en el proyecto; sin él se usa el de tu sesión, que puede ser Opus y diluir el ahorro.

## Qué instala (solo dentro del proyecto)

- **11 subagentes** (`explorer`, `architect`, `developer`, `db-specialist`, `tester`, `reviewer`, `security-auditor`, `devops`, `doc-writer`, `committer`, `browser-tester`) + `orchestrator` opcional (`claude --agent orchestrator`).
- **Skills**: núcleo (`orchestrate`, `token-economy`, `clean-code-standards`, `orchestrator-status`, `commit-standard`, `browser-testing`) y las de tu stack detectado: Laravel/PHP, Node/TypeScript, Vue, React, Django, Rails, Spring/Kotlin, Rust, PostgreSQL, MySQL/MariaDB, Docker, Git, microservicios y monorepos.
- **Hooks**: perfil del proyecto al iniciar, clasificación por solicitud, guardián de seguridad/límites, puerta de finalización (exige pruebas si se editó código) y registro de tokens.
- **Un bloque en `CLAUDE.md`** con el flujo, la economía de tokens, los estándares y las prohibiciones (sin firmas ni referencias a IA en código, commits, PR ni documentación).
- **Permisos**: ediciones sin fricción, pruebas/lint permitidos, push/despliegues con confirmación, secretos bloqueados.

## Cómo funciona

```
solicitud ─▶ classify (reglas locales, 0 tokens) ─▶ trivial: directo
                                                   ├▶ standard: explorer? → developer → tester
                                                   └▶ complex: architect → developer… → tester → reviewer
modelos: explorer/doc-writer = haiku · developer/tester/… = sonnet · architect = opus   (todo configurable)
guard.mjs: bloquea secretos y comandos destructivos, limita subagentes, evita bucles y excesos de consumo
```
Detalle en [docs/architecture.md](docs/architecture.md).

## Uso diario

Escribe tareas normalmente. Comandos útiles dentro de Claude Code: `/orchestrate <tarea>` (fuerza el flujo completo), `/orchestrator-status` (consumo por modelo, agente y tarea). Desde la terminal:

```bash
orchestrator status | doctor | detect
orchestrator models set architect fable
orchestrator skills disable stack-vue
orchestrator disable        # desactiva en este proyecto; enable para volver
orchestrator check-update   # ¿hay versión nueva? (también avisa solo al iniciar Claude Code)
orchestrator smoke-test     # prueba real con la CLI claude en un proyecto temporal (unos centavos)
orchestrator update         # aplica la versión nueva conservando tu configuración
orchestrator uninstall      # limpio y reversible
orchestrator list | info <p> | add <p> | remove <p>   # registro de paquetes
orchestrator profile set ahorro|equilibrado|calidad   # perfil de coste
```
Más ejemplos en [examples/usage.md](examples/usage.md).

## Documentación

| Tema | Archivo |
|---|---|
| Arquitectura y flujo | [docs/architecture.md](docs/architecture.md) |
| Qué soporta Claude Code y qué no | [docs/claude-code-capabilities.md](docs/claude-code-capabilities.md) |
| Evaluación y estrategia de modelos | [docs/model-strategy.md](docs/model-strategy.md) |
| Optimización de tokens | [docs/token-optimization.md](docs/token-optimization.md) |
| Seguridad y autonomía | [docs/security.md](docs/security.md) |
| Instalar, actualizar, desinstalar | [docs/installation.md](docs/installation.md) |
| Configuración | [docs/configuration.md](docs/configuration.md) |
| Estándar de commits (agrupados por tarea, con aprobación) | [docs/commit-standard.md](docs/commit-standard.md) |
| Pruebas en el navegador con pocos tokens | [docs/browser-testing.md](docs/browser-testing.md) |
| Registro: instalar y publicar agentes/orquestadores | [docs/registry.md](docs/registry.md) |
| Publicar versiones y cómo se enteran los usuarios | [docs/releasing.md](docs/releasing.md) · [CHANGELOG.md](CHANGELOG.md) |
| Crear agentes / skills | [docs/creating-agents.md](docs/creating-agents.md) · [docs/creating-skills.md](docs/creating-skills.md) |
| Decisiones (ADR) | [docs/decisions/](docs/decisions/README.md) |
| Roadmap | [docs/roadmap.md](docs/roadmap.md) |

## Limitaciones conocidas (leer)

- El orquestador **no puede cambiar el modelo del hilo principal** por solicitud (Claude Code no lo permite); lo logra delegando en subagentes con modelo fijo.
- La clasificación es una **heurística local**; el hilo principal puede discrepar. Se ajusta en `core/runtime/lib/classify.mjs`.
- El registro de tokens lee transcripciones no contractuales: es **aproximado**. Para facturación, `/usage`.
- El guardián es una red de seguridad, **no un sandbox**.
- Pruebas automatizadas (Node `--test`): lógica, instalador y hooks simulando las entradas documentadas. La integración con una sesión real de Claude Code debe comprobarse con la lista de [docs/claude-code-capabilities.md](docs/claude-code-capabilities.md#lista-de-verificación-en-tu-primera-sesión-real). El script PowerShell es un envoltorio mínimo, sin probar en Windows.

## Desarrollo

```bash
npm test          # node --test: clasificador, guardián, fusión de settings, instalador, hooks, registro
npm run validate  # valida los paquetes de registry/
```
Sin dependencias externas.
