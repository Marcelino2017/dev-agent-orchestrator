# Política de seguridad · Security policy

**Español** · [English](#english)

## Español

### Versiones con soporte

Solo la última versión publicada recibe correcciones de seguridad. Comprueba la tuya con:

```bash
npx -y github:Marcelino2017/dev-agent-orchestrator check-update
```

### Cómo reportar una vulnerabilidad

Si encuentras un fallo de seguridad en el orquestador (por ejemplo, una forma de saltarse el guardián, de leer secretos o de ejecutar comandos fuera del proyecto), **no lo publiques en un issue con los detalles**.

Repórtalo de forma privada desde la pestaña **Security** del repositorio → **Report a vulnerability** ([enlace directo](https://github.com/Marcelino2017/dev-agent-orchestrator/security/advisories/new)). Solo lo verá el autor, y la corrección se coordina en ese mismo reporte.

Incluye, cuando puedas: la versión del orquestador y de Claude Code, el sistema operativo, los pasos para reproducirlo y el impacto que tiene.

### Qué cuenta como vulnerabilidad

- Saltarse el guardián con un comando que debería bloquearse (lectura de secretos, borrados fuera del proyecto, ejecución de scripts remotos) o que debería pedir confirmación (archivos críticos, borrado de datos, descartar cambios sin guardar, producción).
- Que el instalador escriba fuera del proyecto o modifique la configuración global del usuario.
- Que la desinstalación deje reglas de permisos o hooks del orquestador.

El guardián es una red de seguridad, no un sandbox: los comandos ofuscados a propósito son una limitación conocida, documentada en [docs/security.md](docs/security.md).

---

<a id="english"></a>

## English

[Español](#español) · **English**

### Supported versions

Only the latest released version receives security fixes. Check yours with:

```bash
npx -y github:Marcelino2017/dev-agent-orchestrator check-update
```

### How to report a vulnerability

If you find a security issue in the orchestrator (for example, a way to bypass the guard, read secrets or run commands outside the project), **do not post the details in an issue**.

Report it privately from the repository's **Security** tab → **Report a vulnerability** ([direct link](https://github.com/Marcelino2017/dev-agent-orchestrator/security/advisories/new)). Only the author will see it, and the fix is coordinated in that same report.

When possible, include the orchestrator and Claude Code versions, the operating system, steps to reproduce and the impact.

### What counts as a vulnerability

- Bypassing the guard with a command that should be blocked (reading secrets, deleting outside the project, running remote scripts) or that should ask for confirmation (critical files, deleting data, discarding uncommitted changes, production).
- The installer writing outside the project or changing the user's global configuration.
- Uninstalling leaving behind the orchestrator's permission rules or hooks.

The guard is a safety net, not a sandbox: deliberately obfuscated commands are a known limitation, documented in [docs/security.en.md](docs/security.en.md).
