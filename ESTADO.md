# inmobiliariosdigitales.com: estado del proyecto

**Última actualización:** 8 de octubre de 2026
**En línea:** https://inmobiliariosdigitales.com (HTTPS Let's Encrypt)
**Código:** este repositorio → GitHub privado `RooCanseco/inmobiliariosdigitales-web`
**Deploy:** Easypanel `vps_canseco` → app `inmobiliariosdigitales-web` (Dockerfile, puerto 80). El Auto Deploy no es confiable: **después de cada push hay que dar Deploy**.
**DNS (Hostinger):** `A @` y `A www` → `76.13.224.116`; registros de Resend (DKIM `resend._domainkey`, SPF/MX en `send.`, DMARC). No tocar.

## Qué es
Comunidad **educativa** del sector inmobiliario (México y LATAM). Clase en vivo y gratuita **cada martes 7:00 pm CDMX** (desde el 15 de dic; hasta noviembre fue en jueves) por Google Meet. Rodrigo Canseco aparece como **ponente** (tono institucional). **Nunca vender GogoBot en el sitio**: la oferta va al final de la clase (invitación a `/aplicar`).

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
Fecha de inicio y martes sin clase: `src/data/site.ts` → `CLASE.inicio`, `CLASE.sinClase`.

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
- WhatsApp: número +52 55 9448 6140 en la cuenta de WhatsApp Business **"Inmobiliarios Digitales" (ID 2124904718126126)**, portafolio Canseco, calidad Alta. Nombre visible aún "Coparmex Hidalgo" (cambio en revisión al 9 oct). Mientras siga en revisión, Meta no deja elegir el número en anuncios de clic a WhatsApp. El número sí se puede elegir en anuncios desde la cuenta **CTA: Inmobiliarios Digitales** (la personal no). Zernio provisionó el conjunto de datos de WhatsApp **"Inmobiliarios Digitales Event Data" (1072733798916261)**, y desde el 9 oct la landing (GTM web y servidor) también manda ahí: **un solo conjunto de datos para landing y WhatsApp**; el pixel viejo 1464812329014207 ya no se usa. **Activo (9 oct):** al registrarse **calificado** alguien que llegó de un anuncio de clic a WhatsApp, `wa-agente` manda `LeadSubmitted` por Zernio (`POST /v1/whatsapp/conversions`, con ctwa_clid + correo + ID de contacto con hash, eventId `wa-lead-<contacto>-<fecha>`); queda el evento `meta_lead_whatsapp` con la respuesta.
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
3. **Plantilla `id_confirmacion` (aprobada como utilidad y ACTIVA desde 9 oct):** a los 3 min de registrarse en la landing, si no nos escribió, se le manda; el botón "Confirmar mi lugar" lo contesta el sistema con mensaje fijo (enlace + calendario) y luego la pregunta del reto. Apagar: dejar vacío `plantilla_confirmacion` en `comunidad.ajustes`. `id-envios` revisa en Zernio la entrega real de cada plantilla (2 h) y la marca entregada, leída o fallida con el código de Meta. (El error 131042 de pago pendiente del 9 oct ya se resolvió.)
4. **Secuencia de la semana por WhatsApp: ACTIVA desde el 10 oct** (12 plantillas aprobadas; Meta dejó como marketing martes, miércoles y las tres de las 7 pm; utilidad: jueves 10 am y 6 pm):
   - Martes 10 am "estamos preparando la clase" + adelanto (foto/video) · miércoles 8 pm "ultimando detalles" + "En la clase voy a compartir {material}. ¿Quieres que te lo aparte?" (botón "Sí, lo quiero"; sin material, "¿Te aviso cuando estemos por empezar?" / "Sí, avísame") (foto/video) · jueves 10 am "Hoy es la clase" (botón "Ahí estaré") · 6 pm "falta una hora" (foto/video) · 7:00, 7:10 y 7:25 pm solo a quien no ha abierto su enlace (botón "Entrar a la clase").
   - El miércoles es a las 8 pm a propósito: quien contesta tiene la ventana de 24 h abierta durante toda la clase y lo del jueves le llega como mensaje normal (sin plantilla). Botones → respuesta fija de `wa-agente` + eventos `aparto_material`, `pidio_aviso`, `confirmo_asistencia`.
   - Textos en `docs/plantillas-whatsapp.md`; código en `id-envios` (`SECUENCIA`), cron cada 5 min. Estado de las plantillas: `id-envios {secuencia:'estado'}`.
   - Panel → pestaña **"Mensajes de la semana"**: por clase, adelanto y material (se guardan solos), foto/video de martes, miércoles y jueves (bucket público `id-media`; foto ≤5 MB, MP4 ≤16 MB; sin archivo va `/whatsapp/rodrigo.jpg`), vista previa de cada mensaje y enviados/entregados/leídos/botones.
   - Apagar: `secuencia_activa` vacío. El agente ya puede decir que llegan recordatorios.
   - Después: invitación, gracias / te la perdiste.
