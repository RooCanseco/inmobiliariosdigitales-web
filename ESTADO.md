# inmobiliariosdigitales.com: estado del proyecto

**Última actualización:** 8 de octubre de 2026
**En línea:** https://inmobiliariosdigitales.com (HTTPS Let's Encrypt)
**Código:** este repositorio → GitHub privado `RooCanseco/inmobiliariosdigitales-web`
**Deploy:** Easypanel `vps_canseco` → app `inmobiliariosdigitales-web` (Dockerfile, puerto 80). El Auto Deploy no es confiable: **después de cada push hay que dar Deploy**.
**DNS (Hostinger):** `A @` y `A www` → `76.13.224.116`; registros de Resend (DKIM `resend._domainkey`, SPF/MX en `send.`, DMARC). No tocar.

## Qué es
Comunidad **educativa** del sector inmobiliario (México y LATAM). Clase en vivo y gratuita **cada jueves 7:00 pm CDMX** por Google Meet. Rodrigo Canseco aparece como **ponente** (tono institucional). **Nunca vender GogoBot en el sitio**: la oferta va al final de la clase (invitación a `/aplicar`).

## Páginas
| Ruta | Qué hace |
|---|---|
| `/` | Home ordenado por las dudas del visitante: hero (collage) → cinta → qué recibes (con temas) → para quién → cómo funciona + registro a la próxima clase → ponente (CANSECO OS en 4 pasos y cifras en USD) → próximas clases → FAQ → cierre |
| `/clases` | Biblioteca con filtros por tema. De las próximas, solo la siguiente se ve normal; las demás atenuadas (aún no abren registro) |
| `/clases/[slug]` | Página única por clase (estilo Luma): antes de la fecha = registro sin distracciones (sin "agregar al calendario" ni "más clases"; botón fijo "Reservar mi lugar" en móvil); después = grabación (YouTube) y más clases |
| `/clase-en-vivo` | Siempre la próxima clase (URL para anuncios y bio) |
| `/clase?t=TOKEN` | Enlace personal: registra el clic y redirige a la sala de Meet (noindex) |
| `/gracias` | Último paso: confirmar por WhatsApp (botón con mensaje prellenado) + calendario |
| `/agendar?f=&t=` | Agregar la clase a Google Calendar o Apple/Outlook con el enlace personal (lo manda el agente; noindex) |
| `/panel` | Panel interno (noindex, acceso por código al correo). Pestañas: Próxima clase (solo el webinar que viene: embudo, registros por día, países y gráficas de calidad, origen, perfil y publicidad, retos que contaron) · Todas las clases (tabla, asistencia, registros) · Chats (bandeja de WhatsApp: ver y contestar, pausar/reanudar agente, comentar respuestas) · Agente (prueba sin WhatsApp + indicaciones del equipo) · Mensajes (seguimiento de envíos) · Gasto y ajustes |
| `/clases.json` | Lista de clases que lee el agente de WhatsApp |

## Ventana de registro
Solo se puede registrar a la clase de esta semana: el registro a cada clase **abre el viernes anterior a las 00:00 (CDMX)**. Lo valida `id_registrar` (error `aun_no_abre`, aplica a landing y agente); la página de una clase que aún no abre muestra "El registro abre el viernes …" en lugar del formulario, y el agente ofrece la clase abierta.

## Cómo se agrega una clase
Archivo `src/content/clases/AAAA-MM-DD-slug.md` (ver los existentes). **Mantener siempre 2 clases futuras cargadas**; si no, `/clase-en-vivo` muestra una clase pasada. Después: push + Deploy.
Serie actual "Del anuncio a la venta": 1) 15 oct agente de IA en WhatsApp; 2) 22 oct más leads no es más ventas. Propuestas: 29 oct anuncios de la competencia; 5 nov seguimiento y CRM; 12 nov atribución.
Fecha de inicio y jueves sin clase: `src/data/site.ts` → `CLASE.inicio`, `CLASE.sinClase`.

