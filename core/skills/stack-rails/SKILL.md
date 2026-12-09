---
name: stack-rails
description: Convenciones para Ruby on Rails: Active Record, strong params, migraciones reversibles, N+1 y pruebas con Minitest/RSpec. Úsala al tocar código Rails.
---
Revisa la versión de Rails/Ruby (`Gemfile.lock`) y si el proyecto usa Minitest o RSpec.

## Prácticas
- **Controladores delgados**; lógica de dominio en modelos/servicios según la convención del proyecto; strong parameters siempre.
- **Active Record**: `includes`/`preload` para N+1; validaciones a nivel de modelo y restricciones a nivel de base de datos; scopes con nombre; callbacks con moderación.
- **Migraciones**: reversibles (`change` con operaciones reversibles o `up/down`); índices y claves foráneas; no editar migraciones ya aplicadas; cuidado con bloqueos en tablas grandes.
- **Seguridad**: protección CSRF, parámetros filtrados en logs, `html_safe` solo con contenido controlado.
- **Trabajos**: Active Job idempotente.

## Validar
`bin/rails test` o `bundle exec rspec`; `bin/rails db:migrate:status` para revisar migraciones.
