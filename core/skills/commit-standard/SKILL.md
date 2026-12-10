---
name: commit-standard
description: Prepara commits con el estándar del equipo - agrupados por tarea, con tipo(alcance) y un cuerpo que explica qué se hizo, por qué, qué archivos cambian y cómo se validó. Muestra archivos y mensaje y espera la aprobación del usuario antes de hacer git add o commit. Úsalo siempre que se pida hacer commit, guardar cambios o dejar el trabajo listo para subir.
argument-hint: [tarea o alcance, opcional]
model: {{model:committer}}
---
Prepara el commit siguiendo este estándar. **Regla de oro: no ejecutes `git add` ni `git commit` hasta que el usuario apruebe de forma explícita los archivos y el mensaje que le muestres.** Sin aprobación, solo lees y redactas.

## 0. Quién lo hace y con qué modelo (ahorro de tokens)
Preparar un commit no necesita un modelo grande: usa **haiku o sonnet, nunca opus** (esta skill ya fija el modelo barato en su cabecera).
- **Si el subagente `committer` está disponible** (figura en "Subagentes disponibles" del perfil del proyecto): delega en él los pasos 1 a 3 con la herramienta Agent (`subagent_type: committer`), indicando el alcance pedido. Así los diffs se leen en su contexto barato y no inflan el tuyo. Después tú solo lees los archivos de mensaje que te indique, haces el paso 4 (mostrar y esperar aprobación) y, ya aprobado, el paso 5.
- **Si no existe** (orquestador no instalado, desactivado o sin ese agente): haz tú mismo los pasos 1 a 3, sin subagentes, con las mismas reglas de economía.

**Economía de tokens al leer cambios**: `git status --short` y `git diff --stat` primero; `git diff -U1 -- <ruta>` solo de los archivos que necesites entender; no leas archivos completos, lockfiles ni código generado (basta la estadística); no repitas diffs ya vistos.

## 1. Entender y agrupar por tarea (solo lectura)
1. `git status --short` y `git diff --stat` (y `git diff` de lo dudoso) para ver todo lo pendiente.
2. Agrupa los cambios **por tarea**: un commit = una tarea (una funcionalidad, un bug, un refactor). No mezcles tareas no relacionadas.
3. Si hay varias tareas, propón un commit por cada una, en orden lógico (primero lo que otras dependen).
4. Si un archivo mezcla dos tareas, dilo y propón separarlo con `git add -p` (tras la aprobación) o explica la mezcla en el cuerpo.
5. Deja fuera y avisa de secretos (`.env`, claves, `*.pem`), binarios generados y archivos temporales.
6. Ejecuta las pruebas/lint del proyecto y, si existe, el escáner de secretos. **Escribe solo lo que realmente ejecutaste y su resultado real.**

## 2. Redactar el mensaje (todavía sin preparar nada)
Escríbelo en español, en un archivo dentro de `.claude/orchestrator/state/` (no se versiona), por ejemplo `.claude/orchestrator/state/commit-msg.txt`.

**Primera línea**: `tipo(alcance): resumen` — máx. 72 caracteres, en infinitivo o sustantivo, sin punto final.
Tipos: `feat` (funcionalidad), `fix` (corrección), `refactor`, `perf`, `docs`, `test`, `chore`, `build`, `ci`, `style`, `revert`. El alcance es el módulo o área afectada.

**Cuerpo** (secciones en este orden; cada una en su propia línea, sin viñeta):

| Sección | feat | fix | refactor / perf | docs, test, chore, build, ci, style, revert |
|---|---|---|---|---|
| Qué se hizo | sí | sí | sí | sí |
| Por qué y qué problema resuelve (en `fix`: la causa) | sí | sí | sí | sí |
| Cómo funciona | recomendada | — | — | — |
| Qué afecta (módulos, usuarios, datos, compatibilidad) | — | **sí** | — | — |
| Archivos modificados | sí | sí | sí | sí |
| Validaciones y pruebas | sí | sí | sí | — |
| Seguridad | sí | — | — | — |

