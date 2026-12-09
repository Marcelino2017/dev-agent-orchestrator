# ADR-0010: Registro de paquetes en el repositorio e instalación con npx

**Contexto.** El orquestador solo se podía instalar clonando el repositorio, y el instalador conocía un único paquete fijo (`core/`). Se necesita que el repositorio aloje otros agentes y orquestadores, y que cualquier proyecto los instale sin clonar.

**Decisión.**
- `registry/<nombre>/` con `agent-package.json` (`kind`: `agent`, `orchestrator` o `skills`), `agents/*.md` y `skills/*/SKILL.md`.
- El instalador trata los paquetes como una capa más sobre el núcleo: la lista vive en `packages.installed` de la configuración del proyecto, sus archivos entran en el mismo manifiesto (ADR-0005) y heredan la fusión no destructiva, la actualización y la desinstalación limpia.
- Los modelos de los agentes de un paquete se registran en `models.agents` (sin pisar valores del usuario), así `models set` y el perfil de inicio funcionan igual.
- Los agentes principales de orquestadores (`agents.main`) no se anuncian como subagentes delegables.
- Los paquetes **no** pueden aportar hooks: el runtime es solo del núcleo.
- Distribución con `npx -y github:Marcelino2017/dev-agent-orchestrator <comando>`; no requiere publicar en npm.

**Alternativas.**
- *Marketplace de plugins de Claude Code*: instalación con `/plugin`, pero pierde modelos por proyecto, el bloque de `CLAUDE.md` y los hooks/permisos de los subagentes (ADR-0001). Sigue en el roadmap como canal adicional generado desde este mismo registro.
- *Un repositorio por paquete*: más independiente, pero multiplica versiones y validación; se puede añadir después con registros externos.

**Consecuencias.** Contribuir un agente es un pull request validado por CI (`npm run validate`). Los nombres de agentes y skills son globales en el registro y no pueden chocar con el núcleo.
