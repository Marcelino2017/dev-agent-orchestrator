---
name: stack-spring-kotlin
description: Convenciones para Java/Kotlin con Spring Boot: inyección por constructor, transacciones, DTOs, Flyway/Liquibase, null-safety y pruebas. Úsala al tocar código Spring o Kotlin.
---
Revisa `build.gradle(.kts)`/`pom.xml` (versión de Spring Boot, Kotlin/Java) y la estructura de paquetes existente.

## Prácticas
- **Inyección por constructor**; sin `@Autowired` en campos. Propiedades de configuración con `@ConfigurationProperties`.
- **Capas**: controlador -> servicio -> repositorio; DTOs en la frontera HTTP, no expongas entidades JPA.
- **Transacciones**: `@Transactional` en la capa de servicio con el alcance mínimo; cuidado con carga perezosa fuera de la transacción y con N+1 (`fetch join`, `@EntityGraph`).
- **Validación**: Bean Validation (`@Valid`) en DTOs; manejo central de errores con `@ControllerAdvice`.
- **Kotlin**: aprovecha null-safety y `data class` para DTOs; evita `!!`; corrutinas solo si el proyecto ya las usa; cuidado con clases finales y plugins `kotlin-spring`/`kotlin-jpa`.
- **Esquema**: migraciones con Flyway/Liquibase si existen; nunca `ddl-auto=update` en producción.
- **Secretos** fuera del código y de `application.*`.

## Validar
`./gradlew test` (o `mvn test`); pruebas de integración con el mecanismo existente (p. ej. Testcontainers, solo si ya está en el proyecto).
