---
name: stack-django
description: Convenciones para Python y Django (incluye DRF): ORM eficiente, migraciones, serializers, configuración por entorno y pruebas. Úsala al tocar código Django.
---
Revisa la versión de Django/Python en `requirements`/`pyproject` y la estructura de apps existente.

## Prácticas
- **ORM**: `select_related` (FK/OneToOne) y `prefetch_related` (M2M/inversas) para evitar N+1; `F()`/`Q()` para operaciones en base de datos; `transaction.atomic` en escrituras múltiples.
- **Migraciones**: `makemigrations` genera, revisa el SQL/operaciones; nunca edites migraciones ya aplicadas; migraciones de datos separadas del esquema.
- **DRF**: serializers con validación explícita; permisos por vista; paginación por defecto; no exponer campos sensibles.
- **Vistas**: lógica de negocio fuera de las vistas si el proyecto ya usa servicios/managers.
- **Settings**: valores sensibles desde variables de entorno; nunca leas `.env`; `DEBUG` falso en producción.
- **Seguridad**: protección CSRF activa; `mark_safe` solo con contenido controlado.

## Validar
`python manage.py test` o `pytest` (según el proyecto); `python manage.py makemigrations --check` para detectar migraciones faltantes.
