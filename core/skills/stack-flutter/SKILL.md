---
name: stack-flutter
description: Convenciones para Flutter y Dart: widgets, gestión de estado, null safety, async, plataformas Android/iOS y pruebas con flutter test. Úsala al tocar código Dart o una app Flutter.
---
Revisa `pubspec.yaml` (versión de Dart/Flutter, gestor de estado como Riverpod, Bloc o Provider, enrutador) y `analysis_options.yaml` antes de editar. Sigue la estructura de carpetas existente (por funcionalidad o por capas).

## Prácticas
- **Widgets**: pequeños y componibles; `const` siempre que se pueda; `StatelessWidget` por defecto y `StatefulWidget` solo con estado local real; nada de lógica de negocio en `build()`.
- **Estado**: usa el gestor que ya tiene el proyecto, sin introducir otro. Separa UI, estado y datos (repositorios/servicios).
- **Null safety**: evita `!` y `late` innecesarios; modela la ausencia con tipos nulos y comprobaciones explícitas.
- **Async**: `async`/`await` con manejo de errores; comprueba `mounted` (o `context.mounted`) antes de usar el `BuildContext` tras un `await`; cancela `StreamSubscription` y controladores en `dispose()`.
- **Rendimiento**: `ListView.builder` para listas largas; evita reconstrucciones amplias (`const`, selectores del gestor de estado); imágenes con tamaño adecuado.
- **Plataformas**: cambios en `android/` o `ios/` solo si la tarea lo exige; permisos declarados en el manifiesto y en `Info.plist`.
- **Dependencias**: `flutter pub add` solo si es necesario; no subas versiones mayores sin pedirlo. Textos traducibles en los `.arb` si el proyecto usa `intl`.

## Validar
`flutter analyze` y `flutter test` (en Dart puro, `dart analyze` y `dart test`). Las pruebas de integración (`integration_test/`) necesitan un dispositivo o emulador: ejecútalas solo si hay uno y dilo si no se pudieron correr.
