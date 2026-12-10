# Roadmap

## v0.4 (actual)
Agente `browser-tester` y skill `browser-testing`: pruebas y consultas en el navegador con haiku (escala a sonnet si se atasca), lectura como texto antes que capturas, acciones agrupadas y parada temprana ante bloqueos.

## v0.3
Aviso de versión nueva al iniciar sesión y `check-update` (versiones con etiqueta y `CHANGELOG.md`; nunca actualiza solo). Estándar de commits con aprobación previa y agente `committer` barato (`commit-standard`). Bloqueo de marcas de agua de IA en commits, PR y código.

## v0.2
Puerta de finalización con pruebas (hook `Stop`) y perfiles de coste (`ahorro`, `equilibrado`, `calidad`). Registro de paquetes en `registry/` (agentes, orquestadores, packs de skills) con `list/info/add/remove/new/validate`; instalación sin clonar con `npx github:`; CI con validación del registro (ADR-0010).

## v0.1 (MVP)
Instalación por proyecto idempotente; 9 agentes + `orchestrator`; 18 skills; clasificador local; guardián; registro de consumo; caché de análisis; pruebas automatizadas.

## Próximo
- Generar un **marketplace de plugins** de Claude Code desde `registry/` para instalar también con `/plugin` (ADR-0001, ADR-0010).
- Registros externos (otros repositorios git como fuente de paquetes).
- Validación en sesión real con `claude -p` y `--debug` (prueba de humo automática de hooks).
- Clasificación afinada con los datos del propio registro de consumo (qué rutas resultaron caras o innecesarias).
- Línea de estado (status line) con modelo, tokens y presupuesto restante.
- Exportación OpenTelemetry del registro de consumo.

## Más adelante
- Más skills: Next.js/Nuxt, Symfony, FastAPI, Go, .NET, Terraform, GitHub Actions.
- Agente de migraciones de framework y agente de observabilidad.
- Servidor MCP local de solo lectura con el perfil/caché del proyecto, si el volumen lo justifica.
- Plantillas de configuración por tipo de proyecto (API, SPA, monorepo).
