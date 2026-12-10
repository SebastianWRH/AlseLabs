# Formulario de solicitudes de AlSe Labs

El formulario de `index.html` está conectado a **alselabspe@gmail.com** a través de ShipMyForm. Funciona con el alojamiento estático del sitio, sin instalar dependencias ni publicar contraseñas o claves SMTP.

## Activación del correo (una sola vez)

1. Abre el correo de activación de **ShipMyForm** enviado a **alselabspe@gmail.com** al realizar la prueba de integración, revisando también Spam.
2. Sigue su enlace y completa la activación. Esta acción habilita la cuenta gratuita y las notificaciones por correo. Hasta entonces las solicitudes quedan retenidas en el proveedor; no se ha confirmado su entrega en Gmail.
3. Publica los tres archivos del sitio juntos (`index.html`, `styles.css` y `script.js`). Para probarlo localmente, sírvelo por HTTP; evita abrirlo con `file://`.
4. Envía una solicitud desde la web publicada y comprueba su recepción en **alselabspe@gmail.com**. El proveedor crea un formulario por correo y sitio de origen.

El endpoint real respondió **HTTP 200** con **`{"ok":true}`** a la prueba técnica del 10 de diciembre de 2026. Esto confirma la aceptación de la solicitud por el proveedor, no la recepción del correo. La activación debe realizarla el propietario del buzón.

Según la documentación consultada, antes de activar se retienen como máximo **10 solicitudes durante 14 días**. Actívalo antes de recibir clientes. El plan gratuito incluye **250 solicitudes al mes**; el proveedor puede cambiar sus límites. No requiere configurar un dominio de correo.

## Comportamiento

- Nombre, correo, servicio y descripción son obligatorios; negocio y WhatsApp son opcionales.
- Los botones de planes abren el formulario con el servicio seleccionado.
- Los mensajes incluyen el servicio en el asunto y todos los datos del formulario. El campo `_replyto` contiene el correo del solicitante para responderle directamente.
- El envío con JavaScript mantiene al visitante en la página. El botón se bloquea mientras se procesa y solo muestra éxito si el servicio lo confirma; los errores conservan los datos para reintentar.
- Sin JavaScript, el formulario realiza un POST normal a ShipMyForm y muestra la confirmación del proveedor.
- Hay un campo trampa `_gotcha` para bots y el proveedor aplica su filtro de spam. Se puede configurar protección adicional desde su panel.
- Los enlaces que dicen expresamente WhatsApp siguen abriendo ese canal. Las solicitudes del formulario y el enlace de correo apuntan a **alselabspe@gmail.com**.

## Verificación local

Ejecuta `python -m http.server 8000 --bind 127.0.0.1` desde esta carpeta y visita `http://127.0.0.1:8000`. Revisa los campos obligatorios, la selección desde los planes y las vistas de celular y escritorio.

Verificaciones realizadas: JavaScript sin errores de sintaxis, revisión visual en escritorio y celular, validación de campos y 13 pruebas del flujo con respuestas simuladas (éxito, rechazo, HTTP 500, fallo de red, tiempo de espera, reintento, bloqueo de duplicados y antispam). Además, un envío real desde el navegador fue aceptado por ShipMyForm y mostró la confirmación en la página. La recepción en Gmail queda pendiente de la activación del destinatario.

Documentación: https://shipmyform.com/docs/instant · Envíos con JavaScript: https://shipmyform.com/resources/submit-form-with-fetch · Planes: https://shipmyform.com/pricing
