# ADR-0007: Roster mínimo de agentes

**Contexto.** La lista inicial proponía 12 agentes. Cada agente añade su descripción al contexto y complejidad de mantenimiento; los redundantes cuestan tokens sin aportar.

**Decisión.**
- *Clasificador* → no es agente: hook determinista (ADR-0002).
- *Backend* y *frontend* → un solo `developer`; las diferencias de tecnología viven en skills que se cargan según el stack detectado.
- *Optimización de rendimiento* → cubierta por `reviewer` (hallazgos de rendimiento) y `db-specialist` (consultas/índices); se activa con la bandera `perf`.
- *Orquestador principal* → bloque de CLAUDE.md + hooks; el agente `orchestrator` es opcional (`claude --agent`).
- Se conservan `explorer`, `architect`, `db-specialist`, `tester`, `reviewer`, `security-auditor`, `devops`, `doc-writer`.

**Consecuencias.** 9 agentes de ~40 palabras de descripción cada uno. Un agente nuevo debe justificarse frente a "una skill más" (ver `creating-agents.md`).

**Adenda (commits).** Se añade `committer` como excepción justificada: su trabajo (leer diffs y redactar mensajes) es separable, de solo lectura y no requiere un modelo grande; delegarlo en nivel `economy` mantiene los diffs fuera del contexto del hilo principal. Ver [commit-standard.md](../commit-standard.md).

**Adenda (navegador).** Se añade `browser-tester` por la misma razón: manejar el navegador genera mucho contexto (páginas leídas, capturas) que no debe arrastrar el hilo principal. Las pruebas reales mostraron que un subagente en nivel `economy` (haiku) usa las herramientas del navegador sin problemas si lee la página como texto. Escala a `balanced` solo cuando responde `ESCALAR`. Ver [browser-testing.md](../browser-testing.md).
