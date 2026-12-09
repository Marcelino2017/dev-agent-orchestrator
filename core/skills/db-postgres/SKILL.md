---
name: db-postgres
description: Buenas prácticas de PostgreSQL: diseño de esquema, índices, EXPLAIN, migraciones seguras y transacciones. Úsala al tocar SQL o migraciones sobre PostgreSQL.
---
## Esquema
- Tipos precisos: `timestamptz` para instantes, `numeric` para dinero, `uuid`/`bigint` para claves; restricciones (`NOT NULL`, `UNIQUE`, `CHECK`, FK) en la base de datos, no solo en la aplicación.

## Consultas e índices
- Diagnostica con `EXPLAIN (ANALYZE, BUFFERS)`; crea índices que respondan a consultas reales (B-tree por defecto, GIN para `jsonb`/arrays/texto, parciales para subconjuntos frecuentes).
- Evita `SELECT *`, funciones sobre columnas indexadas en el `WHERE` y N+1 desde el ORM.

## Migraciones seguras
- `CREATE INDEX CONCURRENTLY` en tablas grandes (fuera de transacción); añadir columnas con valor por defecto y `NOT NULL` en pasos si la tabla es grande; evita reescrituras de tabla y bloqueos largos.
- Migraciones reversibles cuando el framework lo permita; nunca ejecutes `DROP`/`TRUNCATE` sin autorización explícita.

## Transacciones
- Alcance mínimo; orden consistente de bloqueos para evitar deadlocks; nivel de aislamiento por defecto salvo necesidad demostrada.