## Base de datos
Supabase, proyecto **expo-bienes-raices** (`rkuveeimojmhdkajzpca`), esquema **`comunidad`** (separado de las tablas de la Expo en `public`). El plan gratis solo permite 2 proyectos activos y la Expo sigue registrando la Guía. Cuando el webinar genere ingresos: proyecto propio (Pro). Detalle en `supabase/README.md`.

Tablas: contactos, sesiones, registros, asistencias, meet_participantes, eventos, mensajes, tarifas, facturas, conversaciones, entrantes, agente_pruebas, agente_notas, admins, admin_codigos, admin_sesiones, ajustes.

Funciones públicas (clave publicable): `id_registrar` (landing; si ya estaba registrado devuelve `ya_registrado` sin duplicar eventos), `id_reenviar_acceso` (reenvía el acceso al correo, máx. 1 cada 10 min), `id_entrar` (enlace personal). Interna: `id_wa_registrar` (agente).
Calificado = Inmobiliaria o Desarrollador, o Broker/asesor que ya invierte en publicidad.

## Edge Functions (Supabase)
| Función | Qué hace | Estado |
|---|---|---|
| `wa-agente` | Webhook de Zernio → agente con Claude **Sonnet 5.5** (effort low; se probó Haiku 5.5 y se regresó a Sonnet por seguir mejor las instrucciones; historial solo se agrega, el contexto entra como mensaje de sistema por turno) → registra y responde por WhatsApp. Agrupa mensajes seguidos (7 s). Pasa a persona (pausa el chat) si lo piden o para bajas | **Funcionando** (probado 8 oct con WhatsApp real) |
| `id-envios` | pg_cron cada minuto → manda la cola de `comunidad.mensajes`. Hoy: correo de confirmación por Resend (con .ics) | **Funcionando** (probado) |
| `id-panel` | API del panel: código por correo, resumen, registros, Meet, invitación, chats, facturas, crear salas, asistencia (importar, ver, vincular a mano) | **Funcionando** |
| `id-asistencia` | Después de cada clase lee de la API de Meet quién entró y cuántos minutos estuvo, lo empareja por nombre con los registrados (desempata con el clic al enlace personal) y llena `asistencias` + evento `asistencia`. Cron viernes 9 pm, 11 pm y 9 am CDMX + botón "Actualizar desde Meet" en el panel. El anfitrión (ajuste `anfitrion_nombres`) no cuenta | **Publicada**; probada contra Google (aún no hay clases con datos) |
| `id-salas` | Crea la sala de Meet de las 2 próximas clases (acceso abierto, controles del anfitrión, solo el anfitrión presenta, grabación automática, reporte de asistencia si el plan lo permite) y el evento en el Calendar de rodrigo@canseco.mx. Cron diario 9 am CDMX + botón en el panel. Con `{"reconfigurar":true}` aplica la configuración a salas existentes sin cambiar el enlace | **Funcionando**: 15 oct `meet.google.com/acf-xiop-iif`, 22 oct `meet.google.com/mxo-youe-jnz` |

Secretos (Supabase → Edge Functions → Secrets): `RESEND_API_KEY`, `GOOGLE_SA_KEY`, `ZERNIO_API_KEY`, `ZERNIO_ACCOUNT_ID`, `ZERNIO_WEBHOOK_SECRET`, `ANTHROPIC_API_KEY` ✅. Por venir: `STRIPE_SECRET_KEY` (clave restringida), `META_CAPI_TOKEN`. El secreto del cron (`id_cron`) vive en el Vault.

