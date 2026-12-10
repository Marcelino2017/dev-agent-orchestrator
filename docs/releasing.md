# Publicar una versión nueva

Los proyectos que ya tienen el orquestador **no se actualizan solos**. Al iniciar Claude Code, el orquestador consulta (una vez al día, en segundo plano) las etiquetas `vX.Y.Z` del repositorio. Si hay una más nueva que la instalada, Claude avisa al usuario con el comando para actualizar. Por eso **solo cuenta lo que se publica con etiqueta**; lo que se sube a `main` sin etiqueta no se anuncia.

## Pasos

1. Termina y prueba los cambios: `npm test`, `node bin/orchestrator.mjs validate` y, si tocaste hooks, agentes, skills o la configuración, la prueba en sesión real `node bin/orchestrator.mjs smoke-test` (gasta unos centavos; ver [claude-code-capabilities.md](claude-code-capabilities.md)).
2. Sube la versión en `package.json` según el cambio:
   - `0.3.0 → 0.3.1`: correcciones.
   - `0.3.0 → 0.4.0`: funcionalidades nuevas.
   - `0.x → 1.0.0`: cambios que rompen algo (por ejemplo, claves de configuración renombradas).
3. Añade la sección de la versión al principio de [CHANGELOG.md](../CHANGELOG.md): qué se añadió, qué se corrigió y si el usuario tiene que hacer algo.
4. Haz commit (`chore(release): vX.Y.Z`), crea la etiqueta y súbelas:
   ```bash
   git tag vX.Y.Z
   git push origin main --tags
   ```

La versión de `package.json` y la etiqueta deben coincidir: el instalador guarda la de `package.json` en el proyecto y el aviso compara con la etiqueta.

## Qué ve el usuario

- Al abrir Claude Code: "Hay una versión nueva del orquestador: 0.4.0 (instalada: 0.3.0)", con el comando `npx -y github:Marcelino2017/dev-agent-orchestrator#v0.4.0 update`. Como mucho una vez al día por versión.
- A mano: `npx -y github:Marcelino2017/dev-agent-orchestrator check-update`.
- `update` reemplaza los archivos del orquestador que el usuario no modificó, conserva los que editó (y los lista), mantiene su configuración y añade las claves nuevas.

El comando lleva la etiqueta (`#vX.Y.Z`) para que `npx` no reutilice una copia antigua en caché.

## Privacidad y desactivación

La comprobación solo pide a la API pública de GitHub la lista de etiquetas del repositorio (`updates.repo`); no envía nada del proyecto. Sin conexión no avisa ni bloquea. Se desactiva con `"updates": { "check": false }` en `.claude/orchestrator/orchestrator.config.json`, o con la variable de entorno `DEV_ORCH_OFFLINE=1`.
