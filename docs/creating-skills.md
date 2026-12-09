# Guía: desarrollar una nueva skill

Una skill es `core/skills/<nombre>/SKILL.md` (+ archivos de apoyo opcionales). Solo el nombre y la descripción están siempre en contexto; el cuerpo se carga al activarse.

## Skill de tecnología (automática)

```markdown
---
name: stack-mi-framework
description: Convenciones para MiFramework: X, Y y Z. Úsala al tocar código MiFramework.
---
Contenido breve y verificable: cómo identificar versión/convenciones, prácticas, comandos de validación.
```
1. Crea la carpeta y el `SKILL.md`.
2. Regístrala en `core/skills/skills.json` → `stacks` con el identificador que produce la detección (ver `core/runtime/lib/detect.mjs`; añade la regla de detección y su prueba si el stack es nuevo).
3. `npm test` y `orchestrator update` en un proyecto de ejemplo.

## Skill manual (comando)

Añade `disable-model-invocation: true` (solo la invocas con `/nombre`) y, si procede, `argument-hint` y `allowed-tools` (p. ej. `Bash(node .claude/orchestrator/bin/status.mjs *)`). Usa `$ARGUMENTS` para parámetros.

## Buenas prácticas

- Descripción que diga **cuándo** usarla; < 200 caracteres.
- Cuerpo < 5000 tokens; mejor 300-600 palabras. Referencia archivos auxiliares en lugar de pegar documentación larga.
- Solo hechos comprobables; sin versiones ni parámetros inventados. Indica "revisa la versión en `composer.json`" en lugar de asumirla.
- Respeta las convenciones del proyecto sobre las "mejores prácticas" genéricas.
- Pasos de validación con comandos reales del ecosistema.
- Las skills compartidas con otras herramientas siguen el estándar abierto Agent Skills; los campos `disable-model-invocation`, `allowed-tools`, etc. son extensiones de Claude Code.
