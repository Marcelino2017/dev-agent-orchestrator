---
name: db-mysql
description: Buenas prácticas de MySQL y MariaDB: InnoDB, utf8mb4, índices, EXPLAIN y migraciones con cuidado en tablas grandes. Úsala al tocar SQL o migraciones sobre MySQL/MariaDB.
---
## Esquema
- InnoDB y `utf8mb4` (con collation coherente en todo el esquema); claves primarias explícitas; FK con índice; modo SQL estricto activado.
- Tipos apropiados: `DECIMAL` para dinero, `DATETIME`/`TIMESTAMP` conscientes de zona horaria y rango.

## Consultas e índices
- Revisa con `EXPLAIN`; los índices compuestos siguen el orden del prefijo izquierdo; evita funciones sobre columnas indexadas y conversiones implícitas de tipo.
- Evita `SELECT *` y N+1 desde el ORM; limita paginación profunda con `OFFSET` grande (usa keyset).

## Migraciones
- En tablas grandes comprueba si el cambio admite DDL en línea en tu versión (MySQL vs MariaDB difieren); evita bloqueos largos.
- Nunca ejecutes `DROP`/`TRUNCATE` sin autorización explícita.
