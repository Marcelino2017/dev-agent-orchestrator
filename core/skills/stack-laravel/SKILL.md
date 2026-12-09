---
name: stack-laravel
description: Convenciones para PHP y Laravel: Eloquent, validación, migraciones, colas, pruebas con Pest/PHPUnit y Pint. Úsala al tocar código Laravel.
---
Antes de escribir código, revisa `composer.json` (versión de Laravel/PHP) y copia la estructura existente (controladores, servicios, acciones).

## Prácticas
- **Validación** en Form Requests; autorización con Policies/Gates; controladores delgados, lógica en servicios/acciones solo si el proyecto ya los usa.
- **Eloquent**: precarga relaciones con `with()` para evitar N+1; `fillable`/`guarded` explícito; scopes para consultas repetidas; transacciones (`DB::transaction`) en escrituras múltiples.
- **Migraciones**: nuevas migraciones, nunca editar las ya aplicadas; índices y claves foráneas explícitas; `down()` coherente.
- **API**: API Resources para dar forma a las respuestas; códigos HTTP correctos.
- **Colas/Eventos**: trabajos idempotentes; `ShouldQueue` para tareas lentas.
- **Config**: usa `config()`, nunca `env()` fuera de archivos de configuración; nunca leas `.env`.
- **Estilo**: `./vendor/bin/pint` si está instalado; tipos y retornos declarados.

## Validar
`php artisan test` (o `./vendor/bin/pest`); para un caso: `php artisan test --filter NombreDelTest`. Análisis estático si existe: `./vendor/bin/phpstan`.
