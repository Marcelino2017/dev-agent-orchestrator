# ADR-0006: Modelo de autonomía

**Contexto.** El usuario quiere que el agente se lance solo a desarrollar o corregir lo que se pida, sin comprometer la seguridad.

**Decisión.** Autonomía por capas: (1) instrucciones en CLAUDE.md y la línea inyectada por solicitud ("resolver sin pedir confirmación"); (2) permisos nativos: `defaultMode: acceptEdits` y `allow` de los comandos de prueba/lint/build detectados; (3) guardián PreToolUse que deniega o pide confirmación en acciones de riesgo; (4) límites de delegación. No se usa `bypassPermissions`.

**Alternativas.** `bypassPermissions` (máxima autonomía, sin red de seguridad); preguntar siempre (seguro pero lento).

**Consecuencias.** Las ediciones y las pruebas fluyen sin preguntar; los comandos fuera de la lista y las acciones irreversibles siguen pidiendo permiso. El usuario puede relajarlo conscientemente (`autonomy.level`, reglas `allow`) o endurecerlo (`--no-autonomy`).
