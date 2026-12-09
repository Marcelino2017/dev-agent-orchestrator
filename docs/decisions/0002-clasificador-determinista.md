# ADR-0002: Clasificación con reglas locales

**Contexto.** "El costo de clasificar y delegar no debe superar el ahorro". Un agente clasificador (aunque sea Haiku) cuesta tokens y latencia en cada solicitud.

**Decisión.** Un hook `UserPromptSubmit` ejecuta `classify.mjs` (expresiones regulares y heurísticas de longitud/rutas, es/en) y añade una línea de contexto. Las consultas y charlas no reciben inyección.

**Alternativas.** Clasificador con Haiku (más flexible, coste y latencia por solicitud); sin clasificador (todo depende del modelo principal, sin trazabilidad).

**Consecuencias.** Coste de modelo cero y comportamiento predecible y testeable. Es heurístico: puede errar. Mitigaciones: es una sugerencia (el hilo principal decide), es conservador ante riesgo (seguridad/BD/DevOps nunca son `trivial`) y se puede ajustar en `classify.mjs`. Roadmap: afinar con datos del registro.
