# Roadmap

## v0.1 (actual, MVP)
Instalación por proyecto idempotente; 9 agentes + `orchestrator`; 18 skills; clasificador local; guardián; registro de consumo; caché de análisis; pruebas automatizadas.

## Próximo
- Empaquetado como **plugin** de Claude Code (manifiesto + marketplace local) para instalar con `/plugin` además del instalador. Comparar con instalación directa (ADR-0001).
- Validación en sesión real con `claude -p` y `--debug` (prueba de humo automática de hooks).
- Clasificación afinada con los datos del propio registro de consumo (qué rutas resultaron caras o innecesarias).
- Puerta de finalización opcional (hook `Stop`) que exija ejecutar pruebas si se modificó código.
- Línea de estado (status line) con modelo, tokens y presupuesto restante.
- Exportación OpenTelemetry del registro de consumo.

## Más adelante
- Más skills: Next.js/Nuxt, Symfony, FastAPI, Go, .NET, Terraform, GitHub Actions.
- Agente de migraciones de framework y agente de observabilidad.
- Servidor MCP local de solo lectura con el perfil/caché del proyecto, si el volumen lo justifica.
- Plantillas de configuración por tipo de proyecto (API, SPA, monorepo).
- Perfiles de coste (`ahorro`, `equilibrado`, `calidad`) que ajusten modelos y esfuerzo de una vez.
