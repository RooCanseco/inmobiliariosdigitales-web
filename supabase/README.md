# Base de datos de la comunidad

Vive en el proyecto de Supabase **expo-bienes-raices** (`rkuveeimojmhdkajzpca`), en el esquema **`comunidad`**,
separado de las tablas de la Expo (`public`). El plan gratuito solo permite 2 proyectos activos.

## Tablas (`comunidad.*`)
- `contactos`: una fila por persona (WhatsApp único, token del enlace personal, calificado, UTM, ctwa_clid, `problema` / `problema_en` = su reto de prospección).
- `sesiones`: una clase = una sesión (enlace y espacio de Meet, evento de Calendar, hora en que se activó la invitación, `asistencia_importada_en` / `asistencia_error`).
- `registros`: contacto × sesión.
- `asistencias`: clic en el enlace personal + datos de Meet (entrada, salida, minutos, presente al activar la invitación). Una fila por contacto y clase.
- `meet_participantes`: cada persona que entró a la sala según la API de Meet, con su emparejamiento (`exacta`, `parcial`, `manual`, `anfitrion` o vacío = sin identificar). Lo llena `id-asistencia`.
- `eventos`: embudo y eventos para Meta (registro, registro_calificado, confirmo_whatsapp, clic_clase, asistencia, clic_aplicar, aplicacion) y operación (limite_agente, error_agente).
- `mensajes`: cola de envíos y control de gasto por mensaje (supuesto vs. reportado por Meta); guarda `texto`, `autor` (agente / persona / sistema) y `whatsapp` para el seguimiento del panel.
- `conversaciones` / `entrantes`: chats de WhatsApp (pausa del agente, `agente_visto_en`, `problema` contado antes de registrarse, `nota_pendiente` = pregunta fija que se antepone al siguiente turno) y mensajes recibidos (`procesado`).
- `agente_pruebas`: conversaciones del sandbox del panel (no gastan WhatsApp).
- `agente_notas`: comentarios de Rodrigo al agente; las activas entran al contexto de cada turno.
- `miembros`: comunidad privada (plan, precio, bonos, clase de la que vino, activo o baja). Se llena desde el panel (`marcar_compra`). SQL: `sql/2026-12-23-comunidad-privada.sql`.
- `ajustes`: clave/valor (`organizador_meet`, `anfitrion_nombres`, `agente_max_respuestas_24h` = 10, …).
- `tarifas`: tarifas por categoría y país (MX, oct 2026).
- `facturas`: lo facturado por Meta, Zernio y Resend, para conciliar.

## Funciones públicas (única puerta desde el navegador, clave publicable)
- `public.id_registrar(p jsonb)`: registro desde la landing. Devuelve `{ ok, token, calificado }`; si ya estaba registrado en esa clase, `{ ok, ya_registrado, correo }` (correo enmascarado con `comunidad.oculta_correo`) sin cambiar datos ni crear eventos.
- `public.id_reenviar_acceso(...)`: reenvía el correo con el acceso a un registrado duplicado (máx. 1 cada 10 min).
- `public.id_entrar(p_token text)`: enlace personal `/clase?t=`. Registra el clic y devuelve el enlace de Meet.

- `public.id_oferta(p_token, p_plan)`: registra que alguien abrió /oferta (`abrio_oferta`) o tocó un botón de pago (`clic_pago`).

Regla de calificado: perfil "Broker o dueño de inmobiliaria" o "Desarrollador", o equipo de 2 o más asesores.

Internas: `id_wa_registrar` (agente; en duplicado devuelve el token), `comunidad.asegura_sesion`, `comunidad.encolar_confirmacion`.

## pg_cron
`id-envios` (cada minuto), `id-salas` (diario 15:00 UTC), `id-asistencia` (`0 3,5,15 * * 3` = martes 9 y 11 pm, miércoles 9 am CDMX), `wa-reintento` (cada 5 min, solo si hay entrantes pendientes). Autenticación interna: header `x-cron-secret` = Vault `id_cron`.

## Secretos (Supabase → Edge Functions → Secrets)
`RESEND_API_KEY`, `GOOGLE_SA_KEY`, `ZERNIO_API_KEY`, `ZERNIO_ACCOUNT_ID`, `ZERNIO_WEBHOOK_SECRET`, `ANTHROPIC_API_KEY`. Por venir: `STRIPE_SECRET_KEY`, `META_CAPI_TOKEN`. Nunca en el código ni en el VPS.