## Anuncios y atribución
- WhatsApp: número +52 55 9448 6140 en la cuenta de WhatsApp Business **"Inmobiliarios Digitales" (ID 2124904718126126)**, portafolio Canseco, calidad Alta. Nombre visible aún "Coparmex Hidalgo" (cambio en revisión al 9 oct). Mientras siga en revisión, Meta no deja elegir el número en anuncios de clic a WhatsApp. El número sí se puede elegir en anuncios desde la cuenta **CTA: Inmobiliarios Digitales** (la personal no). Zernio provisionó el conjunto de datos de WhatsApp **"Inmobiliarios Digitales Event Data" (1072733798916261)**, separado del pixel de la landing (Meta no los fusiona). **Activo (9 oct):** al registrarse **calificado** alguien que llegó de un anuncio de clic a WhatsApp, `wa-agente` manda `LeadSubmitted` por Zernio (`POST /v1/whatsapp/conversions`, con ctwa_clid + correo + ID de contacto con hash, eventId `wa-lead-<contacto>-<fecha>`); queda el evento `meta_lead_whatsapp` con la respuesta.
- Cada registro guarda sus UTM (`registros.utm`): de la URL o, si navegó antes, los guardados al llegar (30 días). Por WhatsApp, el anuncio de clic a WhatsApp (`referral.source_id` → `ad_id`).
- Parámetros de URL en Meta: `utm_source=meta&utm_medium=paid&utm_campaign={{campaign.name}}&utm_term={{adset.name}}&utm_content={{ad.name}}&campaign_id={{campaign.id}}&adset_id={{adset.id}}&ad_id={{ad.id}}`.
- `id-meta` (cron cada 2 h + botón) trae gasto/impresiones/clics por anuncio de la cuenta **`act_1670387349646048` "CTA: Inmobiliarios Digitales"** (ajuste `meta_cuenta`; secreto `META_ADS_TOKEN`, usuario del sistema n8n-reporting) **solo de campañas cuyo nombre contenga "Inmobiliarios Digitales" y anuncios creados desde el 9 oct 2026** (ajustes `meta_filtro_campana`, `meta_desde`). Esa cuenta es la que permite elegir el WhatsApp de API (la personal 186230979 no). Panel → Anuncios: gasto, CTR, registros, $/registro, calificados, $/calificado y ganador.

## Proveedores y costos
- **WhatsApp: Zernio** (mismo número de la Expo, +52 55 9448 6140). México: marketing US$0.0397, utilidad/servicio US$0.0085. Desde 1-oct-2026 se cobran respuestas de servicio después de 1,000/mes por número y la utilidad dentro de la ventana. Ventana gratuita desde anuncio de clic a WhatsApp: Zernio dice "hasta 7 días", YCloud/Meta dicen 72 h → verificar con el campo de precio de cada mensaje.
- **Correo: Resend** plan gratis (3 dominios, 3,000/mes, 100/día).
- **Transmisión: Google Meet** (Workspace **Business Plus**: reporte de asistencia con minutos, grabación, hasta 500 personas).
- **Agente:** Claude Sonnet 5.5 (≈ US$0.05 por persona registrada; Haiku 5.5 es más barato y se puede reevaluar en la pestaña Agente). Mantener saldo y recarga automática en console.anthropic.com.

