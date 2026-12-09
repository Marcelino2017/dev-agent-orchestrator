---
name: arch-microservices
description: Criterios para trabajar en arquitecturas de microservicios: contratos entre servicios, resiliencia, datos por servicio y observabilidad. Úsala al cambiar fronteras o comunicación entre servicios.
---
- **Frontera primero**: identifica a qué servicio pertenece el cambio; no accedas a la base de datos de otro servicio, usa su API o eventos.
- **Contratos**: cambios compatibles hacia atrás (campos nuevos opcionales; no renombrar ni eliminar sin versionar); actualiza OpenAPI/proto/esquemas de eventos y las pruebas de contrato si existen.
- **Resiliencia**: timeouts explícitos, reintentos con backoff solo en operaciones idempotentes, idempotency keys en escrituras, manejo de fallos parciales.
- **Consistencia**: transacciones locales por servicio; consistencia eventual con eventos/sagas cuando el proyecto ya los use.
- **Observabilidad**: logs estructurados con identificador de correlación; métricas y trazas con el estándar del proyecto.
- **Evita el monolito distribuido**: no acoples despliegues ni compartas librerías con lógica de dominio entre servicios sin necesidad.
- **Cambios multi-servicio**: ordena los despliegues (productor compatible antes que consumidor) y documenta el orden en el resumen.
