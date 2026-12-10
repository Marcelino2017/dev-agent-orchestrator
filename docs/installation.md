# Instalación, actualización y desinstalación

Requisitos: Node.js >= 18 y Claude Code. Nada se instala de forma global: todo vive en el proyecto.

## Instalar

Sin clonar (recomendado), desde la carpeta del proyecto:

```bash
npx -y github:Marcelino2017/dev-agent-orchestrator install --session-model sonnet
npx -y github:Marcelino2017/dev-agent-orchestrator add bugfix-orchestrator   # paquetes del registro (opcional)
```
Cualquier comando de esta guía funciona igual anteponiendo `npx -y github:Marcelino2017/dev-agent-orchestrator` en lugar de `orchestrator`. Para fijar versión: `...dev-agent-orchestrator#v0.3.0`. Paquetes disponibles y cómo publicar los tuyos: [registry.md](registry.md).

Clonando el repositorio:

```bash
git clone <tu-repo>/dev-agent-orchestrator.git ~/tools/dev-agent-orchestrator

# Linux/macOS
~/tools/dev-agent-orchestrator/install.sh /ruta/a/tu-proyecto
# Windows (PowerShell)
~\tools\dev-agent-orchestrator\install.ps1 C:\ruta\a\tu-proyecto
# o, en cualquier sistema
node ~/tools/dev-agent-orchestrator/bin/orchestrator.mjs install /ruta/a/tu-proyecto
```

Opciones útiles: `--dry-run` (simula), `--session-model sonnet|opusplan`, `--all-skills`, `--no-autonomy`, `--shell-hooks` (Claude Code antiguo sin soporte de `args` en hooks), `--force`.

La instalación es **idempotente**, rechaza instalarse en tu carpeta de usuario, en la raíz o en este repositorio, y **no sobrescribe** archivos existentes sin `--force` (que deja copia `.bak`).

## Qué escribe en el proyecto

| Ruta | Contenido | ¿Versionar? |
|---|---|---|
| `.claude/agents/*.md` | Subagentes | Sí (comparte el equipo) |
| `.claude/skills/*/SKILL.md` | Skills del stack detectado + core | Sí |
| `.claude/orchestrator/{hooks,lib,bin}` | Runtime | Sí |
| `.claude/orchestrator/orchestrator.config.json` | Tu configuración (nunca se pisa) | Sí |
| `.claude/orchestrator/state/`, `cache/` | Estado y consumo local | No (se ignora solo) |
| `.claude/settings.json` | Fusión de hooks/permisos/env/attribution | Sí |
| `CLAUDE.md` | Bloque entre `<!-- dev-agent-orchestrator:start/end -->` | Sí |

## Actualizar

No hace falta estar pendiente: al iniciar Claude Code, el orquestador comprueba una vez al día si hay una versión publicada más nueva y, si la hay, Claude te avisa con el comando exacto. Nunca se actualiza solo. Para comprobarlo a mano:

```bash
npx -y github:Marcelino2017/dev-agent-orchestrator check-update
```

Para actualizar con npx, en el proyecto (la etiqueta evita que npx use una copia antigua en caché):

```bash
npx -y github:Marcelino2017/dev-agent-orchestrator#vX.Y.Z update
```

Con clon:

```bash
cd ~/tools/dev-agent-orchestrator && git pull
node bin/orchestrator.mjs update /ruta/a/tu-proyecto
```
Se actualizan los archivos sin modificar; los que editaste se conservan y se listan; la configuración conserva tus valores y gana las claves nuevas. Las skills se recalculan según el stack detectado. Al terminar muestra la versión anterior y la nueva. Novedades de cada versión: [CHANGELOG.md](../CHANGELOG.md). Cómo se publican: [releasing.md](releasing.md).

## Activar / desactivar y configurar

```bash
orchestrator disable|enable
orchestrator models set architect fable
orchestrator skills disable stack-vue
orchestrator skills enable stack-rust
orchestrator detect --json
orchestrator doctor
orchestrator status
```
(`--target <dir>` si no estás en la carpeta del proyecto.)

## Desinstalar

```bash
node bin/orchestrator.mjs uninstall /ruta/a/tu-proyecto          # --keep-config para conservar la configuración
```
Retira los archivos instalados (los modificados por ti se conservan salvo `--force`), revierte `settings.json` clave por clave, quita el bloque de `CLAUDE.md` y borra directorios vacíos. Si el orquestador creó `settings.json` o `CLAUDE.md`, los elimina.
