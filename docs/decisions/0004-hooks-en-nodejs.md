# ADR-0004: Hooks e instalador en Node.js sin dependencias

**Contexto.** Debe funcionar en Windows, macOS y Linux, sin pasos de compilación y sin dependencias que instalar en cada proyecto. Los stacks objetivo incluyen JS/TS.

**Decisión.** Todo el runtime y el instalador son ES modules de Node >= 18 con solo módulos integrados. Los hooks usan la forma exec (`command: "node"`, `args: […]`) para evitar problemas de comillas y shells; `--shell-hooks` genera la forma shell para versiones antiguas.

**Alternativas.** Bash/PowerShell (dos implementaciones, frágiles); Python (no siempre presente en proyectos JS/PHP); binario compilado (más pesado de distribuir).

**Consecuencias.** Requiere Node en la máquina del desarrollador (el instalador y `doctor` lo comprueban). Las pruebas se ejecutan con `node --test`. La ruta del script usa `${CLAUDE_PROJECT_DIR}`.
