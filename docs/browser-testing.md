# Pruebas en el navegador con pocos tokens

Cuando una tarea necesita abrir una página, recorrer un flujo en pantalla, validar una funcionalidad o buscar datos en un sitio, el orquestador la delega en el subagente **`browser-tester`**, con la skill **`browser-testing`**.

## Cuándo se activa

El clasificador local (0 tokens) lo detecta con frases como estas:

| Solicitud | Ruta |
|---|---|
| "pruébalo en el navegador", "valida el login en localhost:3000", "haz una prueba e2e del checkout", "busca desodorante en www.sitio.com" | solo `browser-tester` |
| "agrega paginación al listado y pruébalo en el navegador" | `explorer → developer → tester → browser-tester` |
| "¿qué navegador recomiendas?" (pregunta) | ninguna: es una consulta |

Si el agente está desactivado, el hilo principal sigue las mismas reglas con la skill.

## Modelo

- Por defecto **haiku** (nivel `economy`). En pruebas reales, haiku navegó, buscó y leyó resultados sin errores ni capturas.
- Si se atasca por limitación del modelo, responde `ESCALAR:` y el hilo principal repite **una vez** con `browser.escalateTo` (por defecto `balanced` = sonnet). Para manejar la pantalla no se usa opus.
- El perfil `calidad` lo sube a sonnet; `orchestrator models set browser-tester sonnet` lo cambia a mano.

## Por qué ahorra

1. **Contexto aislado.** Las páginas leídas y las capturas quedan en el subagente barato; al hilo principal vuelve un resumen de unas 150 palabras.
2. **Texto antes que capturas.** `find`, `read_page` y `get_page_text` con límite de caracteres. Las capturas, solo para comprobaciones visuales y a media resolución.
3. **Acciones agrupadas** con `browser_batch`, y una espera tras navegar para no leer la página anterior y tener que repetir.
4. **Parada temprana.** Si el sitio bloquea o se pierde el permiso, para al primer error. En la prueba de referencia, una búsqueda limpia necesitó 11 acciones; con reintentos tras un bloqueo, 41.
5. **Prueba automatizada.** Si el proyecto tiene Playwright o Cypress y el flujo se repite, se escribe la prueba: volver a ejecutarla no gasta tokens.

## Seguridad

No inicia sesión con cuentas reales, no compra, no añade al carrito y no envía formularios ajenos. Rechaza cookies no esenciales y cierra sus pestañas. Los datos (precios, usos) se reportan tal como los muestra la página; distingue el precio vigente del tachado o del de membresía.

Límites del entorno: la extensión Claude in Chrome bloquea algunos sitios (por ejemplo, tiendas como Amazon), y el navegador integrado puede pedir que el usuario apruebe el sitio. En esos casos el agente se detiene y lo reporta.

## Configuración

| Clave | Por defecto | Qué hace |
|---|---|---|
| `models.agents.browser-tester` | `economy` | Modelo del agente |
| `browser.escalateTo` | `balanced` | Nivel al que se repite la tarea si el agente responde `ESCALAR` |
| `browser.maxActions` | `30` | Presupuesto orientativo de acciones que se le indica |
