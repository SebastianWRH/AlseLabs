# Asistente de AlSe Labs

## Qué está implementado

El terminal del Hero se reemplazó por `alselabs.assistant`, integrado en el diseño existente. Mantiene HTML, CSS y Vanilla JavaScript, con una función Node.js de Vercel en `/api/chat`. La altura del panel es fija; solo el historial tiene desplazamiento. El formulario de Web3Forms, las tarjetas de proyectos y el botón flotante de WhatsApp conservan su funcionamiento.

La interfaz incluye el mensaje de bienvenida solicitado, cuatro sugerencias, preguntas libres, streaming SSE, indicador de generación, reinicio, recuperación de errores y un resumen editable antes de abrir WhatsApp. El resumen es extractivo: reúne los últimos mensajes del visitante, incluido un borrador pendiente, sin inventar requerimientos ni enviar nada automáticamente. Usa `51987179034`, el número existente del botón flotante.

La conversación completada se conserva mediante `sessionStorage`: máximo 20 mensajes, restaurables durante 2 horas. La siguiente consulta envía como máximo 11 turnos y 10.000 caracteres en total. El reinicio borra el historial, cancela la solicitud pendiente y descarta respuestas tardías.

## Archivos y arquitectura

| Archivo | Responsabilidad |
| --- | --- |
| `index.html` | Terminal accesible y diálogo de revisión de WhatsApp |
| `assistant.css` | Apariencia, altura fija, estados y adaptación móvil |
| `assistant.js` | Conversación, streaming, sesión y derivación; nunca contiene secretos |
| `api/chat.js` | Validación, protecciones, orquestación y respuesta SSE |
| `api/chat-config.js` | Disponibilidad pública y clave pública de Turnstile |
| `knowledge/alselabs.json` | Datos comerciales publicados; editar aquí para actualizar al asesor |
| `lib/assistant/knowledge.js` | Instrucciones de comportamiento y separación de datos no confiables |
| `lib/assistant/providers/gemini.js` | Adaptador REST de Google Gemini |
| `lib/assistant/providers/index.js` | Contrato común delta/done para añadir otros proveedores sin cambiar el navegador |
| `lib/assistant/security.js` | Orígenes, cuerpos, roles, identidad HMAC y validación de Turnstile |
| `lib/assistant/rate-limit.js` | Contadores y deduplicación atómicos compartidos en Redis |
| `shared/sse.js` | Parser SSE acotado, compartido por navegador y adaptador |
| `scripts/build.mjs` | Copia únicamente activos públicos a `public/` |
| `scripts/dev.mjs` | Servidor de desarrollo local con endpoints reales |
| `tests/assistant.test.js` | Pruebas del endpoint y los adaptadores con upstreams controlados |
| `tests/ui-server.mjs` | Fixtures de interfaz explícitamente marcadas; nunca se publican |
| `vercel.json`, `package.json`, `.env.example`, `.gitignore` | Despliegue, comandos y configuración segura |

Para un proveedor nuevo, implementar el mismo generador de eventos en `lib/assistant/providers/`, registrarlo en el selector y ampliar la validación de configuración. La interfaz no conoce el proveedor. Actualmente solo Gemini está implementado; no hay fallback simulado.

## Variables de entorno en Vercel

En el proyecto **AlseLabs**, abrir **Settings → Environment Variables** y añadir las variables para **Production**. Añadirlas también para Preview solo si se quiere activar el asistente en esos dominios.

| Variable | Valor / procedencia |
| --- | --- |
| `GEMINI_API_KEY` | Clave privada del proyecto en Google AI Studio |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite`, o un modelo habilitado en el proyecto de Google |
| `AI_PROVIDER` | `gemini` |
| `UPSTASH_REDIS_REST_URL` | URL REST HTTPS de una base Redis de Upstash, sin rutas adicionales |
| `UPSTASH_REDIS_REST_TOKEN` | Token privado REST con permisos de lectura/escritura y EVAL |
| `TURNSTILE_SITE_KEY` | Clave pública de un widget Managed de Cloudflare Turnstile |
| `TURNSTILE_SECRET_KEY` | Clave privada del mismo widget |
| `CHAT_ALLOWED_ORIGINS` | `https://alselabs.vercel.app`; agregar orígenes completos separados por comas. Se admite una barra final; no rutas, parámetros ni comodines |
| `CHAT_DAILY_REQUEST_LIMIT` | Opcional: `200` por defecto, máximo permitido `2000` |
| `CHAT_MAX_OUTPUT_TOKENS` | Opcional: `1024` por defecto, máximo permitido `2048` |