## Pendientes (en orden)
1. **Zernio: conectado (8 oct).** Webhook → `wa-agente` con secreto propio; nombre visible "Inmobiliarios Digitales" en revisión de Meta. Correo del perfil: clases@ (no recibe; cambiar a contacto@canseco.mx o crear buzón).
2. **Meet automático: funcionando.** Cuenta de servicio `salas-meet@inmobiliarios-digitales.iam.gserviceaccount.com` (proyecto Google Cloud "Inmobiliarios Digitales", ID de cliente 110495563762681968880). Los asistentes entran como participantes (se ven). **Micrófonos:** la API no tiene ese ajuste; en cada clase, antes de que entre la gente: Controles del anfitrión → desactivar "Activar su micrófono"; para dar la palabra se vuelve a activar o se pide levantar la mano. Workspace en **Business Plus** (desde 8 oct): las dos salas ya tienen reporte de asistencia y grabación automática.
3. **Plantilla `id_confirmacion` (aprobada como utilidad y ACTIVA desde 9 oct):** a los 3 min de registrarse en la landing, si no nos escribió, se le manda; el botón "Confirmar mi lugar" lo contesta el sistema con mensaje fijo (enlace + calendario) y luego la pregunta del reto. Apagar: dejar vacío `plantilla_confirmacion` en `comunidad.ajustes`. `id-envios` revisa en Zernio la entrega real de cada plantilla (2 h) y la marca entregada, leída o fallida con el código de Meta. **9 oct: Meta rechaza los envíos con 131042 (pago pendiente en la cuenta de WhatsApp Business): Rodrigo debe liquidar en Meta Business → Facturación.**
4. **Resto de plantillas de WhatsApp** (`docs/plantillas-whatsapp.md`): alta en Zernio y aprobación de Meta. Luego: confirmación, calentamiento diario, recordatorios, enlace 6:50 pm, invitación, gracias / te la perdiste.
5. **Botón "Activar invitación"** → mandar la invitación por WhatsApp a quienes entraron (ya guarda la hora).
6. **Oferta al final de la clase: `/implementacion`** (oculta, noindex, sin enlaces desde el sitio; solo llega quien recibe la invitación). Implementación de GogoBot = le hacemos su agente; **US$497 → US$297** pago único (el descuento es el bono de acción rápida, válido 24 h); ellos pagan sus suscripciones mensuales; **5 plazas** por clase para garantizar el servicio. Cobro con **Stripe Checkout** creado del lado del servidor → evento `Purchase` a Meta y el comprador al pipeline de GHL. Faltan de Rodrigo: confirmar qué incluye (¿CRM?, ¿cuánto acompañamiento?) y qué suscripciones paga el cliente, país de la cuenta de Stripe (México → MSI), `STRIPE_SECRET_KEY` restringida en Secrets y si el comprador va a GHL.
7. **Medición (meta: calidad de eventos ≥ 9.3):** **GTM `GTM-MV6HBD9` instalado (9 oct) con Custom Loader de Stape (carga desde `load.srv.inmobiliariosdigitales.com`); servidor `GTM-NSD4ST7H` en `srv.inmobiliariosdigitales.com`** en todas las páginas públicas (no en /panel). Contenedores de Stape adaptados en `docs/gtm/` (web y servidor): se agregó el activador `sign_up` y se pausó el listener de GoHighLevel. Eventos tras un registro nuevo: `sign_up` (todos → CompleteRegistration) y `generate_lead` (solo calificados → Lead), con datos en `inputs` y `user_data`; el contenedor genera el ID de evento para deduplicar píxel y servidor. Un registro repetido no manda nada. **Probado 9 oct:** PageView, CompleteRegistration y Lead llegan por navegador y servidor y Meta los marca deduplicados (píxel 1464812329014207). Power-ups de Stape activos (User ID, Geo Headers, User Agent, Custom Loader, Cookie Keeper). TikTok y Google Ads en pausa: G Ads - Lead traía la etiqueta de conversión de la plantilla; poner las propias antes de activarlas. Falta: quitar el código de prueba y publicar ambos contenedores. landing con GTM web + Stape (servidor) → Pixel + API de conversiones con el mismo event_id; WhatsApp por API de conversiones para mensajería (ctwa_clid) desde Supabase. Eventos (sin duplicar: un registro repetido no manda otra conversión): `CompleteRegistration` para todos los registros y `Lead` solo para calificados; después personalizados `Asistio`, `Aplico`, `Pago` para audiencias y optimización. Instalar al menos el píxel básico antes de lanzar campañas. Faltan de Rodrigo: ID de GTM, contenedor/dominio de Stape, ID del conjunto de datos y token (en Stape y en Supabase Secrets como META_CAPI_TOKEN), y WABA conectada al conjunto de datos.
8. **Primera campaña (plan):** $7,000 MXN ($1,000/día) optimizando a `CompleteRegistration`, luego a `Lead`. Recomendado México + LATAM (sin España). Las plantillas de recordatorio por WhatsApp pesan mucho en la asistencia.
9. **"Mi cuenta"** sin contraseña (después, en proyecto Supabase propio).