5. **Botón "Activar invitación"** → mandar la invitación por WhatsApp a quienes entraron (ya guarda la hora).
6. **Oferta al final de la clase: `/implementacion`** (oculta, noindex, sin enlaces desde el sitio; solo llega quien recibe la invitación). Implementación de GogoBot = le hacemos su agente; **US$497 → US$297** pago único (el descuento es el bono de acción rápida, válido 24 h); ellos pagan sus suscripciones mensuales; **5 plazas** por clase para garantizar el servicio. Cobro con **Stripe Checkout** creado del lado del servidor → evento `Purchase` a Meta y el comprador al pipeline de GHL. Faltan de Rodrigo: confirmar qué incluye (¿CRM?, ¿cuánto acompañamiento?) y qué suscripciones paga el cliente, país de la cuenta de Stripe (México → MSI), `STRIPE_SECRET_KEY` restringida en Secrets y si el comprador va a GHL.
7. **Medición (meta: calidad de eventos ≥ 9.3):** **GTM `GTM-MV6HBD9` instalado (9 oct) con Custom Loader de Stape (carga desde `load.srv.inmobiliariosdigitales.com`); servidor `GTM-NSD4ST7H` en `srv.inmobiliariosdigitales.com`** en todas las páginas públicas (no en /panel). Contenedores de Stape adaptados en `docs/gtm/` (web y servidor): se agregó el activador `sign_up` y se pausó el listener de GoHighLevel. Eventos tras un registro nuevo: `sign_up` (todos → CompleteRegistration) y `generate_lead` (solo calificados → Lead), con datos en `inputs` y `user_data`; el contenedor genera el ID de evento para deduplicar píxel y servidor. Un registro repetido no manda nada. **Probado 9 oct:** PageView, CompleteRegistration y Lead llegan por navegador y servidor y Meta los marca deduplicados; re-probado el 9 oct en el conjunto unificado 1072733798916261, también deduplicado. Power-ups de Stape activos (User ID, Geo Headers, User Agent, Custom Loader, Cookie Keeper). TikTok y Google Ads en pausa: G Ads - Lead traía la etiqueta de conversión de la plantilla; poner las propias antes de activarlas. Contenedores publicados por Rodrigo (9 oct). landing con GTM web + Stape (servidor) → Pixel + API de conversiones con el mismo event_id; WhatsApp por API de conversiones para mensajería (ctwa_clid) desde Supabase. Eventos (sin duplicar: un registro repetido no manda otra conversión): `CompleteRegistration` para todos los registros y `Lead` solo para calificados; después personalizados `Asistio`, `Aplico`, `Pago` para audiencias y optimización. Instalar al menos el píxel básico antes de lanzar campañas. Faltan de Rodrigo: ID de GTM, contenedor/dominio de Stape, ID del conjunto de datos y token (en Stape y en Supabase Secrets como META_CAPI_TOKEN), y WABA conectada al conjunto de datos.
8. **Primera campaña (plan):** $7,000 MXN ($1,000/día) optimizando a `CompleteRegistration`, luego a `Lead`. Recomendado México + LATAM (sin España). Las plantillas de recordatorio por WhatsApp pesan mucho en la asistencia.
9. **"Mi cuenta"** sin contraseña (después, en proyecto Supabase propio).

