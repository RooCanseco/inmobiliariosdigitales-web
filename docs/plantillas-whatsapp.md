# Plantillas de WhatsApp: Inmobiliarios Digitales

La clase es el **martes 7:00 pm (CDMX)**. Los textos vigentes están en `supabase/functions/id-envios/index.ts`; este documento los explica.

Para dar de alta en Zernio (WhatsApp Cloud API) con el número de la Expo. Idioma: **Español (MX) · es_MX**.

- **Utilidad:** avisos sobre algo que la persona ya pidió (su registro a la clase). Más baratas.
- **Marketing:** contenido, calentamiento e invitaciones. Meta decide la categoría final al aprobar; si reclasifica una de utilidad a marketing, se acepta y se ajusta la tarifa en el control de gasto.
- Las variables `{{1}}`, `{{2}}`… las llena el sistema. En los botones de URL, el `{{1}}` es una variable aparte del texto: es el token del enlace personal (o el slug de la clase) y va al final de la URL, como pide Meta.
- Dentro de la ventana gratuita (anuncio que abre WhatsApp) todas se envían sin costo.

---

## 1. `id_confirmacion` · Utilidad · 3 min después del registro en la landing, solo si no nos escribió

> Hola {{1}}, recibimos tu registro a la clase en vivo de Inmobiliarios Digitales:
>
> *{{2}}*
> 📅 {{3}}, 7:00 pm (CDMX) por Google Meet
>
> Toca el botón para confirmar tu lugar y aquí mismo te enviamos tu enlace de acceso.

- **Botón de respuesta rápida:** "Confirmar mi lugar" (texto exacto: el sistema lo reconoce así).
- Ejemplo de variables para Meta: {{1}} = Laura · {{2}} = Un agente de IA en tu WhatsApp · {{3}} = martes 15 de diciembre
- Sin enlace a propósito: para recibirlo tiene que contestar, y eso abre la ventana de 24 h. El enlace también va en el correo.
- Texto solo de confirmación (sin "aprende", "no te lo pierdas" ni promoción) para que Meta la deje en **utilidad**.
- **Qué pasa al tocar el botón** (`wa-agente`): mensaje fijo, sin IA: "¡Listo, {nombre}! Tu lugar está confirmado para *{clase}*, {día}, 7:00 pm (CDMX)" + enlace personal + enlace para el calendario; aparte, la pregunta del reto (si aún no la conocemos). Queda el evento `confirmo_whatsapp` y todo se guarda en la conversación, así que cuando conteste su reto el agente sigue con contexto. Si en vez del botón escribe otra cosa, contesta el agente sabiendo qué plantilla recibió.
- **Cómo se activa:** cuando Meta la apruebe, poner el nombre en `comunidad.ajustes` → `plantilla_confirmacion` = `id_confirmacion` (vacío = apagado). Espera en `plantilla_confirmacion_minutos` (3). Si alguien escribe antes, no se manda (queda "omitido" en Mensajes).

## Secuencia de la semana (7 mensajes, la manda `id-envios`)

**Dadas de alta en Meta el 10 oct 2026 (12 plantillas, en revisión).** Encendido: `comunidad.ajustes` → `secuencia_activa` = `si` (vacío = apagado). Todo lo que sale queda en Panel → Próxima clase → "Mensajes de la semana".
Si la persona nos escribió en las últimas 23 h, el mensaje va **normal** (sin plantilla, con la misma foto/video y el enlace en el texto); si no, va como **plantilla**.
`{{1}}` = nombre. El botón "Entrar a la clase" abre `https://inmobiliariosdigitales.com/clase?t={{1}}` (su enlace personal: así sabemos quién entró).
Los de foto/video tienen tres plantillas (`_foto`, `_video` y `_texto`) porque Meta fija el tipo de encabezado al aprobar; el archivo se cambia en cada envío (lo sube el equipo en el panel; si no sube nada va la versión `_texto`).

### 2. `id_adelanto_foto` / `_video` / `_texto` · Marketing · viernes 10:00 am · todos
> Hola {{1}}, estamos preparando la próxima clase 🙌
>
> Te adelanto lo que vamos a ver: {{2}}.
>
> Nos vemos el {{3}} a las 7:00 pm (CDMX).

- `{{2}}` = adelanto de la clase (`sesiones.adelanto`, se edita en el panel). Sin adelanto no se manda. `{{3}}` = día de la clase ("martes 15 de diciembre").

### 3. `id_manana_foto` / `_video` / `_texto` · Marketing · lunes 8:00 pm · todos
> Hola {{1}}, estoy ultimando detalles para la clase de mañana 💪
>
> *{{2}}*
> 🕖 {{3}}, 7:00 pm (CDMX)
>
> En la clase voy a compartir {{4}}. ¿Quieres que te lo aparte?

- Respuesta rápida **"Sí, lo quiero"** → `wa-agente` contesta fijo ("¡Apartado, …! Te lo comparto mañana en la clase…") y guarda `aparto_material`.
- `{{4}}` = material de la semana (`sesiones.material`; en el panel hay opciones de un toque o se escribe otro). Foto sugerida: una probadita del material.
- A las 8 pm a propósito: quien contesta después de las 7:25 pm del lunes tiene la ventana de 24 h abierta durante toda la clase.
- **Sin material** se manda `id_manana_aviso_foto` / `_video` / `_texto`: mismo texto, pero cierra con "¿Quieres que te avise por aquí cuando estemos por empezar?" y botón **"Sí, avísame"** (evento `pidio_aviso`).

