---
name: stack-node-ts
description: Convenciones para Node.js y TypeScript (incluye NestJS y Express): tipado estricto, validación, manejo de errores asíncronos y pruebas. Úsala al tocar código Node/TS.
---
Antes de empezar: identifica el gestor de paquetes por el lockfile (`pnpm-lock.yaml`, `yarn.lock`, `package-lock.json`, `bun.lockb`) y usa siempre el mismo. Revisa `tsconfig.json` y los scripts de `package.json`.

## Prácticas
- **Tipado**: evita `any`; usa `unknown` y estrecha el tipo; tipos de dominio compartidos en un solo lugar.
- **Validación en el borde**: esquemas (zod/class-validator/joi según el proyecto) para entradas HTTP, env y mensajes.
- **Asincronía**: `async/await`, siempre manejar rechazos; no mezclar callbacks y promesas; limitar concurrencia en lotes.
- **Errores**: tipos de error del dominio y un manejador central; no filtrar trazas al cliente.
- **NestJS**: módulos con límites claros, inyección por constructor, DTOs validados con pipes, guards para autorización.
- **Dependencias**: no agregar paquetes si la plataforma o el código existente ya lo resuelven.
- **Configuración**: variables de entorno validadas al arranque; nunca leas `.env`.

## Validar
Scripts del proyecto: test, lint y typecheck (`tsc --noEmit` si existe). Ejecuta solo las pruebas afectadas primero.
