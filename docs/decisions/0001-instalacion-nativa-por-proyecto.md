# ADR-0001: Instalación nativa por proyecto en `.claude/`

**Contexto.** El orquestador debe actuar solo en proyectos donde se instale, sin tocar configuración global, ser portable por Git y fácil de actualizar/desinstalar.

**Decisión.** Un instalador copia agentes, skills y runtime a `.claude/` del proyecto, fusiona `.claude/settings.json` y gestiona un bloque de `CLAUDE.md`. Todo es mecanismo nativo de Claude Code con alcance de proyecto.

**Alternativas.**
- *Motor de orquestación externo* (proceso/servidor propio): más control, pero duplica lo que Claude Code ya hace, añade infraestructura y rompe el uso nativo.
- *Plugin como vía principal*: es la unidad de distribución nativa, pero requiere marketplace/`--plugin-dir`, sus subagentes ignoran `hooks`/`mcpServers`/`permissionMode`, y un `CLAUDE.md` de plugin no se carga. Sirve para distribuir, no para el requisito de "instalar/actualizar/desinstalar limpiamente en cualquier proyecto" con configuración local.
- *Configuración de usuario (`~/.claude`)*: viola el requisito de no afectar otros proyectos.

**Consecuencias.** El equipo comparte la configuración vía Git; hay que gestionar fusiones y desinstalación con cuidado (ADR-0005). El empaquetado como plugin queda en el roadmap como segundo canal de distribución.
