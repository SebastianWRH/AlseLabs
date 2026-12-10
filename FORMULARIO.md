# Formulario de solicitudes · Web3Forms

Migración de ShipMyForm a Web3Forms. Conserva el diseño, las validaciones y la selección del servicio desde los planes.

**Estado: código preparado en fix/web3forms-email; pendiente de configurar una Access Key auténtica para alselabspe@gmail.com y verificar recepción.**

## Configuración del destinatario

Web3Forms requiere una Access Key creada para alselabspe@gmail.com. Esa clave determina el destinatario. El correo visible de contacto no determina dónde se entregan los mensajes.

Configurar la clave en el atributo value del campo oculto name="access_key" de index.html. El campo está vacío: no se inventó una clave. Con JavaScript se bloquea el envío si la clave falta o tiene un formato inválido y se conservan los datos escritos.

La Access Key de Web3Forms es pública y admite su uso en HTML. No sustituirla por contraseñas de Gmail, claves SMTP ni credenciales privadas de otro servicio.

## Funcionamiento

- POST directo desde el navegador a https://api.web3forms.com/submit.
- subject incluye el servicio; from_name identifica AlSe Labs; email y replyto permiten responder al visitante.
- botcheck es una casilla trampa para bots.
- El envío con JavaScript elimina redirect del cuerpo y espera JSON con success=true y un HTTP correcto.
- Los errores conservan los campos. El botón se bloquea mientras hay una solicitud pendiente. No hay reintentos automáticos.
- Sin JavaScript y con una clave configurada, se realiza un POST normal y se continúa a la confirmación del proveedor.

## Publicación

La rama principal conserva la integración anterior hasta disponer de una clave válida y probar una entrega real. Antes de publicar esta rama: configurar la clave del buzón correcto, enviar una prueba desde Vercel y comprobar su llegada a Gmail, incluidas las categorías y Spam. Una respuesta HTTP correcta no demuestra por sí sola la recepción en Gmail.

Documentación: https://docs.web3forms.com/getting-started/installation · https://docs.web3forms.com/getting-started/api-reference · https://docs.web3forms.com/getting-started/troubleshooting
