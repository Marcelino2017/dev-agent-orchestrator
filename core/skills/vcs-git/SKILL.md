---
name: vcs-git
description: Flujo de Git del proyecto: commits pequeños y claros, ramas, PRs factuales, sin atribuciones automáticas ni historial destructivo. Úsala al preparar commits o PRs.
---
- **Respeta el flujo existente**: revisa `git log --oneline -15` y las ramas del proyecto para copiar su convención de mensajes (p. ej. Conventional Commits solo si ya se usa) y de nombres de rama.
- **Commits**: pequeños y enfocados; mensaje que explique el porqué; no mezclar refactor con funcionalidad.
- **Sin firmas**: no agregues `Co-Authored-By`, "Generated with…" ni referencias a IA en commits, PRs ni documentación técnica.
- **Seguridad**: nunca `git add` de `.env` o claves; no `push --force`, `reset --hard` ni `clean -f` sin autorización explícita; no hagas push salvo que se pida.
- **PRs**: descripción factual (qué, por qué, cómo probar); enlaza issues si existen; separa cambios independientes en PRs distintos si el proyecto lo hace.
- **Revisión del estado**: `git status` y `git diff` antes de confirmar que el alcance es el esperado.
