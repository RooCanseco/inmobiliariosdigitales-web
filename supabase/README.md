# Base de datos de la comunidad

Vive en el proyecto de Supabase **expo-bienes-raices** (`rkuveeimojmhdkajzpca`), en el esquema **`comunidad`**,
separado de las tablas de la Expo (`public`). El plan gratuito solo permite 2 proyectos activos.

## Tablas (`comunidad.*`)
- `contactos`: una fila por persona (WhatsApp único, token del enlace personal, calificado, UTM, ctwa_clid).
- `sesiones`: un jueves = una sesión (enlace de Meet, hora en que se activó la invitación).
- `registros`: contacto × sesión.
- `asistencias`: clic en el enlace personal + datos de Meet (entrada, salida, minutos, presente al activar la invitación). Una fila por contacto y clase.
- `meet_participantes`: cada persona que entró a la sala según la API de Meet, con su emparejamiento (`exacta`, `parcial`, `manual`, `anfitrion` o vacío = sin identificar). Lo llena `id-asistencia`.
- `eventos`: embudo y eventos para Meta (registro, registro_calificado, clic_clase, clic_aplicar, aplicacion).
- `mensajes`: control de gasto por mensaje (supuesto vs. reportado por Meta).
- `tarifas`: tarifas por categoría y país (MX, oct 2026).
- `facturas`: lo facturado por Meta, Zernio y Resend, para conciliar.

## Funciones públicas (única puerta desde el navegador, clave publicable)
- `public.id_registrar(p jsonb)`: registro desde la landing. Devuelve `{ ok, token, calificado }`.
- `public.id_entrar(p_token text)`: enlace personal `/clase?t=`. Registra el clic y devuelve el enlace de Meet.

Regla de calificado: perfil "Broker o dueño de inmobiliaria" o "Desarrollador", o equipo de 2 o más asesores.

## Secretos (Supabase → Edge Functions → Secrets)
`ZERNIO_API_KEY`, `ZERNIO_PHONE_ID`, `RESEND_API_KEY`. Nunca en el código ni en el VPS.
