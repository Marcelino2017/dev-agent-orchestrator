# Guía: crear un nuevo agente

> ¿Quieres que otros proyectos lo instalen sin tocar el núcleo? Publícalo como paquete del registro: [registry.md](registry.md). Esta guía cubre los agentes del núcleo (`core/agents/`); las reglas de diseño valen para ambos.

Un agente es un archivo Markdown con frontmatter en `core/agents/<nombre>.md` (plantilla) que se instala en `.claude/agents/`.

## Pasos

1. Crea `core/agents/mi-agente.md`:

```markdown
---
name: mi-agente
description: Cuándo delegar en este agente (una frase; sé específico).
tools: Read, Grep, Glob        # o usa disallowedTools: Agent para heredar el resto
model: {{model}}
effort: {{effort}}
maxTurns: 20
---
Instrucciones del sistema: rol, reglas, formato de respuesta con tope de palabras.
```
2. Asígnale un modelo en `core/defaults/orchestrator.config.json` → `models.agents` (`"mi-agente": "balanced"`).
3. (Opcional) añádelo a la ruta en `core/runtime/lib/classify.mjs` (`buildRoute`) y a la lista del bloque `core/claude-md/block.md` y `orchestrator.md`.
4. Añade una prueba en `test/` y ejecuta `npm test`.
5. En un proyecto: `orchestrator update` (o `models set` para cambiar solo el modelo).

## Reglas de diseño

- **Una responsabilidad** y una razón clara para existir; si un agente existente puede hacerlo con una skill, no crees otro (ver ADR-0007).
- **`description` breve**: se carga siempre en contexto. Mueve el detalle al cuerpo.
- **Herramientas mínimas**: solo lectura para analizar (`Read, Grep, Glob`); `disallowedTools: Agent` para escritores (evita delegación anidada).
- **Salida acotada**: define formato y máximo de palabras; el resultado vuelve al hilo principal y cuesta tokens.
- **Modelo por nivel**, nunca fijo en la plantilla: `{{model}}` se resuelve desde la configuración.
- Los subagentes de plugins ignoran `hooks`, `mcpServers` y `permissionMode`; en `.claude/agents/` sí se admiten.
- Nombres: minúsculas y guiones; sin `:` (reservado a plugins).