### 4. `id_hoy` · Utilidad · martes 10:00 am · todos
> ¡Buen día, {{1}}! Hoy es la clase:
>
> *{{2}}*
> 🕖 7:00 pm (CDMX)
>
> Unos minutos antes te mando por aquí el enlace para entrar.

- Respuesta rápida "Ahí estaré": `wa-agente` contesta fijo ("¡Perfecto, …! Te espero hoy… Unos minutos antes te mando por aquí el enlace…") y guarda el evento `confirmo_asistencia`. Abre la ventana de 24 h: lo de la tarde le llega como mensaje normal.

### 5. `id_falta_hora_foto` / `id_falta_hora_video` · Utilidad · martes 6:00 pm · todos
> Hola {{1}}, falta una hora para la clase ⏰ Ya estoy preparando todo.
>
> Busca un lugar tranquilo y algo para anotar. Unos minutos antes de empezar te mando el enlace por aquí.

### 6. `id_empezamos` · Utilidad · martes 7:00 pm · solo quien no ha entrado
> 🔴 Ya empezamos, {{1}}. Te esperamos, entra con el botón de abajo:

### 7. `id_en_vivo` · Utilidad · martes 7:10 pm · solo quien no ha entrado
> Ya estamos en vivo, {{1}}, y hay varios conectados. Todavía estás a tiempo de entrar:

### 8. `id_lo_importante` · Utilidad · martes 7:25 pm · solo quien no ha entrado
> Hola {{1}}, en unos minutos viene la parte más importante de la clase. Si todavía no entras, es el momento:

- 6, 7 y 8 llevan el botón URL "Entrar a la clase". "Entró" = abrió su enlace personal (`asistencias.clic_en`).
- Quien se registra después de la hora de un mensaje no lo recibe (p. ej. registro el lunes en la noche: no le llega el de "mañana").

## 9. `id_invitacion` · Marketing · cuando actives la invitación en el panel

> {{1}}, como lo platicamos en la clase:
>
> Si quieres un agente de IA atendiendo el WhatsApp de tu inmobiliaria, con tu inventario y tus asesores, aquí puedes dejarnos tus datos y lo revisamos contigo.

- **Botón URL:** "Quiero mi agente" → `https://inmobiliariosdigitales.com/aplicar?t={{1}}`
- Solo a quienes entraron a la clase. Tono de invitación, sin presión.

## 10. `id_gracias` · Marketing · al marcar "Sesión finalizada" en el panel (solo quien entró)

> ¡Gracias por estar en la clase, {{1}}! 🙌
>
> Como te comenté al final, aquí tienes la invitación para unirte a la comunidad de Inmobiliarios Digitales:

- **Botón URL** → `https://inmobiliariosdigitales.com/oferta?t={{1}}`

---

## Calendario por persona

| Momento | Mensaje |
|---|---|
| Al registrarse (landing, 3 min, si no escribió) | 1 · confirmación |
| Viernes 10:00 am | 2 · lo que estamos preparando (foto/video) |
| Lunes 8:00 pm | 3 · ultimando detalles + "¿te aparto el material?" (foto/video) |
| Martes 10:00 am | 4 · hoy (botón "Ahí estaré") |
| Martes 6:00 pm | 5 · falta una hora (foto/video) |
| Martes 7:00 / 7:10 / 7:25 pm | 6, 7, 8 · solo a quien no ha entrado |
| En vivo | 9 · invitación (al activarla) |
| Al marcar "Sesión finalizada" | 10 · gracias por asistir |

## Cierre y miembros (23 dic 2026: escritas, sin dar de alta en Meta)

Los textos vigentes están en `supabase/functions/id-envios/index.ts` (`GRACIAS_BONOS`, `GRACIAS_TARDE`, `CIERRE` y `MIEMBROS`). Salen solo con `ajustes.cierre_activo` = `si` (cierre) y `ajustes.comunidad_activa` = `si` (avisos del jueves). Con el cierre encendido, `id_gracias_bonos` reemplaza a `id_gracias`.

| Plantilla | Categoría | Cuándo |
|---|---|---|
| `id_gracias_bonos` | Marketing | Al finalizar la sesión, el mismo martes. Foto fija `/whatsapp/oferta.jpg` |
| `id_gracias_precio` | Marketing | Al finalizarla después, antes del jueves 7 pm. Misma foto |
| `id_duda_comunidad` | Marketing | Miércoles 11 am, asistió y no compró |
| `id_siguiente_clase` | Marketing | Miércoles 12 pm, no entró |
| `id_precio_hoy` | Marketing | Jueves 10 am, asistió y no compró |
| `id_ultimas_horas` | Marketing | Jueves 5 pm, abrió la oferta y no compró |
| `id_bienvenida_miembro` | Utilidad | Al marcar la compra en el panel |
| `id_sesion_jueves` | Utilidad | Jueves 6:50 pm, miembros |

Alta (con el sitio ya desplegado, para que Meta pueda leer la foto): llamar a `id-envios` con `{"secuencia":"crear","solo":[…las 8…]}`. Sin `solo` intentaría crear también las que ya existen.
