---
name: stack-rust
description: Convenciones para Rust: manejo de errores con Result, propiedad y préstamos, clippy, rustfmt y pruebas con cargo. Úsala al tocar código Rust.
---
Revisa `Cargo.toml` (edición, dependencias, workspace) y el estilo de errores existente (`thiserror`, `anyhow`, tipos propios).

## Prácticas
- **Errores**: `Result` y el operador `?`; `thiserror` para librerías, `anyhow` para binarios (solo si ya están en el proyecto); evita `unwrap()`/`expect()` fuera de pruebas o invariantes demostradas.
- **Propiedad**: prefiere referencias y slices a clonar; clona de forma consciente; evita `Rc<RefCell>` sin necesidad.
- **API**: tipos que hagan estados inválidos irrepresentables; visibilidad mínima (`pub(crate)`).
- **Concurrencia**: usa el runtime que ya use el proyecto (p. ej. tokio); no bloquees en contextos asíncronos.
- **`unsafe`**: solo con justificación y comentario `SAFETY`.
- **Dependencias**: añade crates solo con justificación y con las `features` mínimas.

## Validar
`cargo fmt --check`, `cargo clippy -- -D warnings`, `cargo test`. En workspaces, acota con `-p <crate>`.
