# Estrategia de modelos (evaluación de la propuesta inicial)

Referencia de alias (API de Anthropic, según la documentación de Claude Code): `opus` → Opus 5.5, `sonnet` → Sonnet 5.5, `haiku` → Haiku 5.5, `fable` → Fable 5.2 (tareas más difíciles y largas). En otros proveedores (Bedrock, Google Cloud, Foundry…) los alias pueden resolver a versiones anteriores; fija un ID completo si necesitas consistencia.

## Veredicto sobre la distribución propuesta

La división Opus (razonar) / Sonnet (implementar) / Haiku (procesar) es sensata. Mejoras aplicadas:

1. **El hilo principal es el mayor consumidor**: arrastra todo el contexto en cada turno. Si la sesión usa Opus por defecto, el ahorro de delegar se diluye. Recomendación: sesión en `sonnet` u `opusplan`, y Opus solo vía `architect`.
2. **Clasificar no necesita ningún modelo**: ni siquiera Haiku. Las reglas locales cuestan 0 tokens y evitan la latencia de una llamada previa.
3. **Haiku para explorar, con salvaguarda**: un resumen barato puede omitir detalles. El `explorer` devuelve punteros `ruta:línea`; el hilo principal lee el código crítico antes de editarlo.
4. **Revisión y seguridad en nivel `balanced`** por defecto; súbelas a `premium` solo para cambios críticos (autenticación, pagos, datos personales).
5. **Esfuerzo (`effort`) como segundo control de coste**: el `architect` va en `high`; el resto usa el valor por defecto del modelo. Se configura en `effort` sin tocar agentes.
6. **Escalado puntual, no permanente**: ante un bloqueo real, el hilo principal puede pasar `model` en la delegación concreta.
7. **Opus no se usa para tareas que Sonnet resuelve**: `developer`, `tester`, `db-specialist`, `devops` están en Sonnet.

## Perfiles de coste

Un solo comando ajusta modelos, esfuerzo, límites y si el diseño (`architect`) también interviene en tareas normales:

```bash
orchestrator profile                       # perfil activo y disponibles
orchestrator profile set ahorro            # o equilibrado | calidad
orchestrator profile set calidad --session-model opusplan
orchestrator install --profile ahorro      # al instalar
```

| | ahorro | equilibrado (por defecto) | calidad |
|---|---|---|---|
| explorer, doc-writer | haiku | haiku | sonnet |
| developer, tester, devops, db-specialist | sonnet | sonnet | sonnet (developer con esfuerzo `high`) |
| reviewer, security-auditor | sonnet | sonnet | **opus** |
| committer (commits) | haiku | haiku | sonnet |
| browser-tester (navegador; sube a sonnet si responde `ESCALAR`) | haiku | haiku | sonnet |
| architect | sonnet, esfuerzo medio | opus, `high` | opus, `xhigh` |
| `architect` en tareas normales | no | no | **sí** (`routing.planStandard`) |
| subagentes por turno / rondas de revisión | 4 / 1 | 6 / 2 | 8 / 3 |
| modelo de sesión recomendado | sonnet | sonnet | opusplan |

El perfil sobrescribe esos valores y restaura los del núcleo; no toca los modelos de agentes de paquetes ni el resto de tu configuración. Después puedes seguir afinando con `models set`. El modelo del hilo principal solo cambia si pasas `--session-model`.

## Cómo cambiarlo

```bash
orchestrator models list
orchestrator models set architect fable        # un agente
orchestrator models set premium claude-opus-5-5 # un nivel completo, fijando versión
```
O edita `.claude/orchestrator/orchestrator.config.json` y ejecuta `orchestrator update`.

## Cuándo compensa delegar

Delegar tiene un coste fijo (instrucciones + resumen devuelto, y contexto propio del subagente). Es rentable cuando el subagente absorbe mucho contexto que el hilo principal no necesita (búsquedas amplias, lectura de logs, ejecución de pruebas verbosas) o cuando el trabajo cabe en un modelo más barato. Por eso los cambios `trivial` van por ruta directa.