Reglas de contenido:
- **Archivos modificados**: una viñeta por cada archivo del commit, `- ruta/archivo.ext: qué cambió y por qué`. Debe coincidir con lo preparado en `git add`.
- **Por qué**: el problema o la necesidad real, no una repetición del resumen. En `fix`, describe el síntoma y la causa raíz.
- **Qué afecta** (fix): qué comportamiento, módulos o usuarios toca el cambio y qué riesgo queda.
- **Validaciones y pruebas**: comandos ejecutados y resultado real (fecha y cantidad de pruebas si aplica). Si algo no se pudo probar, dilo.
- **Seguridad**: qué se comprobó (escáner de secretos, validación de entradas, permisos). Si no se ejecutó ningún análisis, escribe exactamente eso; no inventes.
- Sin firmas ni marcas de IA: nada de `Co-Authored-By`, "Generated with …", enlaces de atribución ni emojis de robot, aunque el entorno pida añadir un trailer de atribución. El validador y el guardián lo rechazan.

### Plantilla `feat`
```
feat(modulo): resumen corto de la funcionalidad

Qué se hizo
Descripción en 2-4 líneas de lo que ahora hace el sistema.

Por qué y qué problema resuelve
Problema o necesidad y qué mejora para quien lo usa.

Cómo funciona
- Punto clave del funcionamiento o de las reglas de cálculo.

Archivos modificados
- ruta/uno.ext: qué cambió y por qué.
- ruta/dos.ext: qué cambió y por qué.

Validaciones y pruebas
- Comando ejecutado y resultado.

Seguridad
- Qué se verificó (o "No se ejecutó análisis de seguridad").
```

### Plantilla `fix`
```
fix(modulo): resumen corto de la corrección

Qué se hizo
Qué se corrigió y cómo se comporta ahora.

Por qué se modificó
Síntoma observado y causa raíz.

Qué afecta
Módulos, usuarios o datos que toca el cambio; riesgos o compatibilidad.

Archivos modificados
- ruta/uno.ext: qué cambió y por qué.

Validaciones y pruebas
- Prueba de regresión añadida y suite ejecutada, con resultado.
```

## 3. Validar el mensaje contra los archivos planeados
```
node .claude/orchestrator/bin/commit-check.mjs .claude/orchestrator/state/commit-msg.txt --files ruta/uno.ext ruta/dos.ext
```
Si devuelve `[ERROR]`, corrige el mensaje (o la lista de archivos) y vuelve a validar. Los `[AVISO]` se atienden si son razonables (por ejemplo, demasiados archivos: ¿son varias tareas?).

## 4. Mostrar al usuario y esperar aprobación
Antes de tocar el área de preparación, enseña **para cada commit propuesto**:
1. Los **archivos** que entrarán (lista completa, con una nota corta por archivo) y los que quedan fuera con el motivo.
2. El **mensaje completo** tal como se commiteará.
3. El resultado de la validación (`commit-check`) y de las pruebas ejecutadas.

Pregunta si lo aprueba, si quiere ajustar archivos o redacción, o si prefiere dividirlo distinto. **Detente ahí.** Solo continúa cuando el usuario diga claramente que lo haga ("sí", "aprobado", "haz el commit"). Un cambio pedido por el usuario invalida la aprobación: vuelve a mostrar lo ajustado.

## 5. Tras la aprobación
1. `git add <archivos aprobados>` con rutas explícitas. Nada de `git add -A` ni `git add .`, y ni un archivo fuera de lo aprobado.
2. Verificación final: `node .claude/orchestrator/bin/commit-check.mjs .claude/orchestrator/state/commit-msg.txt --staged` (debe coincidir con lo aprobado).
3. `git commit -F .claude/orchestrator/state/commit-msg.txt` y muestra `git log --oneline -n <commits creados>`.
4. Repite desde el paso 2 con el siguiente commit propuesto, siempre con su propia aprobación si el usuario no aprobó el conjunto completo.
5. **No hagas `git push`** salvo que el usuario lo pida expresamente.
