# Seguridad y autonomía

Autonomía significa **menos interrupciones, no menos controles**. Tres capas:

1. **Permisos nativos** (`.claude/settings.json`): `defaultMode: acceptEdits` (solo si no estaba definido; desactivable con `--no-autonomy`); `allow` para los comandos de prueba/lint/build detectados; `ask` para push, despliegues e infraestructura; `deny` para leer `.env`, claves y `secrets/`.
2. **Hook `guard.mjs`** (PreToolUse), con tres respuestas: `deny`, `ask` o dejar pasar.
3. **Límites de delegación**: profundidad 1, máximo de subagentes por turno, detección de delegaciones idénticas repetidas, presupuesto de tokens opcional.

## Qué cubre el guardián

| Riesgo | Respuesta |
|---|---|
| Exponer secretos (`.env`, `*.pem`, `id_rsa`, `credentials`, `secrets/`) | `Read`/`cat`/`type`… → **deny**; escribir → ask; `git add` de secretos → deny |
| Leer información sensible innecesariamente | Idem; los agentes tienen la instrucción de no abrirlos |
| Comandos destructivos | `rm -rf` sobre `/`, `~`, `..` o fuera del proyecto → deny; recursivo dentro del proyecto → ask (carpetas de build como `node_modules` pasan); `git reset --hard`, `clean -f`, `DROP`/`TRUNCATE`, `migrate:fresh` → ask |
| Modificar configuración global | `git config --global`, `npm config set -g`, escribir en `~/.bashrc`, `~/.claude`… → deny |
| Despliegues no autorizados | `kubectl apply`, `terraform apply`, `docker push`, `npm publish`, `vercel`, `fly deploy`… → ask |
| Fuera del alcance del proyecto | Escritura fuera del proyecto → deny; lectura fuera → ask (excepto temporal del sistema) |
| Ciclos infinitos entre agentes | Profundidad 1 + `maxSubagentsPerTurn` + `maxIdenticalDelegations` |
| Superar límites de consumo | `maxSessionTokens` deniega nuevas delegaciones |
| Escribir en la configuración del propio orquestador | ask |
| Marcas de agua de IA (`Co-Authored-By` de una IA, "Generated with …", enlaces de atribución, "generado por <IA>") | En `git commit` / `gh pr create/edit` (incluido el archivo de `-F`) y en el texto nuevo de `Write`/`Edit` → **deny** (`guard.blockAiMarks`). Las menciones normales ("integrar la API de OpenAI") no se bloquean |

## Puerta de finalización con pruebas

El guardián (`PreToolUse`, activo también dentro de subagentes) anota qué archivos de código se editan y cuándo se ejecuta un comando de pruebas. Al terminar el turno, el hook `Stop` (`gate.mjs`) comprueba si hubo ediciones sin pruebas posteriores y, en ese caso, pide a Claude ejecutarlas antes de resumir.

- Solo cuenta código: no `.md`, `.json`, `.yml`, `.claude/`, `node_modules`, `vendor`, etc.
- Reconoce el comando de pruebas del proyecto detectado y los habituales (`npm test`, `pytest`, `php artisan test`, `cargo test`, `go test`…).
- Bloquea **una vez por turno** (`completion.maxBlocksPerTurn`) y nunca cuando Claude ya continúa por un `Stop` previo: no hay bucles.
- Exige *ejecutar* las pruebas, no que pasen; si fallan, el flujo normal ordena corregir. Sin comando de pruebas detectado, no actúa.
- Desactivar: `"completion": { "requireTests": false }` en `orchestrator.config.json`.

## Limitaciones honestas

- El guardián analiza texto de comandos: es una red de seguridad, no un sandbox. Un comando ofuscado puede escapar; para aislamiento real usa el sandbox de Claude Code o contenedores.
- Los patrones se pueden ampliar en `guard.extraAskPatterns` (expresiones regulares).
- Si el hook falla, la sesión continúa (los hooks nunca rompen Claude Code); `orchestrator doctor` detecta hooks sin registrar.
- Desactivar el orquestador (`disable`) vuelve inertes los hooks; las reglas `permissions` permanecen.