## Notas
- **SEO/AEO (9 oct):** datos estructurados por página (Organización educativa + Persona del ponente; en el inicio el evento de la próxima clase y FAQ; en cada clase Event + LearningResource + migas; en /clases ItemList), `/llms.txt` generado desde los datos, `robots.txt` con las mismas reglas para buscadores y bots de IA. Móvil: menú, carruseles deslizables, fotos que no bloquean el scroll y botón fijo "Reservar mi lugar" en cada clase.
- **Límites del agente:** solo habla de la comunidad y sus clases. Si preguntan otra cosa (herramientas, consejos, temas de la clase) no lo contesta: dice que es justo el tipo de pregunta para la sesión de preguntas en vivo. Confirma registros él mismo (nunca pasa a persona para eso); pasa a persona solo si lo piden, hay queja o no puede resolver.
- **Candado del agente (número compartido con la Expo):** no contesta solo a contactos de la Expo (en `public.registros` o `public.guia_leads`) que no están en la comunidad, no llegaron de anuncio y no hablan de clases; tampoco a imágenes/audios sueltos fuera de una plática activa (24 h); y a saludos, felicitaciones o cadenas de alguien ya registrado responde `[SIN_RESPUESTA]` (no se envía). Queda evento `silencio_agente` y el chat visible en el panel.
- **Tope del agente:** máximo `agente_max_respuestas_24h` (ajustes, hoy 10) respuestas por persona en 24 h; al llegar se despide, se pausa (evento `limite_agente`) y el chat queda en "Necesita persona".
- **Problema de prospección:** tras confirmar un registro (con enlace personal y enlace `/agendar` para Google/Apple/Outlook), el sistema manda aparte una pregunta fija (`PREGUNTA_RETO`) sobre su reto actual. Cuando contesta, el agente lo guarda con `anotar_problema` en `contactos.problema` (columna "Problema que contó" en Registros, CSV y chat), agradece, dice que lo tomamos en cuenta y cierra sin más preguntas.
- **Mejora del agente:** los comentarios (botón "Comentar" en pruebas y chats, o "Indicaciones del equipo") quedan en `comunidad.agente_notas`; los activos se agregan al contexto de cada turno. Revisarlos periódicamente: consolidar en `INSTRUCCIONES` de `wa-agente` y desactivarlos.
- **Saldo de Anthropic:** si la API de Claude se queda sin saldo, el agente no contesta; el mensaje queda pendiente ("nuevo" en Chats), se guarda el evento `error_agente` y el cron `wa-reintento` (cada 5 min) lo reintenta. Conviene tener recarga automática en console.anthropic.com.
- **Correo de confirmación:** es solo la confirmación del registro completo: enlace personal (botón "Entrar a la clase") + calendario (Google y .ics). Sin botón de WhatsApp: a WhatsApp los llevan la página de gracias y la plantilla a los 3 min; los recordatorios van por WhatsApp.
- **Confirmación por WhatsApp:** después del registro (landing y duplicado) el botón principal es "Confirmar mi registro por WhatsApp" (wa.me/525594486140 con mensaje prellenado). Así la persona abre la ventana de 24 h; el agente la reconoce por su número, le entrega su enlace y le hace una pregunta para mantener la conversación. Queda el evento `confirmo_whatsapp` (columna "Confirmaron por WhatsApp" en el panel). El enlace ya no se muestra en /gracias; va en el correo de confirmación.
- Registro duplicado (mismo WhatsApp y misma clase): no cambia datos, no duplica eventos ni muestra el enlace; ofrece "Reenviarme mi acceso" al correo ya registrado (`id_reenviar_acceso`, máx. 1 cada 10 min). Por WhatsApp el agente sí reenvía el enlace (el número ya está verificado).
- Embudo del panel: Registros (landing / WhatsApp) → Calificados → Abrieron su enlace (clic en /clase?t=) → Asistieron (Meet) → En la invitación → Clic en aplicar → Solicitudes (estos dos dependen de `/aplicar`).
- Asistencia: el registro pide "Nombre y apellido" para poder emparejar con el nombre que aparece en Meet. Quien no se identifique solo se vincula en el panel → Clases → Asistencia.
- El registro de Rodrigo (+52 771 117 5923, roocanseco@gmail.com) se queda a propósito: recibe todo lo que se manda a los registrados.
- Admin del panel: `rodrigo@canseco.mx` (tabla `comunidad.admins`).
- **Pendientes menores:** correo del perfil de WhatsApp (clases@ no recibe); agregar redes sociales al schema cuando la comunidad tenga las suyas; consolidar `agente_notas` en las INSTRUCCIONES de `wa-agente` de vez en cuando.