El modelo recomendado se comprobó en el catálogo oficial de Google el 11 de diciembre de 2026. Los modelos disponibles y sus cuotas pueden cambiar; ajustar `GEMINI_MODEL` sin modificar el frontend.

### Activación exacta

1. Crear la clave de Gemini en [Google AI Studio](https://aistudio.google.com/apikey). Habilitar el modelo y configurar cuotas/presupuesto en Google. No pegar la clave en el repositorio ni en el chat.
2. Crear Redis en [Upstash](https://console.upstash.com/), copiar URL REST y token privado a las variables de Vercel. Usar una base dedicada o contemplar el prefijo `alse:chat:`; las distintas instancias comparten estos contadores.
3. En Cloudflare, crear un widget **Turnstile Managed** para `alselabs.vercel.app` y los dominios propios que se vayan a usar. Para desarrollo, añadir `localhost` y `127.0.0.1`. Copiar las dos claves a Vercel. El servidor comprueba `hostname` y la acción `alselabs_chat` en cada consulta; no hay bypass del desafío.
4. Guardar todas las variables de la tabla. Conservar el framework **Other**; `vercel.json` establece `npm run build`, salida `public/` y funciones Node.js. Node está fijado a `22.x`.
5. En **Deployments**, hacer **Redeploy** del último commit de `main`. Los cambios de variables no se aplican a despliegues ya existentes.
6. Abrir `https://alselabs.vercel.app/api/chat-config`: debe mostrar `available: true`. Solo se devuelve la clave pública de Turnstile y el límite de longitud, nunca secretos.
7. Probar una sugerencia desde la web, continuar con otra pregunta y verificar que mantiene contexto. Confirmar que Google registra una solicitud real del modelo elegido.
8. Probar reinicio, recuperar una sesión tras recargar y abrir el resumen de WhatsApp. El mensaje debe poder editarse antes de que el visitante lo envíe.

Sin la clave de Gemini **o sin Redis/Turnstile**, el estado es **No disponible** y `/api/chat` devuelve **503**. No se generan respuestas de sustitución. Si las credenciales existen pero son incorrectas, el endpoint devuelve un error seguro y conserva la consulta en la interfaz; no expone el error crudo del proveedor.

Si `/api/chat` devuelve `403` con `{"error":"origin"}`, comprobar `CHAT_ALLOWED_ORIGINS`. La configuración normaliza barras finales, mayúsculas del dominio y puertos predeterminados, manteniendo una lista exacta de orígenes. No autoriza dominios nuevos ni acepta rutas. El error `verification` corresponde a Turnstile y se trata por separado. Tras corregir una variable, volver a desplegar.

Para Gemini se envía únicamente `maxOutputTokens` dentro de `generationConfig`, conservando los valores predeterminados de muestreo. No se envía `candidateCount`, incompatible con Gemini 3 y 4. Los errores públicos distinguen `provider_auth` (clave), `provider_access` (permisos del proyecto), `provider_model` (modelo/ruta), `provider_setup` (prerrequisitos), `provider_request` (petición), `provider_limit` (cuota), `provider_unavailable` (servicio) y `provider_empty` (sin texto). Solo se leen 16 KB del cuerpo de error de Google y nunca se devuelve ni registra su mensaje crudo.

## Límites y seguridad

- Solo POST JSON en `/api/chat`; GET en `/api/chat-config`. Lista exacta de orígenes, comprobación de host y rechazo de peticiones cross-site. No se habilita CORS abierto.
- Mensaje de usuario: 1.800 caracteres; cuerpo: 24 KB; contexto: 11 mensajes alternados y 10.000 caracteres; respuesta: hasta 6.000 caracteres y el límite de tokens configurado.
- Redis ejecuta Lua de forma atómica: 6 intentos/minuto y 30 intentos/24 horas por IP (guardada como HMAC, no IP cruda), más reserva de `requestId` durante 5 minutos. Vercel sobrescribe `X-Forwarded-For`; en desarrollo se usa la IP del socket.
- Después de Turnstile válido: hasta 12 generaciones/minuto y 200/24 horas globales por defecto. Intentos sin verificación válida no consumen la cuota global de IA. Las ventanas comienzan con la primera solicitud; no son días calendario. Los intentos de proveedor fallidos sí consumen su reserva, para limitar abuso y reintentos costosos.
- Si Redis falla, se bloquea la generación; no hay un contador en memoria que pueda reiniciarse o eludirse entre instancias serverless.
- Turnstile se valida en el servidor: token de un solo uso, `hostname` exacto y acción `alselabs_chat`. La clave pública no sustituye a la privada.
- Timeout de servidor: 35 segundos; interfaz: 45 segundos; máximo de función: 60 segundos. El cierre de conexión cancela la generación. No se reintenta automáticamente.
- Se omiten correos y teléfonos del contexto enviado a Gemini. No se pasan IPs a Gemini ni a Siteverify. No se registran cuerpos, prompts, tokens o IPs. La información escrita en la conversación se procesa en Google bajo las condiciones de la cuenta del propietario; `sessionStorage` describe únicamente la persistencia de esta web, no la retención del proveedor.
- Los mensajes se insertan con `textContent`, sin HTML ni Markdown ejecutable. Los enlaces de WhatsApp proceden del número publicado, no de respuestas del modelo.
- Mitigación de prompt injection: roles y tamaños validados, instrucciones del servidor separadas, historial tratado como no confiable y sin herramientas/credenciales en el contexto. Un modelo generativo no garantiza ausencia absoluta de errores; los precios siguen siendo referenciales y el equipo confirma las condiciones.
- Los límites reducen y acotan el consumo, pero no constituyen un límite de facturación monetario. Configurar además cuotas y alertas en Google.

## Desarrollo y pruebas

```powershell
npm install
# Para pruebas reales locales: copiar .env.example a .env.local y completar las variables.
npm run dev
# http://127.0.0.1:3000
npm test
npm run build
```

`npm run dev` sin credenciales prueba el estado real de indisponibilidad. No abrir con `file://` ni servir solo con Python, porque `/api/chat` necesita Node/Vercel.

Las pruebas del backend cubren métodos, orígenes, validación, contexto, minimización de datos, errores de Gemini, streams interrumpidos, límites, Redis caído, Turnstile inválido y ausencia de secretos. Los proveedores externos se sustituyen únicamente dentro de las pruebas; no se han validado credenciales reales no proporcionadas.

Validación del 11 de diciembre de 2026: **19 pruebas del backend aprobadas**; build público verificado sin secretos, código del servidor ni fixtures; revisión de escritorio y móvil (390 y 320 píxeles, incluido espacio para verificación compacta). En el entorno local de interfaz se comprobaron las cuatro sugerencias, Enter, streaming, persistencia tras recargar, XSS como texto literal, resumen editable, error con borrador recuperable y reinicio/cancelación durante una solicitud pendiente. La altura del panel se mantuvo fija. El endpoint real sin configuración devuelve 503 y la interfaz muestra «No disponible». La conexión con Gemini/Redis/Turnstile reales queda pendiente de configurar las variables del propietario.

Para repetir la comprobación visual aislada: `npm run build` y `node tests/ui-server.mjs`, luego `http://127.0.0.1:3001`. La franja «PRUEBA LOCAL CON FIXTURES · SIN IA REAL» identifica este entorno. Sirve para probar sugerencias, streaming, XSS, persistencia, reinicio/cancelación y errores; no debe publicarse ni presentarse como IA real.

Referencias oficiales: [Gemini: modelos](https://aistudio.google.com/docs/models), [streaming](https://aistudio.google.com/api-reference/generate-content), [Vercel Node.js](https://vercel.com/docs/functions/runtimes/node-js), [Redis REST](https://upstash.com/docs/redis/features/restapi), [Turnstile Siteverify](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/).
