---
name: stack-android
description: Convenciones para apps Android nativas con Kotlin o Java: arquitectura MVVM, Jetpack Compose o vistas, ciclo de vida, corrutinas, recursos, permisos y pruebas con Gradle. Úsala al tocar código de una app Android.
---
Revisa `app/build.gradle(.kts)` (`minSdk`, `targetSdk`, Compose o vistas XML, inyección con Hilt/Koin), `AndroidManifest.xml` y la arquitectura existente antes de editar.

## Prácticas
- **Arquitectura**: UI → `ViewModel` → repositorio → fuente de datos. La lógica sale de `Activity`/`Fragment`/composables; el estado de UI se expone como `StateFlow` (o `LiveData` si el proyecto lo usa).
- **Compose**: composables sin efectos secundarios; estado elevado (*state hoisting*); `remember`/`rememberSaveable` con criterio; `LaunchedEffect` con claves correctas; previsualizaciones con datos falsos.
- **Ciclo de vida**: recoge flujos con `repeatOnLifecycle` o `collectAsStateWithLifecycle`; nunca guardes `Context` de una `Activity` en objetos de larga vida.
- **Hilo principal**: nada de red, disco ni base de datos en el hilo principal; corrutinas con `viewModelScope` y `Dispatchers.IO` inyectados.
- **Recursos**: textos en `strings.xml` (nunca en el código), dimensiones y colores del tema; respeta modo oscuro y accesibilidad (`contentDescription`).
- **Permisos y seguridad**: pide permisos en tiempo de ejecución solo cuando se usan; sin claves de API en el código ni en el repositorio; `exported` explícito en componentes del manifiesto.
- **Persistencia**: Room con migraciones explícitas; DataStore en lugar de `SharedPreferences` en código nuevo si el proyecto ya lo usa.

## Validar
`./gradlew testDebugUnitTest` (pruebas unitarias) y `./gradlew lint`. Las pruebas instrumentadas (`connectedAndroidTest`) necesitan un emulador o dispositivo: ejecútalas solo si hay uno disponible y dilo si no se pudieron correr.