## Imágenes con la persona de Rodrigo (10 oct)
- Panel → pestaña **Imágenes** (función `id-imagenes`, secreto `KIE_API_KEY`): Rodrigo sube de 4 a 8 fotos de referencia (bucket privado `id-persona`), describe la escena en español (o elige una guardada en `comunidad.escenas`) y elige formato (4:5, 9:16, 1:1). KIE (Nano Banana Pro, 2K) genera; el panel revisa cada 6 s y la imagen queda en `id-media/generadas/` y en `comunidad.imagenes`.
- Desde la galería: **Descargar**, **Usar en mensaje** (martes, miércoles o jueves 6 pm de la próxima clase → `sesiones.media`) y **Usar en anuncio** (los 4 ángulos con textos editables; exporta PNG 1080 × 1350 y 1080 × 1920 en el navegador con html-to-image; versión landing "Regístrate" o WhatsApp "Escríbenos").
- La IA escribe mal el texto de las pantallas: las escenas piden la pantalla de espaldas; el chat va en el diseño.
- `tools/imagenes/` (en la computadora) queda para armar la página de revisión de anuncios y sus PNG desde `docs/anuncios/*.tpl.html` (`componer.mjs`).

## Campaña de la clase del 15 oct (publicada el 10 oct)
- Cuenta CTA act_1670387349646048 · campaña **"Inmobiliarios Digitales · Clase 15 oct"** (120249816737960498), objetivo Clientes potenciales, hasta jue 15 a las 6 pm CDMX.
- Dos conjuntos con presupuesto propio (ABO), para comparar canales sin que Meta mueva el dinero:
  - **Landing · LATAM + USA · 30-60 · Registro** (120249816738740498): $500 MXN/día, optimiza a CompleteRegistration. Anuncios `rapidez-v2`, `que-contesta-v2`, `caso-carrasco-v2`, `informativo-v2`.
  - **WhatsApp · LATAM + USA · 30-60 · Conversaciones** (120249816738820498): $500 MXN/día, optimiza a conversaciones. Anuncios `rapidez-wa`, `que-contesta-wa`, `caso-carrasco-wa`, `informativo-wa`. Bienvenida sin formulario de Meta; mensaje predefinido "Hola, quiero mi lugar en la clase del jueves".
