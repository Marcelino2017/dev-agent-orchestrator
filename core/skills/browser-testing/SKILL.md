---
name: browser-testing
description: Probar, validar o consultar páginas en el navegador gastando pocos tokens - pruebas Playwright/Cypress cuando el flujo se repite, lectura de la página como texto en vez de capturas, acciones agrupadas, presupuesto de acciones y parada temprana ante bloqueos. Úsalo siempre que haya que abrir una página, recorrer un flujo en pantalla, validar una funcionalidad en el navegador o buscar datos en un sitio web.
argument-hint: [url o flujo a probar]
model: {{model:browser-tester}}
---
Manejar el navegador es caro sobre todo por las **capturas** y por los **reintentos**. Estas reglas salen de pruebas reales: una búsqueda leída solo como texto se resolvió en 11 acciones y sin capturas; la misma tarea con reintentos tras un bloqueo necesitó 41.

## 0. Quién lo hace y con qué modelo
- **Si el subagente `browser-tester` está disponible**, delega en él con la herramienta Agent (`subagent_type: browser-tester`), indicando la URL, qué comprobar o qué datos traer y las restricciones. Las páginas y capturas quedan en su contexto barato y a ti solo vuelve un resumen corto. No abras el navegador tú en paralelo.
- **Si responde `ESCALAR:`**, repite la delegación una sola vez con un modelo mayor (parámetro `model` de Agent: `sonnet`). No subas a opus para manejar la pantalla.
- **Sin ese subagente**, sigue tú estas reglas, con un modelo barato (haiku o sonnet).

## 1. Elegir la herramienta (de más barata a más cara)
1. **Prueba automatizada** (Playwright, Cypress o el framework e2e del proyecto). Úsala si existe y el flujo se va a repetir: escríbela o amplíala y ejecútala por línea de comandos. Volver a correrla cuesta 0 tokens salvo cuando falla. Para un flujo que se probará varias veces, propón crearla aunque no exista.
2. **Navegador integrado de la app** (`mcp__Claude_Browser__*`): para `localhost`, servidores de desarrollo y previsualizaciones locales.
3. **Claude in Chrome** (`mcp__claude-in-chrome__*`): para sitios externos o cuando el usuario pide su Chrome. Algunos sitios están bloqueados por la propia extensión; si lo dice, no insistas.

Si las herramientas del navegador están diferidas, cárgalas con **una sola** llamada a ToolSearch (`select:` con todas las que vayas a usar, incluido `browser_batch`).

## 2. Leer, no mirar
- Localiza elementos con `find` ("buscador", "botón Guardar") y actúa con su `ref`. Es más preciso que las coordenadas de una captura.
- Lee con `get_page_text` y `max_chars` pequeño (500–1500), o con `read_page` con `filter: "interactive"`, o limitado a la parte que interesa con `ref_id`.
- **Capturas solo para comprobaciones visuales** (maquetación, imágenes, estados de color), con `scale` 0.5 o menos y, si basta, `zoom` sobre la región. Nunca una captura "para ver cómo va".

## 3. Agrupar y esperar
- Usa `browser_batch` con varios pasos previsibles: navegar, clic, escribir, Enter, leer.
- Tras navegar o pulsar Enter, añade una espera de unos 2 s antes de leer. Si lees antes, obtienes la página anterior y hay que repetir.
- Reutiliza la pestaña que ya tienes; no abras una por paso.

## 4. Presupuesto y parada temprana
- Presupuesto orientativo: unas **30 acciones** por tarea. Si se agota, informa de lo conseguido y de lo que falta.
- Para **al primer error de bloqueo** ("site not allowed", "not approved for tool access", página de acceso denegado o un CAPTCHA). Repórtalo literal y no reintentes en bucle: el usuario debe aprobar el sitio o hacerlo él.
- Si la misma acción falla dos veces, cambia de enfoque una vez (otro `find`, leer el texto). Si vuelve a fallar, detente o responde `ESCALAR:`.

## 5. Seguridad y datos
- No inicies sesión con cuentas reales, no compres, no añadas al carrito, no aceptes términos y no envíes formularios. Solo se permiten la búsqueda del sitio y los formularios de la propia app del usuario en pruebas, con datos de prueba.
- Cookies: rechaza las no esenciales. Ubicación o notificaciones: no las concedas.
- Datos tal cual los muestra la página. En precios, distingue el **vigente** del tachado, del de membresía o del de primera compra. En usos, dosis o instrucciones, solo lo que diga la página del producto; si no aparece, dilo.
- Cierra las pestañas que abriste al terminar.

## 6. Respuesta (máx. 150 palabras)
Resultado de cada comprobación (pasa/falla y por qué) o los datos pedidos; URL final; obstáculos y errores literales; número de acciones y de capturas; si hay prueba automatizada, su ruta y el comando.
