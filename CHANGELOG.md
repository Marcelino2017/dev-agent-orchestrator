# Cambios

Formato: una sección por versión publicada (etiqueta `vX.Y.Z`), de la más nueva a la más antigua.
Quien tenga el orquestador instalado actualiza con:

```bash
npx -y github:Marcelino2017/dev-agent-orchestrator#vX.Y.Z update
```

## Sin publicar

### Añadido
- Soporte para proyectos **Android**, **Java** y **Flutter/Dart**: el orquestador los detecta (incluido el módulo `app/` de Android y los wrappers `gradlew`/`mvnw`), fija sus comandos de prueba y lint (`./gradlew test`, `./gradlew lint`, `./mvnw test`, `flutter test`, `flutter analyze`) y los permite sin confirmación.
- Skills nuevas `stack-java` (Java y Kotlin en la JVM), `stack-android` y `stack-flutter`.
- La puerta de finalización reconoce `./gradlew testDebugUnitTest`, `gradlew.bat test`, `connectedAndroidTest`, `flutter test` y `dart test`.
- **Consulta antes de cambios con riesgo**: el orquestador y los agentes piden confirmación antes de tocar archivos críticos, cambiar APIs, contratos o esquemas, hacer algo irreversible o avanzar con dudas, explicando qué cambian, qué puede afectar y alternativas más seguras. Los subagentes responden `CONSULTA:` y el hilo principal lo traslada al usuario. Al final pueden sugerir mejoras sin aplicarlas.
- El guardián pide confirmación al escribir archivos críticos (`guard.confirmCriticalChanges`, ampliable con `guard.criticalPaths`), ante cualquier `DELETE`, `UPDATE` sin `WHERE`, reversiones de migraciones y reinicios de base de datos, y al añadir o quitar dependencias.
- **Git y trabajo del usuario**: aviso en cada tarea de la rama protegida (`main`/`master`) y de los cambios sin guardar; confirmación en el primer cambio de archivos de la sesión en una rama protegida (`git.protectedBranches`, `git.confirmOnProtectedBranch`); confirmación para descartar cambios (`git checkout --`, `git restore`), `merge`, `rebase`, `cherry-pick`, `commit --amend` y comandos contra producción.
- **Secretos**: aviso al abrir la sesión si hay secretos versionados en git y confirmación al escribir claves o tokens con formato reconocible (`guard.detectSecrets`).
- **Forma de trabajar**: plan corto con aprobación en tareas grandes (`autonomy.planApproval`), parar y consultar si algo falla dos veces, y resumen final con cambios, archivos, verificación y pendientes.

### Cambiado
- `stack-spring-kotlin` se instala solo en proyectos Spring; un proyecto Kotlin sin Spring (por ejemplo, una app Android) recibe `stack-java`.

### Corregido
- Todos los proyectos se detectaban como Docker aunque no tuvieran `Dockerfile` ni `compose`, y se les instalaba `infra-docker` sin necesidad. Ahora Docker solo se detecta cuando existe uno de esos archivos.

## 0.4.0 — 2026-12-10

### Añadido
- Agente `browser-tester` y skill `browser-testing` para probar, validar o consultar páginas en el navegador con pocos tokens: haiku por defecto y escalado a sonnet una sola vez si responde `ESCALAR`. Prioriza pruebas Playwright/Cypress reutilizables, lee la página como texto antes que con capturas, agrupa acciones y se detiene ante el primer bloqueo.
- El clasificador detecta las peticiones de navegador ("pruébalo en el navegador", "valida en localhost:3000", "e2e") y añade la validación en el navegador al final de una tarea de desarrollo.
- Configuración nueva: `browser.escalateTo` y `browser.maxActions`. Ver [docs/browser-testing.md](docs/browser-testing.md).

### Qué hacer al actualizar
- Nada especial: `update` instala el agente y la skill nuevos y conserva tu configuración.

## 0.3.0 — 2026-12-10

### Añadido
- Aviso de versión nueva: al iniciar Claude Code, el orquestador consulta (una vez al día y en segundo plano) las etiquetas publicadas en GitHub y, si hay una más nueva, avisa con el comando para actualizar. Nunca actualiza solo. Se desactiva con `updates.check: false`.
- Comando `orchestrator check-update` para comprobarlo a mano.
- `update` muestra la versión anterior y la nueva.
- Estándar de commits: skill `commit-standard`, agente `committer` (modelo barato) y validador `commit-check.mjs`; nunca hace `git add`/`git commit` sin aprobación.
- Bloqueo de marcas de agua de IA en commits, PR y código (`guard.blockAiMarks`).

## 0.2.0 — 2026-12-09

### Añadido
- Registro de agentes y orquestadores (`list`, `info`, `add`, `remove`, `new`, `validate`) e instalación con `npx` sin clonar.
- Disparadores por palabras clave, puerta de pruebas al terminar y perfiles de coste (`ahorro`, `equilibrado`, `calidad`).
