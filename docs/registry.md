# Registro de agentes y orquestadores

Este repositorio es, además del orquestador, un **registro**: la carpeta [`registry/`](../registry) contiene paquetes que cualquier proyecto puede instalar encima del núcleo.

| Tipo (`kind`) | Qué aporta | Cómo se usa en el proyecto |
|---|---|---|
| `agent` | Uno o más subagentes (`agents/*.md`) y, si quiere, skills | El orquestador (o tú) los delega como cualquier subagente |
| `orchestrator` | Un agente principal (`main`) que coordina subagentes, y sus skills | `claude --agent <main>` |
| `skills` | Solo skills (`skills/<nombre>/SKILL.md`) | Claude las carga cuando aplican |

Todos los paquetes comparten el **runtime del núcleo** (clasificador, guardián, registro de consumo, permisos). Un paquete no puede traer hooks propios: así un agente de terceros nunca ejecuta código en tu máquina por el solo hecho de instalarse.

## Usar paquetes en un proyecto

Sin clonar nada (Node >= 18 y git):

```bash
cd /ruta/a/tu-proyecto
npx -y github:Marcelino2017/dev-agent-orchestrator list
npx -y github:Marcelino2017/dev-agent-orchestrator add framework-migrator
npx -y github:Marcelino2017/dev-agent-orchestrator add bugfix-orchestrator
claude --agent bugfix-orchestrator          # usar un orquestador del registro
npx -y github:Marcelino2017/dev-agent-orchestrator remove framework-migrator
```

- `add` instala el núcleo si el proyecto aún no lo tiene. También: `install --with a,b`.
- Para fijar una versión usa una etiqueta: `github:Marcelino2017/dev-agent-orchestrator#v0.2.0`.
- Los paquetes instalados quedan en `.claude/orchestrator/orchestrator.config.json` → `packages.installed`; `update` los mantiene al día y `uninstall` los retira junto con el núcleo.
- Sus modelos se cambian igual que los del núcleo: `orchestrator models set framework-migrator opus`.
- Si editas un archivo de un paquete en tu proyecto, `update` y `remove` lo conservan (igual que con el núcleo).

## Publicar un agente u orquestador nuevo

```bash
git clone git@github.com:Marcelino2017/dev-agent-orchestrator.git
cd dev-agent-orchestrator
node bin/orchestrator.mjs new mi-agente --kind agent          # o orchestrator | skills
# edita registry/mi-agente/...
npm run validate && npm test
```
Abre un pull request; la CI ejecuta `validate` y las pruebas.

### Estructura

```
registry/mi-paquete/
  agent-package.json
  agents/mi-agente.md            # uno por agente (kind agent u orchestrator)
  skills/mi-skill/SKILL.md       # opcional
```

`agent-package.json`:

```json
{
  "name": "mi-paquete",
  "kind": "agent",
  "version": "0.1.0",
  "description": "Qué aporta, en una frase.",
  "author": "tu-usuario",
  "models": { "mi-agente": "balanced" },
  "effort": { "mi-agente": "high" },
  "triggers": { "mi-agente": { "role": "implement", "keywords": ["palabra clave", "migra* de version"] } },
  "main": "solo-para-kind-orchestrator"
}
```

- `models`: nivel (`economy`, `balanced`, `premium`) o modelo literal (`sonnet`, `opus`, `haiku`, ID completo). Sin valor: `balanced`.
- En el agente usa `model: {{model}}` y `effort: {{effort}}`; se resuelven con la configuración de cada proyecto. Son los únicos marcadores permitidos.

### Disparadores: que el agente se use solo

Sin disparadores, Claude usa un agente del paquete solo si su `description` encaja con la petición (no está garantizado). Con `triggers`, el clasificador local (0 tokens) lo **pone en la ruta** cuando la solicitud contiene una de las palabras clave, y se lo indica a Claude en la línea `[orquestador]`.

- `keywords`: frases simples, sin distinguir mayúsculas ni acentos; `*` completa la palabra (`migra*` = migra, migrar, migración). Coinciden por palabra completa: `version` no coincide con `versionado`. No se admiten expresiones regulares.
- `role`: dónde entra en la ruta.
  - `implement` (por defecto): sustituye a `developer` (`explorer → mi-agente → tester`).
  - `before`: antes de implementar (análisis, perfilado, plan).
  - `after`: después de `tester` (auditorías, accesibilidad, documentación).
- No aplican a preguntas ("¿cómo…?") ni a agentes desactivados, ni al agente principal de un orquestador.
- Cada proyecto puede cambiarlos o anularlos en `orchestrator.config.json` → `triggers` (ver [configuration.md](configuration.md)).

### Reglas que comprueba `validate`

- `name` igual a la carpeta, en minúsculas con guiones, sin `:`.
- `kind` válido, `version` semver y `description` presentes.
- Cada `agents/<x>.md` tiene `name: <x>` y `description` en su frontmatter; cada skill, `name` igual a su carpeta.
- Ningún agente ni skill puede repetir un nombre del núcleo ni de otro paquete.
- `orchestrator` exige `main`, y debe ser uno de sus agentes.
- `triggers` solo para agentes del paquete (no el `main`), con `keywords` válidas y `role` en `implement | before | after`.
- Las carpetas `hooks/` o `runtime/` se ignoran (aviso).

Las reglas de diseño de agentes de [creating-agents.md](creating-agents.md) aplican igual: una responsabilidad, herramientas mínimas, `disallowedTools: Agent` para los que escriben código y salida acotada. Un orquestador puede delegar en los agentes del núcleo (`explorer`, `developer`, `tester`, …), que siempre están instalados.
