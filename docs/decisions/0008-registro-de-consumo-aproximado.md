# ADR-0008: Registro de consumo aproximado

**Contexto.** Se pidió registrar tokens por modelo, agente y tarea "cuando la plataforma lo permita". Claude Code ofrece `/usage`, campos de línea de estado y OpenTelemetry, pero no un hook con el uso por subagente.

**Decisión.** Los hooks `Stop`/`SubagentStop` leen de forma incremental las transcripciones JSONL (principal y de subagentes), deduplican por id de mensaje y escriben `state/usage.jsonl`. `status.mjs` agrega. La "tarea" es el identificador de turno que genera el hook de enrutado.

**Alternativas.** OpenTelemetry (exacto pero requiere infraestructura); línea de estado (solo sesión actual); no registrar.

**Consecuencias.** Funciona sin infraestructura, pero depende de un formato no contractual: es aproximado y degrada en silencio. Para facturación manda `/usage`. El presupuesto `maxSessionTokens` usa tokens facturables (entrada+salida+escritura de caché) y solo bloquea nuevas delegaciones.
