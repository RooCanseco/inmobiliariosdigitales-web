# Plantillas de WhatsApp: Inmobiliarios Digitales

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
- Ejemplo de variables para Meta: {{1}} = Laura · {{2}} = Un agente de IA en tu WhatsApp · {{3}} = jueves 15 de octubre
- Sin enlace a propósito: para recibirlo tiene que contestar, y eso abre la ventana de 24 h. El enlace también va en el correo.
- Texto solo de confirmación (sin "aprende", "no te lo pierdas" ni promoción) para que Meta la deje en **utilidad**.
- **Qué pasa al tocar el botón** (`wa-agente`): mensaje fijo, sin IA: "¡Listo, {nombre}! Tu lugar está confirmado para *{clase}*, {día}, 7:00 pm (CDMX)" + enlace personal + enlace para el calendario; aparte, la pregunta del reto (si aún no la conocemos). Queda el evento `confirmo_whatsapp` y todo se guarda en la conversación, así que cuando conteste su reto el agente sigue con contexto. Si en vez del botón escribe otra cosa, contesta el agente sabiendo qué plantilla recibió.
- **Cómo se activa:** cuando Meta la apruebe, poner el nombre en `comunidad.ajustes` → `plantilla_confirmacion` = `id_confirmacion` (vacío = apagado). Espera en `plantilla_confirmacion_minutos` (3). Si alguien escribe antes, no se manda (queda "omitido" en Mensajes).

## 2. `id_calentamiento_pregunta` · Marketing · día 1 a las 10 am

> {{1}}, antes de la clase del jueves, una pregunta rápida:
>
> ¿Qué te cuesta más hoy en tu inmobiliaria?

- **Botones de respuesta rápida:** "Conseguir prospectos" · "Contestar a tiempo" · "Seguimiento y cierre"
- Por qué: si responde, se abre la ventana de 24 h (los siguientes mensajes cuestan menos) y nos dice dónde está su dolor.

## 3. `id_calentamiento_dato` · Marketing · día 2

> {{1}}, un dato real antes del jueves:
>
> En un mismo desarrollo, con casi el mismo gasto, un anuncio trajo **95 leads y solo 1 calificado**. Otro trajo **28 leads y 10 citas**.
>
> El jueves vemos por qué pasa y cómo detectarlo a tiempo.

- **Botón URL:** "Ver la clase" → `https://inmobiliariosdigitales.com/clase-en-vivo`

## 4. `id_calentamiento_adelanto` · Marketing · día 3

> {{1}}, adelanto de la clase del jueves:
>
> Vamos a ver en vivo cómo un agente de IA contesta un WhatsApp a las 11 de la noche, entiende un audio, agenda la visita y avisa al asesor.
>
> Trae una pregunta de tu inmobiliaria: al final abrimos preguntas en vivo.

## 5. `id_recordatorio_manana` · Utilidad · miércoles 7 pm

> Hola {{1}}, mañana es tu clase en vivo:
>
> **{{2}}**
> Jueves, 7:00 pm (hora del centro de México)
>
> Entra con tu enlace personal.

- **Botón URL:** "Mi enlace a la clase" → `https://inmobiliariosdigitales.com/clase?t={{1}}`

## 6. `id_hoy` · Utilidad · jueves 10 am

> {{1}}, hoy es la clase: **{{2}}**, a las 7:00 pm (hora del centro de México).
>
> Te mandamos el acceso unos minutos antes.

## 7. `id_empieza` · Utilidad · jueves 6:50 pm

> {{1}}, estamos por empezar 🎙️
>
> Entra aquí con tu enlace personal:

- **Botón URL:** "Entrar a la clase" → `https://inmobiliariosdigitales.com/clase?t={{1}}`

## 8. `id_invitacion` · Marketing · cuando actives la invitación en el panel

> {{1}}, como lo platicamos en la clase:
>
> Si quieres un agente de IA atendiendo el WhatsApp de tu inmobiliaria, con tu inventario y tus asesores, aquí puedes dejarnos tus datos y lo revisamos contigo.

- **Botón URL:** "Quiero mi agente" → `https://inmobiliariosdigitales.com/aplicar?t={{1}}`
- Solo a quienes entraron a la clase. Tono de invitación, sin presión.

## 9. `id_gracias` · Marketing · viernes 10 am (asistió)

> Gracias por estar en la clase, {{1}} 🙌
>
> Aquí está la grabación y los materiales. El próximo jueves seguimos con: **{{2}}**. Tu lugar ya está reservado.

- **Botón URL:** "Ver la grabación" → `https://inmobiliariosdigitales.com/clases/{{1}}`

## 10. `id_te_la_perdiste` · Marketing · viernes 10 am (no entró)

> {{1}}, te extrañamos ayer en la clase.
>
> Aquí puedes verla cuando quieras. El próximo jueves seguimos con: **{{2}}**, y ya tienes tu lugar.

- **Botón URL:** "Ver la clase" → `https://inmobiliariosdigitales.com/clases/{{1}}`

---

## Calendario por persona (registro a mitad de semana)

| Momento | Plantilla |
|---|---|
| Al registrarse | 1 · confirmación |
| Días siguientes, 10 am (hasta el miércoles) | 2 → 3 → 4, en ese orden, una por día |
| Miércoles 7 pm | 5 · recordatorio |
| Jueves 10 am | 6 · hoy |
| Jueves 6:50 pm | 7 · empieza |
| En vivo | 8 · invitación (al activarla) |
| Viernes 10 am | 9 o 10 |

Si alguien se registra el miércoles o el jueves, se saltan los calentamientos que ya no caben.
