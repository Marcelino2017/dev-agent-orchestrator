# ADR-0005: Manifiesto y fusión no destructiva

**Contexto.** Instalación idempotente, actualización sin perder configuración, desinstalación limpia y nunca sobrescribir sin autorización.

**Decisión.**
- `.install-manifest.json` guarda el hash de cada archivo instalado y un registro exacto de lo añadido a `settings.json` (permisos, claves `env`, escalares como `attribution.commit`).
- Archivos: se actualizan solo si coinciden con el hash instalado; si el usuario los editó o ya existían, se conservan (`--force` reemplaza con `.bak`).
- `settings.json`: los hooks propios se identifican por la ruta `.claude/orchestrator/hooks/`; permisos/env/escalares solo se añaden si faltan y se retiran únicamente los registrados.
- `CLAUDE.md`: bloque entre marcadores; el resto del archivo nunca se toca.
- La configuración del usuario se completa con claves nuevas sin pisar valores.

**Alternativas.** Sobrescribir siempre (pierde ediciones); parches con `diff`; plugin con gestión nativa de versiones.

**Consecuencias.** Reversibilidad probada por tests (settings y CLAUDE.md vuelven al estado original). Los cambios manuales sobre archivos instalados se respetan pero hay que revisarlos tras cada actualización (`update` los lista).
