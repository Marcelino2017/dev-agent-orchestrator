---
name: arch-monorepo
description: Trabajo en monorepos (workspaces de npm/pnpm/yarn, Nx, Turborepo, Cargo, Gradle): acotar comandos al paquete afectado y respetar límites entre paquetes. Úsala en repositorios con varios paquetes.
---
- **Identifica la herramienta** (`pnpm-workspace.yaml`, `workspaces` en `package.json`, `nx.json`, `turbo.json`, `[workspace]` en Cargo, `settings.gradle`) y úsala para ejecutar tareas.
- **Acota comandos** al paquete afectado y sus dependientes (p. ej. `pnpm --filter <pkg> test`, `turbo run test --filter=<pkg>`, `cargo test -p <crate>`, `nx affected -t test`) en lugar de ejecutar todo el repositorio.
- **Límites**: importa otros paquetes por su API pública/nombre de paquete, no por rutas relativas que crucen paquetes; no crees dependencias circulares.
- **Dependencias**: versiones coherentes entre paquetes; añade la dependencia en el paquete que la usa, no en la raíz, salvo herramientas de desarrollo compartidas.
- **Configuración**: respeta las configuraciones raíz (lint, tsconfig base) y sus extensiones por paquete.
- **Lectura mínima**: antes de explorar, localiza el paquete (`explorer`) y trabaja solo en su directorio.
