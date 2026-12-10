# Seguridad y autonomía

**Español** · [English](security.en.md)

Autonomía significa **menos interrupciones, no menos controles**. El orquestador resuelve las tareas sin pedir confirmación a cada paso, pero toda acción pasa antes por tres capas de protección.

| Capa | Dónde vive | Qué hace |
|---|---|---|
| **1. Permisos nativos** | `.claude/settings.json` | Ediciones sin fricción (`acceptEdits`), comandos de prueba/lint/build permitidos, confirmación para push y despliegues, lectura de secretos bloqueada |
| **2. Guardián** | Hook `PreToolUse` (`guard.mjs`) | Revisa cada comando y cada archivo antes de que se ejecute o se escriba: lo **bloquea**, **pide confirmación** o lo deja pasar |
| **3. Límites de delegación** | Configuración (`limits`) | Sin delegación anidada, máximo de subagentes por turno, detección de bucles y presupuesto de tokens opcional |

Para reportar una vulnerabilidad del propio orquestador, consulta [SECURITY.md](../SECURITY.md).

## Qué protege el guardián

| Riesgo | Respuesta |
|---|---|
| **Exponer secretos** (`.env`, `*.pem`, `id_rsa`, `credentials`, `secrets/`) | Leerlos (`Read`, `cat`, `type`…) → **bloqueado**. Añadirlos a git (`git add .env`) → **bloqueado**. Escribirlos → pide confirmación. Las plantillas (`.env.example`) sí se pueden leer |
| **Comandos destructivos** | `rm -rf` sobre `/`, `~`, `..` o fuera del proyecto → **bloqueado**. Borrado recursivo dentro del proyecto → pide confirmación (las carpetas de build como `node_modules` pasan). `git reset --hard`, `git clean -f`, `DROP`/`TRUNCATE`, `migrate:fresh` → pide confirmación |
| **Ejecutar código remoto** | `curl … \| bash` y equivalentes → **bloqueado** |
| **Operaciones sobre discos** | `mkfs`, `dd of=/dev/…`, fork bombs → **bloqueado** |
| **Cambiar la configuración global** | `git config --global` (incluso para leer), `npm config set -g`, escribir en `~/.bashrc`, `~/.claude`… → **bloqueado** |
| **Despliegues no autorizados** | `git push`, `kubectl apply`, `terraform apply`, `docker push`, `npm publish`, `vercel`, `fly deploy`… → pide confirmación |
| **Salir del proyecto** | Escribir fuera del proyecto → **bloqueado**. Leer fuera → pide confirmación (salvo la carpeta temporal del sistema) |
| **Bucles entre agentes** | Profundidad de delegación 1, `maxSubagentsPerTurn` y `maxIdenticalDelegations` |
| **Consumo excesivo** | Al alcanzar `maxSessionTokens`, no se lanzan más subagentes |
| **Modificar el propio orquestador** | Escribir en su configuración → pide confirmación |
| **Marcas de agua de IA** (`Co-Authored-By` de una IA, "Generated with …", enlaces de atribución, frases como "generado por <IA>") | En `git commit` y `gh pr create/edit` (incluido el archivo de `-F`) y en el texto nuevo de `Write`/`Edit` → **bloqueado**. Las menciones normales ("integrar la API de OpenAI") no se bloquean |

## Puerta de finalización: no terminar sin probar

El guardián anota qué archivos de código se editan y cuándo se ejecuta un comando de pruebas. También lo hace dentro de los subagentes. Al terminar el turno, el hook `Stop` (`gate.mjs`) comprueba si hubo ediciones sin pruebas posteriores y, en ese caso, pide ejecutarlas antes de resumir.

- **Solo cuenta código:** no `.md`, `.json`, `.yml`, `.claude/`, `node_modules`, `vendor`, etc.
- **Reconoce los comandos de prueba** del proyecto detectado y los habituales (`npm test`, `pytest`, `php artisan test`, `cargo test`, `go test`…).
- **Sin bucles:** bloquea una sola vez por turno (`completion.maxBlocksPerTurn`) y nunca cuando Claude ya continúa por un `Stop` anterior.
- **Exige ejecutar las pruebas, no que pasen.** Si fallan, el flujo normal ordena corregir. Sin un comando de pruebas detectado, no actúa.

## Cómo desactivar o ajustar cada protección

Todas las claves están en `.claude/orchestrator/orchestrator.config.json`. Referencia completa en [configuration.md](configuration.md).

| Protección | Cómo ajustarla |
|---|---|
| Ediciones sin confirmación (`acceptEdits`) | Instala con `--no-autonomy` o usa `"autonomy": { "level": "guided" }`: el instalador deja de fijar `acceptEdits` |
| Bloqueo de marcas de agua de IA | `"guard": { "blockAiMarks": false }` |
| Trabajar fuera del proyecto | `"guard": { "allowOutsideProject": true }` o, mejor, solo algunas rutas con `"guard": { "allowedPaths": ["…"] }` |
| Pedir confirmación para más comandos | Añade expresiones regulares en `"guard": { "extraAskPatterns": ["…"] }` |
| Puerta de finalización | `"completion": { "requireTests": false }` |
| Límites de delegación | `limits.maxSubagentsPerTurn`, `limits.maxIdenticalDelegations`, `limits.maxSessionTokens` (`0` = sin límite) |
| Permisos nativos | Edita `permissions.allow`, `ask` y `deny` en `.claude/settings.json`. El orquestador no pisa tus reglas |
| Todo el orquestador | `orchestrator disable` deja los hooks inertes (las reglas de `permissions` se mantienen); `orchestrator uninstall` lo retira todo |

## Limitaciones

- **No es un sandbox.** El guardián analiza el texto de los comandos: un comando ofuscado puede escapar. Para aislamiento real, usa el sandbox de Claude Code o contenedores.
- **Si un hook falla, la sesión continúa.** Los hooks nunca rompen Claude Code; `orchestrator doctor` detecta hooks sin registrar.
- **En una carpeta no confiada** (por ejemplo, `claude -p` sin aceptar la confianza), Claude Code ejecuta los hooks pero ignora las reglas `permissions.allow`.
- **Algunas reglas son estrictas a propósito.** Por ejemplo, `git config --global` se bloquea también para leer.
