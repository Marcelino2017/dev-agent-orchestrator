<div align="center">

# dev-agent-orchestrator

**Orquestador autónomo de agentes para Claude Code: cada tarea, con el agente y el modelo adecuados.**

[![CI](https://github.com/Marcelino2017/dev-agent-orchestrator/actions/workflows/ci.yml/badge.svg)](https://github.com/Marcelino2017/dev-agent-orchestrator/actions/workflows/ci.yml)
[![Versión](https://img.shields.io/github/v/tag/Marcelino2017/dev-agent-orchestrator?label=versi%C3%B3n&color=4c6ef5)](CHANGELOG.md)
[![Node](https://img.shields.io/badge/node-%E2%89%A518-339933?logo=node.js&logoColor=white)](package.json)
[![Dependencias](https://img.shields.io/badge/dependencias-0-success)](package.json)

**Español** · [English](README.en.md)

</div>

---

## Qué es

Pides algo en Claude Code ("agrega exportación a CSV", "arregla este bug") y el orquestador se encarga del resto. Entiende el stack del proyecto, elige qué agentes intervienen y con qué modelo, implementa, ejecuta las pruebas y te devuelve un resumen. Solo se detiene ante acciones destructivas o irreversibles.

Se instala **por proyecto**, nunca de forma global. Además incluye un **registro** con más agentes y orquestadores listos para instalar.

## Por qué usarlo

| | |
|---|---|
| **Ahorra tokens** | Un clasificador local decide la ruta sin llamar a ningún modelo. Las tareas mecánicas van a haiku, la implementación a sonnet y solo el diseño complejo a opus. |
| **Trabaja solo, con límites** | Resuelve sin pedir confirmación constante, pero te consulta antes de cambios con riesgo (archivos críticos, datos, dependencias, la rama `main`) y un guardián bloquea secretos, comandos destructivos y despliegues no autorizados. |
| **No da por terminado sin probar** | Si se editó código y no se ejecutaron las pruebas, lo detecta y pide ejecutarlas antes de cerrar. |
| **Commits y PR limpios** | Estándar de commits agrupados por tarea, con tu aprobación antes de `git add`, y sin marcas de agua de IA. |
| **Reversible y sin dependencias** | Solo Node.js. `uninstall` deja `settings.json` y `CLAUDE.md` como estaban. |

## Instalación rápida

**Requisitos:** Node.js 18 o superior, git y [Claude Code](https://code.claude.com).

Desde la carpeta de tu proyecto, sin clonar este repositorio:

```bash
npx -y github:Marcelino2017/dev-agent-orchestrator install --session-model sonnet
```

Abre Claude Code en el proyecto, acepta la confianza de la carpeta y pide una tarea. Nada más.

> [!TIP]
> `--session-model sonnet` fija el modelo del hilo principal. Sin esa opción se usa el de tu sesión, que puede ser Opus, y el ahorro se diluye.

<details>
<summary>Instalar clonando el repositorio (para contribuir o trabajar sin red)</summary>

```bash
git clone https://github.com/Marcelino2017/dev-agent-orchestrator.git
node dev-agent-orchestrator/bin/orchestrator.mjs install /ruta/a/tu-proyecto
```

En Windows también puedes usar `.\install.ps1 C:\ruta\a\tu-proyecto`. Guía completa: [docs/installation.md](docs/installation.md).

</details>

## Cómo funciona

```mermaid
flowchart LR
    A([Tu solicitud]) --> B{Clasificador local<br/>0 tokens}
    B -->|consulta| C[Respuesta directa]
    B -->|trivial| D[Cambio directo]
    B -->|normal| E[explorer → developer → tester]
    B -->|compleja| F[architect → developer → tester → reviewer]
    B -->|navegador| G[browser-tester]
    B -->|commit| H[committer]
    E & F & G --> I{¿Se ejecutaron<br/>las pruebas?}
    I -->|no| J[Pide ejecutarlas]
    I -->|sí| K([Resumen final])
```

En cada paso, el **guardián** revisa los comandos y archivos antes de que se ejecuten, limita cuántos subagentes se lanzan y registra el consumo. Detalle en [docs/architecture.md](docs/architecture.md).

## Agentes y modelos

| Agente | Para qué | Modelo por defecto |
|---|---|---|
| `explorer` | Localizar y resumir código antes de leer muchos archivos | haiku |
| `doc-writer` | Documentación | haiku |
| `committer` | Analizar cambios y redactar commits (sin ejecutarlos) | haiku |
| `browser-tester` | Probar o consultar páginas en el navegador | haiku (sube a sonnet si se atasca) |
| `developer` | Implementar | sonnet |
| `db-specialist` | Migraciones, consultas e índices | sonnet |
| `devops` | Docker, CI/CD, infraestructura | sonnet |
| `tester` | Pruebas unitarias e integración | sonnet |
| `reviewer` | Revisión de código | sonnet |
| `security-auditor` | Auditoría de seguridad | sonnet |
| `architect` | Diseño de tareas complejas | opus |

Tres **perfiles de coste** ajustan todo de una vez: `ahorro`, `equilibrado` (por defecto) y `calidad`. Cada agente se puede cambiar a mano. Ver [docs/model-strategy.md](docs/model-strategy.md).

<details>
<summary>Skills incluidas (23)</summary>

- **Núcleo:** `orchestrate`, `token-economy`, `clean-code-standards`, `orchestrator-status`, `commit-standard`, `browser-testing`.
- **Según el stack detectado:** Laravel/PHP, Node/TypeScript, Vue, React, Django, Rails, Java/Kotlin, Spring, Android, Flutter/Dart, Rust, PostgreSQL, MySQL/MariaDB, Docker, Git, microservicios y monorepos.

Se instalan solo las de tu stack; `--all-skills` instala todas.

</details>

## Comandos principales

Con npx, antepón `npx -y github:Marcelino2017/dev-agent-orchestrator` a cada comando. Si clonaste el repositorio, usa `node bin/orchestrator.mjs`.

| Comando | Qué hace |
|---|---|
| `install` · `update` · `uninstall` | Instalar, actualizar conservando tu configuración, desinstalar limpio |
| `status` · `doctor` · `detect` | Consumo y límites, diagnóstico, tecnologías detectadas |
| `enable` · `disable` | Activar o desactivar en el proyecto |
| `profile set <perfil>` | Cambiar a `ahorro`, `equilibrado` o `calidad` |
| `models set <agente> <modelo>` | Cambiar el modelo de un agente |
| `skills enable\|disable <skill>` | Gestionar skills |
| `list` · `info` · `add` · `remove` | Paquetes del registro |
| `check-update` | ¿Hay una versión nueva? |
| `smoke-test` | Prueba real con la CLI `claude` en un proyecto temporal |

Dentro de Claude Code: `/orchestrate <tarea>` fuerza el flujo completo y `/orchestrator-status` muestra el consumo por modelo, agente y tarea. Más ejemplos en [examples/usage.md](examples/usage.md).

## Configuración básica

Todo vive en `.claude/orchestrator/orchestrator.config.json`, dentro de tu proyecto:

```jsonc
{
  "profile": "equilibrado",
  "models": { "agents": { "architect": "premium", "browser-tester": "economy" } },
  "limits": { "maxSubagentsPerTurn": 6, "maxSessionTokens": 0 },
  "completion": { "requireTests": true },
  "guard": { "blockAiMarks": true, "confirmCriticalChanges": true, "detectSecrets": true },
  "git": { "protectedBranches": ["main", "master"], "confirmOnProtectedBranch": true },
  "updates": { "check": true }
}
```

Referencia completa: [docs/configuration.md](docs/configuration.md).

## Actualizar

No tienes que estar pendiente: al abrir Claude Code, el orquestador comprueba una vez al día si hay una versión nueva y te avisa con el comando exacto. **Nunca se actualiza solo.**

```bash
npx -y github:Marcelino2017/dev-agent-orchestrator#vX.Y.Z update
```

Conserva tu configuración y los archivos que hayas editado. Novedades en [CHANGELOG.md](CHANGELOG.md).

## Registro de agentes y orquestadores

```bash
npx -y github:Marcelino2017/dev-agent-orchestrator list                     # qué hay disponible
npx -y github:Marcelino2017/dev-agent-orchestrator add framework-migrator   # un agente más
npx -y github:Marcelino2017/dev-agent-orchestrator add bugfix-orchestrator  # otro orquestador
claude --agent bugfix-orchestrator
```

Cómo publicar el tuyo: [docs/registry.md](docs/registry.md).

## Seguridad

Autonomía significa menos interrupciones, no menos controles.

| Siempre bloqueado | Te pregunta antes | Te avisa |
|---|---|---|
| Leer o versionar secretos (`.env`, claves) · `rm -rf` fuera del proyecto · scripts remotos (`curl \| bash`) · cambios de configuración global · marcas de agua de IA | Archivos críticos (configuración, dependencias, CI/CD, migraciones, autenticación) · borrar o modificar datos · añadir dependencias · descartar cambios sin guardar · push, merge, rebase y despliegues · producción · primer cambio en `main`/`master` · tareas grandes (plan) | Rama actual y cambios sin guardar · secretos versionados en git · claves o tokens escritos en el código · qué hacer si algo falla dos veces |

Al preguntar, explica qué quiere cambiar y por qué, qué puede verse afectado y alternativas más seguras. Detalle y limitaciones en [docs/security.md](docs/security.md).

Para reportar una vulnerabilidad, consulta [SECURITY.md](SECURITY.md).

## Documentación

| Tema | Documento |
|---|---|
| Arquitectura y flujo | [docs/architecture.md](docs/architecture.md) |
| Instalar, actualizar y desinstalar | [docs/installation.md](docs/installation.md) |
| Configuración | [docs/configuration.md](docs/configuration.md) |
| Estrategia de modelos y perfiles | [docs/model-strategy.md](docs/model-strategy.md) |
| Optimización de tokens | [docs/token-optimization.md](docs/token-optimization.md) |
| Seguridad y autonomía | [docs/security.md](docs/security.md) |
| Estándar de commits | [docs/commit-standard.md](docs/commit-standard.md) |
| Pruebas en el navegador | [docs/browser-testing.md](docs/browser-testing.md) |
| Qué soporta Claude Code y prueba de humo | [docs/claude-code-capabilities.md](docs/claude-code-capabilities.md) |
| Registro de paquetes | [docs/registry.md](docs/registry.md) |
| Crear agentes y skills | [docs/creating-agents.md](docs/creating-agents.md) · [docs/creating-skills.md](docs/creating-skills.md) |
| Publicar versiones | [docs/releasing.md](docs/releasing.md) |
| Decisiones de diseño (ADR) | [docs/decisions/](docs/decisions/README.md) |
| Hoja de ruta | [docs/roadmap.md](docs/roadmap.md) |

<details>
<summary>Limitaciones conocidas</summary>

- Claude Code no permite cambiar el modelo del hilo principal en cada solicitud. El orquestador lo resuelve delegando en subagentes con modelo fijo.
- La clasificación es una heurística local: el hilo principal puede discrepar.
- El registro de tokens es aproximado. Para facturación, usa `/usage`.
- El guardián es una red de seguridad, no un sandbox.

</details>

## Contribuir

```bash
npm test                # pruebas (node --test), sin dependencias externas
npm run validate        # valida los paquetes de registry/
node bin/orchestrator.mjs smoke-test   # prueba en una sesión real de Claude Code (gasta unos centavos)
```

Para añadir un agente u orquestador al registro: `node bin/orchestrator.mjs new <nombre> --kind agent|orchestrator|skills`, valida y abre un pull request. Antes de publicar una versión, sigue [docs/releasing.md](docs/releasing.md).

## Autor

**Marcelino Mejia** · [@Marcelino2017](https://github.com/Marcelino2017)

## Licencia

Este repositorio todavía no declara una licencia. Mientras no se añada, el autor conserva todos los derechos; para cualquier uso más allá de evaluarlo, consulta antes con el autor.