- Público: MX, CL, PA, CR, UY, DO, CO, PE (sin AR, EC, GT, VE, BO, NI, HN, SV). **EE. UU. y Puerto Rico se quitaron el 11 oct:** los 8 anuncios cayeron en revisión extendida (5-7 días), muy probablemente porque en EE. UU. los anuncios de bienes raíces/crédito son categoría especial de vivienda (no permite limitar edad). USA va después en campaña propia declarada como vivienda; edad fija 30-60 (sin Advantage+), español; ubicación solo por país (Rodrigo no quiere "vive aquí / estuvo recientemente").
- Seguimiento en los 8: eventos web + offline del conjunto 1072733798916261; parámetros UTM dentro del enlace de la landing.
- Creativos: `docs/anuncios/anuncios-clase-15.tpl.html` → `node tools/imagenes/componer.mjs` → PNG 1:1 y 9:16 en `docs/anuncios/png` y `public/anuncios/v2/` (Meta las sube por URL; requiere Deploy). Pie de imagen en una línea "Clase gratis en vivo · Jueves 15 oct · 7 pm 🇲🇽"; horarios por país solo en el copy ("🇺🇸 De 6:00 a 9:00 pm, según tu zona").
- Lecciones con la API de Meta: el MCP no permite un anuncio con dos formatos (1:1 + 9:16) → las 9:16 van en la biblioteca y se asignan en "Personalizar por ubicación". El token no tiene acceso al número de WhatsApp (#4017029): los anuncios de WhatsApp se crean con `wamo_whatsapp_identity_spec` 1289473294251099 y Rodrigo elige Instagram en el Administrador; si se cambia el número en el conjunto, Meta vacía los anuncios. No reemplazar anuncios dentro de un borrador (los marcados como eliminados no se pueden descartar): mejor descartar todo y recrear.
- EE. UU.: lada +1 en el registro (se preselecciona por zona horaria, por país porque Rep. Dominicana comparte +1), banderas en el portal y horario en el agente.

## Estado al 12 oct
- **Campaña:** los 8 anuncios siguen en revisión extendida de Meta (5-7 días hábiles). Ya sin EE. UU. ni Puerto Rico; la causa probable es de cuenta (se quitó una tarjeta el 10-oct antes de lanzar). Rodrigo validó pago y calidad y decidió esperar. No editar la campaña mientras está en revisión. Plan B: duplicar el conjunto de landing en otra cuenta sana.
- **Landing clase 15:** problema → oportunidad → resultado; sin mencionar que es la "primera" clase. Horarios por país ordenados por hora.
- **Panel:** pestañas Próxima clase → Anuncios → Chats → Mensajes de la semana → Herramientas IA (Imágenes + Agente) → Todas las clases → Control operativo (envíos, gasto, facturas, Meet). La confirmación de 3 min aparece como primer paso en Mensajes de la semana.
- **Redes FB/IG:** Rodrigo borra las publicaciones viejas (2022). El contenido nuevo se programará con Zernio (`POST /v1/posts`): página de Facebook conectada; falta conectar Instagram aparte (Facebook Login). Costo: 2 cuentas sociales gratis, después US$6/mes c/u.

## Calendario de clases (14 oct)
- "Un agente de IA en tu WhatsApp" se repite cada jueves de octubre: 15, 22 y 29 (archivos `2026-10-22-agente-de-ia-en-tu-whatsapp-22-oct.md`, etc.; la fecha va en el slug para no repetir direcciones).
- "Más leads no es más ventas" cada jueves de noviembre: 5, 12, 19 y 26 (`…-5-nov.md`, etc.). Se quitó el texto de "segunda clase de la serie".
- Anuncios evergreen: sin fecha, solo "Clase gratis en vivo · Jueves · 7 pm 🇲🇽" (imágenes en `public/anuncios/v3/`). El panel también pone ese pie por defecto.
- La sesión del 22 en la base ya tiene el tema nuevo; su evento de Google Calendar conserva el título viejo ("Más leads…"): cambiarlo a mano. El adelanto del 22 se vació (era del otro tema).

## Pendientes inmediatos
- [ ] Adelanto de la clase del 15 y foto del martes (Rodrigo, panel → Mensajes de la semana); material antes del miércoles 8 pm.
- [ ] Esperar aprobación de Meta; luego revisar datos a las 48 h (costo por registro y por calificado por canal y por anuncio; desglose por país).
- [ ] Videos de Rodrigo: se agregan como anuncios nuevos en los mismos conjuntos.
- [ ] Clase del 29 oct en `src/content/clases/` (regla: siempre 2 futuras).
- [ ] Nombre visible del WhatsApp: sigue "Coparmex Hidalgo" (en revisión).
- [ ] Oferta del final de la clase (invitación + `/implementacion`): más adelante.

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

- [ ] Conectar Instagram en Zernio y armar calendario de posts (6-9 fundacionales + 3-4 por semana).

## Campaña evergreen "Clase jueves" (14 oct)
- PUBLICADA por Rodrigo el 14 oct (8 anuncios en revisión): campaña `Inmobiliarios Digitales · Clase jueves` (120249912755840498), sin fecha de fin, ABO $500/día por conjunto.
  - Landing · LATAM + USA (120249912756800498): registro en la página (píxel 1072733798916261, COMPLETE_REGISTRATION).
  - WhatsApp · LATAM + USA (120249912757050498): conversaciones. Aviso 4017029 (sin acceso al número por API): se quita eligiendo Instagram en Ads Manager.
  - 8 países + US, 30–60, español. anuncios landing `*-v4` y WhatsApp `OK · <ángulo> · WhatsApp` (los WA se rehicieron porque al actualizar el número Meta los vació) con imágenes 1:1 de `/anuncios/v4/`; las 9:16 están en la biblioteca ("v4 …-9x16").
- Anuncios v4, optimizados para EE. UU. (evitar que Meta los lea como vivienda/crédito): chat sin "crédito hipotecario" (precio de 3 recámaras / "si me alcanza"), Carrasco 9 sin precios ni "casas" (81 prospectos · 9 citas · 2 cierres), y "para desarrolladores, inmobiliarias y asesores" en todos los textos.
- La campaña "Clase 15 oct" (120249816737960498) sigue en revisión sin gasto; apagarla al publicar la nueva (termina sola el 15 oct 6 pm).
- `id-salas` ahora sincroniza título y descripción del evento de Calendar con el tema del sitio (evento del 22 ya renombrado).
