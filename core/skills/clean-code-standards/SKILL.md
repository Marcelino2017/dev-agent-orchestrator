---
name: clean-code-standards
description: Estándares de ingeniería: Clean Code, SOLID, DRY, KISS, YAGNI, TDD, seguridad desde el diseño y pruebas. Úsala al diseñar, escribir o revisar código.
---
**Prioridad cero**: respeta la arquitectura, convenciones y versiones del proyecto. No introduzcas patrones, dependencias ni abstracciones sin un requisito concreto que las justifique.

## Checklist
- **Clean Code**: nombres que revelan intención, funciones pequeñas con una responsabilidad, sin comentarios que repitan el código, sin código muerto.
- **SOLID** (si el diseño crece): responsabilidad única, depender de abstracciones donde ya existan puntos de extensión, no forzar interfaces con una sola implementación.
- **DRY**: elimina duplicación de conocimiento, no de apariencia; tres repeticiones antes de abstraer.
- **KISS / YAGNI**: la solución más simple que cumpla el requisito actual; nada "por si acaso".
- **TDD**: con infraestructura de pruebas, escribe la prueba que falla, haz que pase, refactoriza. Bug => prueba que lo reproduce primero.
- **Seguridad por diseño**: valida y sanea entradas en el borde, consultas parametrizadas, mínimo privilegio, secretos fuera del código y de los logs, errores sin filtrar detalles internos.
- **Pruebas**: unitarias para lógica, integración para fronteras (BD, HTTP); deterministas e independientes.
- **Rendimiento**: mide antes de optimizar; vigila N+1, bucles anidados costosos y cargas innecesarias.
- **Cambios**: diff pequeño y enfocado; no mezclar refactor con funcionalidad.
