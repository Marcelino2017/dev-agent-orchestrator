---
name: stack-java
description: Convenciones para Java y Kotlin en la JVM: build con Gradle o Maven, tipos y nulos, excepciones, colecciones, concurrencia y pruebas con JUnit. Úsala al tocar código Java o Kotlin que no sea de Spring.
---
Revisa `build.gradle(.kts)`/`pom.xml` (versión de Java/Kotlin, plugins, dependencias) y el estilo del código existente antes de editar. Si el proyecto es Spring o Android, combina esta guía con `stack-spring-kotlin` o `stack-android`.

## Prácticas
- **Build**: usa siempre el wrapper (`./gradlew`, `./mvnw`) y no cambies versiones de Java, Kotlin, Gradle ni plugins sin que la tarea lo pida. Dependencias nuevas, solo si son necesarias y en el catálogo de versiones (`libs.versions.toml`) si el proyecto lo usa.
- **Nulos**: en Java, `Optional` para retornos que pueden faltar (nunca en campos ni parámetros) y anotaciones `@Nullable`/`@NonNull` si el proyecto las usa. En Kotlin, tipos no nulos por defecto; evita `!!` y `lateinit` innecesarios.
- **Inmutabilidad**: `final`/`val`, `record` (Java 16+) o `data class` para datos; colecciones inmutables (`List.of`, `listOf`) cuando no se modifican.
- **Excepciones**: no captures `Exception` genérica ni la silencies; envuelve con contexto y conserva la causa. `try-with-resources`/`use {}` para recursos.
- **Concurrencia**: sin estado mutable compartido sin sincronizar; `ExecutorService` o corrutinas antes que hilos sueltos; virtual threads solo si el proyecto ya está en Java 21+.
- **Estilo**: respeta el formateador del proyecto (Spotless, ktlint, google-java-format) y la estructura de paquetes existente.

## Validar
`./gradlew test` (o `./mvnw test`); pruebas con JUnit 5 y la librería de aserciones y mocks que ya use el proyecto (AssertJ, Mockito, MockK).
