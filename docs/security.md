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
| **Perder trabajo sin guardar** | `git checkout -- <archivo>`, `git checkout .`, `git restore <archivo>`, `git switch -f` → pide confirmación. `git restore --staged` y crear ramas pasan |
| **Rama protegida** (`main`, `master`) | El primer cambio de archivos de la sesión → pide confirmación, para que puedas pedir una rama nueva (`git switch -c <rama>`). Solo una vez por sesión |
| **Historial y publicación** | `git merge`, `git rebase`, `git cherry-pick`, `git commit --amend` → pide confirmación |
| **Producción** | `--env=production`, `RAILS_ENV=production`, `APP_ENV=prod`, `--prod`… → pide confirmación. Ante la duda, se trata como producción |
| **Secretos en el código** | Escribir una clave privada o un token con formato reconocible (AWS, GitHub, GitLab, Slack, Google, Stripe en producción, claves `sk-…`) → pide confirmación y propone usar variables de entorno |
| **Archivos críticos** (configuración, `.env`, dependencias, CI/CD, despliegue, migraciones, autenticación o permisos) | Escribirlos o editarlos → pide confirmación, con el motivo: qué cambia, qué puede afectar y alternativas más seguras |
| **Datos de la base de datos** | `DELETE`, `UPDATE` sin `WHERE`, `migrate:rollback`/`refresh`, `db:rollback`, `prisma migrate reset`, `alembic downgrade`, `flushall` → pide confirmación. Antes de modificar datos, el agente propone copia de seguridad o plan de reversión |
| **Cambios de dependencias** | `npm install <paquete>`, `composer require`, `pip install <paquete>`, `cargo add`, `flutter pub add`… → pide confirmación. Restaurar las existentes (`npm ci`, `composer install`, `flutter pub get`) pasa |
| **Ejecutar código remoto** | `curl … \| bash` y equivalentes → **bloqueado** |
| **Operaciones sobre discos** | `mkfs`, `dd of=/dev/…`, fork bombs → **bloqueado** |
| **Cambiar la configuración global** | `git config --global` (incluso para leer), `npm config set -g`, escribir en `~/.bashrc`, `~/.claude`… → **bloqueado** |
| **Despliegues no autorizados** | `git push`, `kubectl apply`, `terraform apply`, `docker push`, `npm publish`, `vercel`, `fly deploy`… → pide confirmación |
| **Salir del proyecto** | Escribir fuera del proyecto → **bloqueado**. Leer fuera → pide confirmación (salvo la carpeta temporal del sistema) |
| **Bucles entre agentes** | Profundidad de delegación 1, `maxSubagentsPerTurn` y `maxIdenticalDelegations` |
| **Consumo excesivo** | Al alcanzar `maxSessionTokens`, no se lanzan más subagentes |
| **Modificar el propio orquestador** | Escribir en su configuración → pide confirmación |
| **Marcas de agua de IA** (`Co-Authored-By` de una IA, "Generated with …", enlaces de atribución, frases como "generado por <IA>") | En `git commit` y `gh pr create/edit` (incluido el archivo de `-F`) y en el texto nuevo de `Write`/`Edit` → **bloqueado**. Las menciones normales ("integrar la API de OpenAI") no se bloquean |

## Avisos automáticos

Además de bloquear o preguntar, el orquestador te mantiene informado sin gastar tokens de modelo:

| Cuándo | Aviso |
|---|---|
| Al abrir la sesión | Si hay archivos con posibles secretos versionados en git (por ejemplo, `.env`): te lo dice y recomienda sacarlos (`git rm --cached`), añadirlos a `.gitignore` y rotar las claves |
| En cada tarea de desarrollo | En qué rama protegida estás y cuántos archivos tienen cambios sin guardar, para no sobrescribir tu trabajo |
| En tareas grandes (`complex`) | Presenta primero un plan corto (pasos, archivos, riesgos y cómo revertir) y espera tu aprobación |
| Si algo falla dos veces | Se detiene, explica el problema y te consulta en vez de seguir probando |

## Consulta antes de cambios con riesgo

Además del guardián, las instrucciones del orquestador (`CLAUDE.md` y los agentes) obligan a **consultar antes** de tocar archivos críticos, cambiar APIs públicas, contratos entre módulos, esquemas, rutas o integraciones, hacer algo difícil de deshacer o avanzar con dudas sobre el alcance. Al preguntar, el agente explica:

1. Qué quiere cambiar y por qué.
2. Qué puede verse afectado.
3. Su recomendación y alternativas más seguras.

- **Sin permiso no se ejecuta:** busca otra vía sin ese riesgo o deja la tarea pendiente explicando qué falta. Solo sigue con autorización explícita o para probar en un entorno seguro (local, rama aparte, staging).
- **Subagentes:** no pueden preguntarte directamente; responden `CONSULTA:` con esos tres puntos y el hilo principal te traslada la pregunta.
- **Después del cambio:** si algo resultó afectado más de lo previsto, avisa de inmediato con el impacto y cómo revertirlo, y verifica con pruebas o una ejecución real antes de cerrar.
- **Recomendaciones:** al final puede sugerir, breve y aparte, mejoras de seguridad, rendimiento, pruebas o deuda técnica, sin aplicarlas.

Y siempre sigue estas reglas de trabajo: lee el código y sus convenciones antes de cambiarlo, hace solo lo pedido con cambios pequeños, no añade dependencias sin justificarlo, explica antes cómo revertir un cambio de riesgo, verifica cada cambio (pruebas, linter, build) y dice cuando no pudo hacerlo. Al terminar, resume qué cambió, qué archivos tocó, cómo lo verificó y qué queda pendiente.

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
| Confirmación de archivos críticos | `"guard": { "confirmCriticalChanges": false }` la desactiva; `"guard": { "criticalPaths": ["^src/payments/"] }` añade rutas propias |
| Aviso de rama protegida | `"git": { "protectedBranches": ["main", "develop"] }` cambia las ramas; `"git": { "confirmOnProtectedBranch": false }` lo desactiva |
| Detección de secretos | `"guard": { "detectSecrets": false }` desactiva el aviso de secretos versionados y el de claves escritas en el código |
| Plan con aprobación en tareas grandes | `"autonomy": { "planApproval": false }` |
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
- **La detección de secretos solo reconoce formatos conocidos.** Una contraseña o clave sin prefijo característico no se detecta; el aviso de secretos versionados solo revisa nombres de archivo (`.env`, `*.pem`, `credentials`…).
- **El aviso de rama protegida se muestra una vez por sesión.** Si lo rechazas, el orquestador lo recuerda en cada tarea, pero no vuelve a bloquear.
