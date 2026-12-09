---
name: stack-react
description: Convenciones para React y Next.js: hooks, estado, efectos, rendimiento medido y pruebas con Testing Library. Úsala al tocar componentes React.
---
Revisa la versión de React/Next y el enrutamiento (App Router vs Pages Router) antes de editar. Sigue el estilo del proyecto (componentes de función, TS o JS).

## Prácticas
- **Hooks**: reglas de hooks; dependencias de efectos completas; limpieza de suscripciones/timers; evita efectos para lo que se puede calcular durante el render.
- **Estado**: lo más cerca posible de donde se usa; elevar o usar el gestor del proyecto solo si hace falta; no duplicar estado derivado.
- **Rendimiento**: `memo`/`useMemo`/`useCallback` solo con medición; keys estables en listas; dividir código con carga diferida donde ya sea patrón.
- **Next.js**: separa componentes de servidor y cliente (`"use client"` solo donde se necesite); datos en el servidor cuando sea posible.
- **Formularios y datos**: estados de carga y error explícitos; validación compartida con el backend si existe.
- **Accesibilidad**: elementos semánticos, labels, foco gestionado.

## Validar
React Testing Library/Jest/Vitest según el proyecto (`<pm> test`); lint y `tsc --noEmit` si existen.
