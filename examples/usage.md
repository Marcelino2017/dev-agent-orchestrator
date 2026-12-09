# Ejemplos de uso

## 1. Instalar en un proyecto Laravel + Vue

```bash
node bin/orchestrator.mjs install ~/work/mi-tienda --session-model sonnet
node bin/orchestrator.mjs detect ~/work/mi-tienda
# Stacks: docker, git, laravel, node, php, postgres, typescript, vue
```
Se instalan las skills `stack-laravel`, `stack-vue`, `stack-node-ts`, `db-postgres`, `infra-docker`, `vcs-git` y las del núcleo. Las de Django, Rails o Rust no se instalan.

## 2. Una solicitud, tres rutas

| Solicitud | Clasificación | Ruta |
|---|---|---|
| "cambia el texto del botón en `resources/js/Header.vue`" | trivial | directa, sin subagentes |
| "agrega un endpoint para exportar pedidos a CSV con filtros por fecha" | standard | explorer → developer → tester |
| "diseña la arquitectura para pasar el monolito a multi-tenant" | complex | explorer → architect → developer → tester → reviewer |
| "¿cómo funciona el middleware de autenticación?" | consulta | sin inyección (0 coste añadido) |

Lo que ve Claude con la segunda solicitud (una sola línea, ~300 caracteres):

```
[orquestador] Clasificación: standard. Ruta sugerida: explorer → developer → tester. Autonomía total: resolver sin pedir confirmación; preguntar solo ante acciones destructivas, irreversibles o información imposible de inferir. Validar con: ./vendor/bin/pest. Máx. 6 subagentes en este turno.
```

## 3. Forzar el flujo completo

```
/orchestrate migrar el módulo de facturación a colas con reintentos
```

## 4. Cambiar modelos sin tocar la arquitectura

```bash
orchestrator models set architect fable          # un agente
orchestrator models set premium claude-opus-5-5  # fijar versión de un nivel
orchestrator models set explorer sonnet          # menos riesgo de omisiones al explorar
```

## 5. Ver el consumo

```
/orchestrator-status
```
```
Por modelo     claude-sonnet-5-5   facturable   184,200 …
Por agente     main …  developer …  explorer …
Por tarea      a1b2c3d4/9f3e12ab …
```

## 6. Presupuesto y límites

`.claude/orchestrator/orchestrator.config.json`:
```json
{ "limits": { "maxSubagentsPerTurn": 4, "maxSessionTokens": 800000 } }
```
Al agotarse el presupuesto, el guardián deniega nuevas delegaciones y el agente resume y consulta.

## 7. Ahorro con la caché de análisis

El `explorer` guarda lo que averigua:
```bash
echo "Pagos: PaymentService orquesta Stripe; webhooks en app/Http/Webhooks" | node .claude/orchestrator/bin/cache.mjs save pagos app/Services/PaymentService.php
node .claude/orchestrator/bin/cache.mjs get pagos    # fresh → devuelve el resumen; stale → hay que releer
```

## 8. Desactivar temporalmente / desinstalar

```bash
orchestrator disable --target ~/work/mi-tienda
orchestrator uninstall --target ~/work/mi-tienda     # restaura settings.json y CLAUDE.md
```
