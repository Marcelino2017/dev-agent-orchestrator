# Estándar de commits

El núcleo instala la skill `commit-standard` y el agente `committer`. Al pedir "haz el commit", Claude **agrupa los cambios por tarea, redacta el mensaje según el estándar y te lo muestra para que lo apruebes**. No ejecuta `git add` ni `git commit` hasta que digas que sí.

## Flujo

1. **Análisis (solo lectura)**: `git status`, `git diff --stat` y diffs por archivo. Se agrupa por tarea: un commit = una tarea.
2. **Redacción**: un mensaje por commit en `.claude/orchestrator/state/commit-msg-<n>.txt` (no se versiona).
3. **Validación local** con `commit-check.mjs --files …` contra los archivos planeados, sin tocar git.
4. **Aprobación**: Claude te muestra, por cada commit, los **archivos** que entrarán (con una nota por archivo), los que quedan fuera y el **mensaje completo**, junto con el resultado de la validación y de las pruebas. Se detiene.
5. **Tras tu "sí"**: `git add` solo de los archivos aprobados, verificación final con `--staged` y `git commit -F`. Nunca `git push` sin pedirlo.

Como red de seguridad, `Bash(git commit *)` está en la lista `ask` de permisos: Claude Code pedirá confirmación también en ese punto. Si no la quieres, quítala de `.claude/settings.json`.

## Formato del mensaje

Primera línea: `tipo(alcance): resumen` (máx. 72 caracteres, sin punto final). Tipos: `feat`, `fix`, `refactor`, `perf`, `docs`, `test`, `chore`, `build`, `ci`, `style`, `revert`.

| Sección | feat | fix | refactor / perf | otros |
|---|---|---|---|---|
| Qué se hizo | sí | sí | sí | sí |
| Por qué y qué problema resuelve (fix: la causa) | sí | sí | sí | sí |
| Cómo funciona | recomendada | — | — | — |
| Qué afecta | — | **sí** | — | — |
| Archivos modificados (`- ruta: qué cambió y por qué`) | sí | sí | sí | sí |
| Validaciones y pruebas | sí | sí | sí | — |
| Seguridad | sí | — | — | — |

Reglas: la lista de archivos debe coincidir con lo que entra en el commit; validaciones y seguridad solo con lo que realmente se ejecutó (si no se ejecutó, se dice); sin firmas ni marcas de IA (`Co-Authored-By`, "Generated with …", enlaces de atribución, 🤖). Además, el guardián rechaza cualquier `git commit` o `gh pr create/edit` cuyo mensaje (incluido el de `-F`) lleve esas marcas, y `settings.json` queda con `attribution.commit/pr` vacíos e `includeCoAuthoredBy: false` para que Claude Code no las añada. Las plantillas completas de `feat` y `fix` están en la skill.

## Validador

```bash
node .claude/orchestrator/bin/commit-check.mjs <mensaje> --files ruta/uno ruta/dos   # antes de aprobar
node .claude/orchestrator/bin/commit-check.mjs <mensaje> --staged                    # tras el git add aprobado
```
Devuelve `[ERROR]` (falla, código 1) o `[AVISO]` (p. ej. más de 15 archivos: ¿son varias tareas?). Configurable en `orchestrator.config.json` → `commit`: `maxHeader`, `maxFilesWarn`, `requireStagedMatch`.

## Ahorro de tokens

Preparar un commit no necesita un modelo grande, y leer diffs es lo que más contexto consume:

- **Con el orquestador** (agente `committer` disponible): el clasificador detecta el pedido (`haz el commit`, `guarda los cambios`, `commitea todo`…) y manda el análisis al subagente `committer`, que usa el nivel `economy` (haiku por defecto). Los diffs se leen en su contexto y al hilo principal solo vuelve un resumen corto. En "agrega X y haz commit", el commit se añade al final de la ruta normal.
- **Sin él** (orquestador desactivado o agente deshabilitado): la propia skill fija `model:` al del `committer` en su cabecera, así que el paso corre en haiku/sonnet y nunca en opus, sin subagentes.
- El modelo sigue a la configuración: el perfil `calidad` lo sube a sonnet; `orchestrator models set committer <modelo>` lo cambia a mano (la skill y el agente se regeneran).
- "Commit" como sustantivo ("arregla el bug del commit…"), preguntas y operaciones como `revert`, `amend`, `rebase` o `push` no activan este flujo.
