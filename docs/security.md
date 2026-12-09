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

## Limitaciones honestas

- El guardián analiza texto de comandos: es una red de seguridad, no un sandbox. Un comando ofuscado puede escapar; para aislamiento real usa el sandbox de Claude Code o contenedores.
- Los patrones se pueden ampliar en `guard.extraAskPatterns` (expresiones regulares).
- Si el hook falla, la sesión continúa (los hooks nunca rompen Claude Code); `orchestrator doctor` detecta hooks sin registrar.
- Desactivar el orquestador (`disable`) vuelve inertes los hooks; las reglas `permissions` permanecen.
