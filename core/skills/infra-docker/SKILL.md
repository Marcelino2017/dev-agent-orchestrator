---
name: infra-docker
description: Buenas prácticas de Docker y docker-compose: imágenes ligeras y seguras, caché de capas, healthchecks y sin secretos en imágenes. Úsala al tocar Dockerfile o compose.
---
## Dockerfile
- Imagen base con versión fijada (no `latest`); multi-stage para separar compilación de ejecución; usuario no root.
- Orden de capas para aprovechar caché: copiar manifiestos de dependencias, instalar, luego copiar el código. `.dockerignore` completo (`.git`, `node_modules`, `.env`).
- Nunca copies ni hornees secretos en la imagen; usa variables en tiempo de ejecución o secretos de compose/orquestador.

## docker-compose
- Servicios con `healthcheck` y `depends_on` con condición; volúmenes con nombre para datos; redes explícitas si hay varios servicios; perfiles (`profiles`) para servicios opcionales.
- Variables desde `.env` solo en ejecución local; nunca leas `.env`.

## Seguridad operativa
- Prepara los archivos y explica los comandos; no ejecutes `docker push`, `docker system prune` ni despliegues sin autorización.
- Validar localmente: `docker compose config` y `docker build` cuando el usuario lo permita.
