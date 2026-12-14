// Envíos programados de Inmobiliarios Digitales (Supabase Edge Function, Deno).
//
// pg_cron la llama cada minuto. Toma de comunidad.mensajes lo pendiente (enviar_en <= ahora) y lo manda.
// - Correo de confirmación por Resend.
// - Plantilla de WhatsApp de confirmación por Zernio, unos minutos después del registro en la landing, solo si la persona
//   no nos escribió (ajustes `plantilla_confirmacion` = nombre aprobado en Meta, vacío = apagado; `plantilla_confirmacion_minutos`).
//   Su botón de respuesta rápida "Confirmar mi lugar" lo contesta wa-agente con un mensaje fijo.
// - Secuencia de la semana (ajuste `secuencia_activa` = 'si'). Día de la clase: ajuste `clase_dia` (martes | jueves, switch del panel).
//   Con martes: viernes 10 am adelanto (foto/video), lunes 8 pm "mañana" (con jueves: martes 10 am y miércoles 8 pm) (foto/video + "¿te aparto el material?"; sin material, "¿te aviso cuando empecemos?"),
//   martes 10 am "hoy" (botón "Ahí estaré"), 6 pm "falta una hora" (foto/video) y en vivo 7:00, 7:10 y 7:25 solo a quien
//   no ha entrado con su enlace. Si la persona nos escribió en las últimas 23 h va como mensaje normal; si no, plantilla.
//
// Seguridad: solo responde si trae el encabezado x-cron-secret igual al secreto `id_cron` del Vault.
// Secretos: RESEND_API_KEY, ZERNIO_API_KEY, ZERNIO_ACCOUNT_ID (Supabase → Edge Functions → Secrets).

import postgres from 'npm:postgres@3';

const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, { prepare: false, max: 4 });
const SITIO = 'https://inmobiliariosdigitales.com';
const REMITENTE = 'Inmobiliarios Digitales <clases@inmobiliariosdigitales.com>';
const RESPONDER_A = 'contacto@canseco.mx';
const ZERNIO = 'https://zernio.com/api/v1';

// Texto aprobado de la plantilla (docs/plantillas-whatsapp.md). Se guarda para el panel y para que el agente sepa qué recibió.
const textoPlantilla = (nombre: string, titulo: string, dia: string) =>
  `Hola ${nombre}, recibimos tu registro a la clase en vivo de Inmobiliarios Digitales:\n\n*${titulo}*\n📅 ${dia}, 7:00 pm (CDMX) por Google Meet\n\nToca el botón para confirmar tu lugar y aquí mismo te enviamos tu enlace de acceso.\n\n[Botón: Confirmar mi lugar]`;

// Definición para darla de alta en Meta (mismo texto que textoPlantilla, con variables).
const PLANTILLA_CONFIRMACION = {
  name: 'id_confirmacion',
  category: 'UTILITY',
  language: 'es_MX',
  components: [
    {
      type: 'body',
      text: 'Hola {{1}}, recibimos tu registro a la clase en vivo de Inmobiliarios Digitales:\n\n*{{2}}*\n📅 {{3}}, 7:00 pm (CDMX) por Google Meet\n\nToca el botón para confirmar tu lugar y aquí mismo te enviamos tu enlace de acceso.',
      example: { body_text: [['Laura', 'Un agente de IA en tu WhatsApp', 'jueves 15 de octubre']] },
    },
    { type: 'buttons', buttons: [{ type: 'quick_reply', text: 'Confirmar mi lugar' }] },
  ],
};

// Secuencia de la semana. `desde` = minutos respecto al inicio de la clase (martes 7 pm CDMX; antes jueves).
// Las plantillas del adelanto y de "mañana" llevan el día como variable, para no depender de qué día sea la clase. Los textos son los de
// docs/plantillas-whatsapp.md; `{{n}}` se llena con `vars`. `categoria` = la que dejó Meta al aprobar (para el costo). `boton: 'url'` = botón "Entrar a la clase" con su enlace personal.
type Paso = {
  paso: string; desde: number; categoria: 'MARKETING' | 'UTILITY'; plantilla: string; texto: string;
  media?: 'martes' | 'miercoles' | 'jueves'; boton?: Boton; soloSinEntrar?: boolean;
  // Versión por correo (mismo momento que el WhatsApp). Sin `correo`, el paso solo va por WhatsApp.
  correo?: { asunto: (d: Datos) => string; texto: (d: Datos) => string; boton?: 'entrar' | 'oferta' };
  vars: (d: Datos) => string[];
  // Versión cuando la clase no tiene material cargado (miércoles).
  sinMaterial?: { plantilla: string; texto: string; boton: Boton; vars: (d: Datos) => string[] };
};
type Boton = 'url' | 'oferta' | 'ahi_estare' | 'lo_quiero' | 'avisame';
type Datos = { nombre: string; titulo: string; adelanto: string; material: string; dia: string; Dia: string };
// Respuestas rápidas: texto del botón (lo contesta wa-agente con mensaje fijo).
const RAPIDAS: Record<string, string> = { ahi_estare: 'Ahí estaré', lo_quiero: 'Sí, lo quiero', avisame: 'Sí, avísame' };
const SECUENCIA: Paso[] = [
  // Adelanto: viernes 10 am con clase en martes, martes 10 am con clase en jueves (ver desdePaso). Conserva su nombre interno.
  { paso: 'calentamiento_martes', desde: -(4 * 24 + 9) * 60, categoria: 'MARKETING', plantilla: 'id_adelanto', media: 'martes',
    texto: 'Hola {{1}}, estamos preparando la próxima clase 🙌\n\nTe adelanto lo que vamos a ver: {{2}}.\n\nNos vemos el {{3}} a las 7:00 pm (CDMX).',
    vars: (d) => [d.nombre, d.adelanto, d.dia],
    correo: { asunto: (d) => `Lo que vamos a ver el ${d.dia}`, boton: 'entrar',
      texto: (d) => `Hola ${d.nombre}, estamos preparando la próxima clase.\n\nTe adelanto lo que vamos a ver: ${d.adelanto}.\n\nNos vemos el ${d.dia} a las 7:00 pm (CDMX). Con este botón entras directo:` } },
  // Lunes 8 pm: quien contesta después de las 7:25 pm tiene la ventana de 24 h abierta durante toda la clase del martes.
  { paso: 'recordatorio_manana', desde: -23 * 60, categoria: 'MARKETING', plantilla: 'id_manana', media: 'miercoles', boton: 'lo_quiero',
    texto: 'Hola {{1}}, estoy ultimando detalles para la clase de mañana 💪\n\n*{{2}}*\n🕖 {{3}}, 7:00 pm (CDMX)\n\nEn la clase voy a compartir {{4}}. ¿Quieres que te lo aparte?',
    vars: (d) => [d.nombre, d.titulo, d.Dia, d.material],
    correo: { asunto: (d) => `Mañana es la clase: ${d.titulo}`, boton: 'entrar',
      texto: (d) => `Hola ${d.nombre}, estoy ultimando detalles para la clase de mañana.\n\n${d.titulo}\n${d.Dia}, 7:00 pm (CDMX), en vivo por Google Meet.${d.material ? `\n\nEn la clase voy a compartir ${d.material}.` : ''}\n\nGuarda tu enlace personal para entrar:` },
    sinMaterial: { plantilla: 'id_manana_aviso', boton: 'avisame', vars: (d) => [d.nombre, d.titulo, d.Dia],
      texto: 'Hola {{1}}, estoy ultimando detalles para la clase de mañana 💪\n\n*{{2}}*\n🕖 {{3}}, 7:00 pm (CDMX)\n\n¿Quieres que te avise por aquí cuando estemos por empezar?' } },
  { paso: 'recordatorio_hoy', desde: -9 * 60, categoria: 'UTILITY', plantilla: 'id_hoy', boton: 'ahi_estare',
    texto: '¡Buen día, {{1}}! Hoy es la clase:\n\n*{{2}}*\n🕖 7:00 pm (CDMX)\n\nUnos minutos antes te mando por aquí el enlace para entrar.',
    vars: (d) => [d.nombre, d.titulo],
    correo: { asunto: () => 'Hoy es la clase, 7:00 pm (CDMX)', boton: 'entrar',
      texto: (d) => `¡Buen día, ${d.nombre}! Hoy es la clase:\n\n${d.titulo}\n7:00 pm (CDMX), en vivo por Google Meet.\n\nEste es tu enlace personal para entrar:` } },
  { paso: 'recordatorio_1h', desde: -60, categoria: 'UTILITY', plantilla: 'id_falta_hora', media: 'jueves',
    texto: 'Hola {{1}}, falta una hora para la clase ⏰ Ya estoy preparando todo.\n\nBusca un lugar tranquilo y algo para anotar. Unos minutos antes de empezar te mando el enlace por aquí.',
    vars: (d) => [d.nombre],
    correo: { asunto: () => 'Falta una hora para la clase', boton: 'entrar',
      texto: (d) => `Hola ${d.nombre}, falta una hora para la clase. Ya estoy preparando todo.\n\nBusca un lugar tranquilo y algo para anotar. A las 7:00 pm (CDMX) entras con tu enlace personal:` } },
  { paso: 'en_vivo_inicio', desde: 0, categoria: 'MARKETING', plantilla: 'id_empezamos', boton: 'url', soloSinEntrar: true,
    texto: '🔴 Ya empezamos, {{1}}. Te esperamos, entra con el botón de abajo:',
    vars: (d) => [d.nombre],
    correo: { asunto: () => 'Ya empezamos: entra a la clase', boton: 'entrar',
      texto: (d) => `${d.nombre}, ya empezamos. Te esperamos: entra con tu enlace personal.` } },
  { paso: 'en_vivo_10', desde: 10, categoria: 'MARKETING', plantilla: 'id_en_vivo', boton: 'url', soloSinEntrar: true,
    texto: 'Ya estamos en vivo, {{1}}, y hay varios conectados. Todavía estás a tiempo de entrar:',
    vars: (d) => [d.nombre] },
  { paso: 'en_vivo_25', desde: 25, categoria: 'MARKETING', plantilla: 'id_lo_importante', boton: 'url', soloSinEntrar: true,
    texto: 'Hola {{1}}, en unos minutos viene la parte más importante de la clase. Si todavía no entras, es el momento:',
    vars: (d) => [d.nombre] },
];
// "Gracias por asistir": no tiene hora fija. Lo programa id-panel cuando el equipo marca la sesión como finalizada,
// solo para quien entró a la clase (clic en su enlace o minutos en Meet). Invita a la comunidad (/oferta).
const GRACIAS: Paso = { paso: 'gracias', desde: 0, categoria: 'MARKETING', plantilla: 'id_gracias', boton: 'oferta',
  texto: '¡Gracias por estar en la clase, {{1}}! 🙌\n\nComo te comenté al final, aquí tienes la invitación para unirte a la comunidad de Inmobiliarios Digitales:',
  vars: (d) => [d.nombre],
  correo: { asunto: () => 'Gracias por estar en la clase', boton: 'oferta',
    texto: (d) => `¡Gracias por estar en la clase, ${d.nombre}!\n\nComo te comenté al final, aquí tienes la invitación para unirte a la comunidad de Inmobiliarios Digitales:` } };
const PASOS = [...SECUENCIA, GRACIAS];

// Minutos respecto al inicio de la clase. Solo el adelanto depende del día: con martes sale el viernes (4 días 9 h antes),
// con jueves el martes (2 días 9 h antes). El resto es relativo a la hora de la clase y sirve igual para los dos días.
const desdePaso = (p: Paso, dia: string) => p.paso === 'calentamiento_martes' ? (dia === 'jueves' ? -(2 * 24 + 9) * 60 : -(4 * 24 + 9) * 60) : p.desde;

const MEDIA_FIJA = { url: `${SITIO}/whatsapp/rodrigo.jpg`, tipo: 'image' as const }; // solo de muestra para que Meta apruebe las plantillas con foto
const MUESTRA_VIDEO = `${SITIO}/whatsapp/muestra.mp4`; // solo para que Meta apruebe las plantillas con video
const llenar = (t: string, v: string[]) => t.replace(/\{\{(\d)\}\}/g, (_, n) => v[Number(n) - 1] ?? '');

// Definiciones para Meta: una por paso; los de foto/video llevan dos (`_foto` y `_video`), porque Meta fija el tipo de
// encabezado al aprobar (el archivo sí cambia en cada envío).
function plantillasSecuencia() {
  const ej: Datos = { nombre: 'Laura', titulo: 'Un agente de IA en tu WhatsApp', adelanto: 'qué preguntas puede contestar un agente de IA con tu inventario y cuándo le pasa la plática a tu asesor', material: 'la lista de lo que tu agente debe contestar y lo que debe pasarle a un asesor', dia: 'martes 15 de diciembre', Dia: 'Martes 15 de diciembre' };
  const defs: any[] = [];
  const variantes = PASOS.flatMap((p) => [p, ...(p.sinMaterial ? [{ ...p, ...p.sinMaterial }] : [])]);
  for (const p of variantes) {
    const cuerpo = { type: 'body', text: p.texto, example: { body_text: [p.vars(ej)] } };
    const botones = p.boton === 'url'
      ? [{ type: 'buttons', buttons: [{ type: 'url', text: 'Entrar a la clase', url: `${SITIO}/clase?t={{1}}`, example: ['5f3a9c1e7b2d4a60'] }] }]
      : p.boton === 'oferta'
      ? [{ type: 'buttons', buttons: [{ type: 'url', text: 'Unirme a la comunidad', url: `${SITIO}/oferta?t={{1}}`, example: ['5f3a9c1e7b2d4a60'] }] }]
      : p.boton ? [{ type: 'buttons', buttons: [{ type: 'quick_reply', text: RAPIDAS[p.boton] }] }] : [];
    const base = { category: p.categoria, language: 'es_MX' };
    if (p.media) {
      for (const [suf, format, muestra] of [['foto', 'image', MEDIA_FIJA.url], ['video', 'video', MUESTRA_VIDEO]]) {
        defs.push({ ...base, name: `${p.plantilla}_${suf}`, components: [{ type: 'header', format, example: { header_handle: [muestra] } }, cuerpo, ...botones] });
      }
      // Sin foto ni video cargados en el panel, sale esta versión sin encabezado.
      defs.push({ ...base, name: `${p.plantilla}_texto`, components: [cuerpo, ...botones] });
    } else defs.push({ ...base, name: p.plantilla, components: [cuerpo, ...botones] });
  }
  return defs;
}

const esc = (s: string) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const fmt = (d: Date, tz: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('es-MX', { timeZone: tz, ...o }).format(d);
const hora = (d: Date, tz: string) => fmt(d, tz, { hour: 'numeric', minute: '2-digit', hour12: true }).replace(/\s?a\.?\s?m\.?/i, ' am').replace(/\s?p\.?\s?m\.?/i, ' pm');

function ics(inicio: Date, fin: Date, titulo: string, url: string) {
  const f = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Inmobiliarios Digitales//Clase//ES', 'METHOD:PUBLISH', 'BEGIN:VEVENT',
    `UID:${f(inicio)}-${crypto.randomUUID()}@inmobiliariosdigitales.com`, `DTSTAMP:${f(new Date())}`, `DTSTART:${f(inicio)}`, `DTEND:${f(fin)}`,
    `SUMMARY:Clase en vivo · Inmobiliarios Digitales: ${titulo}`, `DESCRIPTION:Entra con tu enlace personal: ${url}`, `URL:${url}`,
    'BEGIN:VALARM', 'TRIGGER:-PT30M', 'ACTION:DISPLAY', 'DESCRIPTION:Clase en vivo', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n');
}

// Correo = confirmación del registro completo (enlace personal + calendario). La confirmación por WhatsApp la empuja
// la página de gracias y, si no escribe, la plantilla a los 3 min; los recordatorios van por WhatsApp.
function correoConfirmacion(p: { nombre: string; titulo: string; inicio: Date; fin: Date; enlace: string; slug: string | null }) {
  const nombre = p.nombre.split(/\s+/)[0];
  const dia = fmt(p.inicio, 'America/Mexico_City', { weekday: 'long', day: 'numeric', month: 'long' });
  const horas = [
    ['México y Centroamérica', 'America/Mexico_City'],
    ['Colombia · Perú · Ecuador', 'America/Bogota'],
    ['Chile · Argentina · Uruguay', 'America/Argentina/Buenos_Aires'],
  ].map(([pais, tz]) => `<tr><td style="padding:4px 0;color:#5b6b7a">${pais}</td><td style="padding:4px 0;text-align:right;font-weight:700">${hora(p.inicio, tz)}</td></tr>`).join('');
  const f = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const google = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(`Clase en vivo · Inmobiliarios Digitales: ${p.titulo}`)}&dates=${f(p.inicio)}/${f(p.fin)}&details=${encodeURIComponent(`Entra con tu enlace personal: ${p.enlace}`)}`;
  const html = `<!doctype html><html lang="es"><body style="margin:0;background:#f3f5f8;font-family:Arial,Helvetica,sans-serif;color:#0f2233">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f5f8;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:20px;overflow:hidden">
<tr><td style="background:#0b3550;padding:22px 28px;color:#ffffff;font-size:16px;font-weight:700">Inmobiliarios <span style="color:#ff8b95">Digitales</span></td></tr>
<tr><td style="padding:28px">
<p style="margin:0 0 6px;font-size:13px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#e42939">Registro confirmado</p>
<h1 style="margin:0 0 14px;font-size:26px;line-height:1.15">${esc(nombre)}, tu lugar está reservado.</h1>
<p style="margin:0 0 18px;font-size:16px;line-height:1.5;color:#33475a">Clase en vivo y gratuita:</p>
<p style="margin:0 0 6px;font-size:19px;font-weight:700;line-height:1.3">${esc(p.titulo)}</p>
<p style="margin:0 0 18px;font-size:15px;color:#33475a;text-transform:capitalize">${esc(dia)}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;border-top:1px solid #e6eaef;border-bottom:1px solid #e6eaef;margin-bottom:22px">${horas}</table>
<p style="margin:0 0 10px;font-size:15px;line-height:1.5">Este es tu <b>enlace personal</b> para entrar a la clase. Guárdalo: es solo tuyo.</p>
<p style="margin:0 0 8px"><a href="${p.enlace}" style="display:inline-block;background:#e42939;color:#ffffff;text-decoration:none;font-weight:700;padding:14px 24px;border-radius:999px">Entrar a la clase</a></p>
<p style="margin:0 0 22px;font-size:13px;color:#7a8896">${p.enlace.replace('https://', '')}</p>
<p style="margin:0 0 6px;font-size:14px;color:#33475a"><b>Agrégala a tu calendario:</b> <a href="${google}" style="color:#0b3550;font-weight:700">Google Calendar</a> · Apple u Outlook: abre el archivo adjunto.</p>
${p.slug ? `<p style="margin:14px 0 0;font-size:14px;color:#5b6b7a">Detalles de la clase: <a href="${SITIO}/clases/${p.slug}" style="color:#0b3550">${SITIO.replace('https://', '')}/clases/${p.slug}</a></p>` : ''}
</td></tr>
<tr><td style="padding:18px 28px;background:#f8f9fb;font-size:12px;color:#7a8896;line-height:1.5">Recibes este correo porque te registraste en una clase de Inmobiliarios Digitales, comunidad educativa del sector inmobiliario. Si no quieres recibir más avisos, responde a este correo con la palabra "baja". <a href="${SITIO}/aviso-de-privacidad" style="color:#7a8896">Aviso de privacidad</a>.</td></tr>
</table></td></tr></table></body></html>`;
  const texto = `${nombre}, tu lugar está reservado.\n\nClase en vivo y gratuita: ${p.titulo}\n${dia}, 7:00 pm (hora del centro de México)\n\nTu enlace personal para entrar: ${p.enlace}\nAgrégala a tu calendario (Google): ${google}\n\nInmobiliarios Digitales`;
  return { asunto: `Tu lugar está confirmado: ${p.titulo}`, html, texto };
}

async function enviarCorreo(m: any) {
  const [d] = await sql`
    select c.nombre, c.correo, c.token, s.titulo, s.slug, s.inicio, s.fin
      from comunidad.contactos c left join comunidad.sesiones s on s.id = ${m.sesion_id}
     where c.id = ${m.contacto_id}`;
  if (!d?.correo) return { ok: false, error: 'sin_correo' };
  const enlace = `${SITIO}/clase?t=${d.token}`;
  const inicio = new Date(d.inicio), fin = new Date(d.fin);
  const c = correoConfirmacion({ nombre: d.nombre, titulo: d.titulo ?? 'Clase en vivo', inicio, fin, enlace, slug: d.slug });
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${Deno.env.get('RESEND_API_KEY')}`, 'Content-Type': 'application/json', 'Idempotency-Key': `id-${m.id}` },
    body: JSON.stringify({
      from: REMITENTE, to: [d.correo], reply_to: RESPONDER_A, subject: c.asunto, html: c.html, text: c.texto,
      attachments: [{ filename: 'clase-inmobiliarios-digitales.ics', content: btoa(unescape(encodeURIComponent(ics(inicio, fin, d.titulo ?? 'Clase en vivo', enlace)))) }],
      tags: [{ name: 'plantilla', value: m.plantilla ?? 'confirmacion' }],
    }),
    signal: AbortSignal.timeout(20_000),
  });
  const j = await r.json().catch(() => ({}));
  return r.ok ? { ok: true, id: j.id as string } : { ok: false, error: `resend_${r.status}: ${JSON.stringify(j).slice(0, 200)}` };
}

// Correo de un paso de la secuencia (o del "Gracias por asistir"). Mismo diseño que la confirmación; si el equipo subió
// una FOTO para ese paso, va arriba (los videos no se mandan por correo).
async function enviarCorreoPaso(m: any, p: Paso): Promise<{ ok: boolean; id?: string; error?: string; omitido?: boolean; texto?: string }> {
  const [d] = await sql`
    select c.nombre, c.correo, c.baja_en, c.token, s.titulo, s.inicio, s.adelanto, s.material, s.media,
           exists (select 1 from comunidad.asistencias x where x.contacto_id = c.id and x.sesion_id = s.id and x.clic_en is not null) as entro
      from comunidad.contactos c join comunidad.sesiones s on s.id = ${m.sesion_id}
     where c.id = ${m.contacto_id}`;
  if (!d?.correo || d.baja_en) return { ok: false, omitido: true, error: 'sin_correo_o_baja' };
  if (p.soloSinEntrar && d.entro) return { ok: false, omitido: true, error: 'ya_entro' };
  if (p.paso !== 'gracias' && Date.now() > +new Date(d.inicio) + 40 * 60_000) return { ok: false, omitido: true, error: 'clase_pasada' };
  if (p.paso === 'calentamiento_martes' && !d.adelanto) return { ok: false, omitido: true, error: 'sin_adelanto' };
  const dia = new Intl.DateTimeFormat('es-MX', { timeZone: 'America/Mexico_City', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(d.inicio));
  const datos: Datos = { nombre: String(d.nombre).split(/\s+/)[0], titulo: d.titulo ?? 'la clase', adelanto: d.adelanto ?? '', material: d.material ?? '',
    dia, Dia: dia.charAt(0).toUpperCase() + dia.slice(1) };
  const c = p.correo!;
  const texto = c.texto(datos);
  const url = c.boton === 'oferta' ? `${SITIO}/oferta?t=${d.token}` : `${SITIO}/clase?t=${d.token}`;
  const boton = c.boton === 'oferta' ? 'Unirme a la comunidad' : 'Entrar a la clase';
  const foto = p.media && d.media?.[p.media]?.url && d.media[p.media].tipo !== 'video' ? d.media[p.media].url : null;
  const parrafos = texto.split('\n\n').map((t) => `<p style="margin:0 0 16px;font-size:16px;line-height:1.5;color:#33475a">${esc(t).replace(/\n/g, '<br>')}</p>`).join('');
  const html = `<!doctype html><html lang="es"><body style="margin:0;background:#f3f5f8;font-family:Arial,Helvetica,sans-serif;color:#0f2233">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f5f8;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:20px;overflow:hidden">
<tr><td style="background:#0b3550;padding:22px 28px;color:#ffffff;font-size:16px;font-weight:700">Inmobiliarios <span style="color:#ff8b95">Digitales</span></td></tr>
${foto ? `<tr><td><img src="${esc(foto)}" alt="" width="560" style="display:block;width:100%;height:auto"></td></tr>` : ''}
<tr><td style="padding:28px">${parrafos}
<p style="margin:4px 0 8px"><a href="${url}" style="display:inline-block;background:#e42939;color:#ffffff;text-decoration:none;font-weight:700;padding:14px 24px;border-radius:999px">${boton}</a></p>
<p style="margin:0;font-size:13px;color:#7a8896">${url.replace('https://', '')}</p>
</td></tr>
<tr><td style="padding:18px 28px;background:#f8f9fb;font-size:12px;color:#7a8896;line-height:1.5">Recibes este correo porque te registraste en una clase de Inmobiliarios Digitales, comunidad educativa del sector inmobiliario. Si no quieres recibir más avisos, responde a este correo con la palabra "baja". <a href="${SITIO}/aviso-de-privacidad" style="color:#7a8896">Aviso de privacidad</a>.</td></tr>
</table></td></tr></table></body></html>`;
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${Deno.env.get('RESEND_API_KEY')}`, 'Content-Type': 'application/json', 'Idempotency-Key': `id-${m.id}` },
    body: JSON.stringify({ from: REMITENTE, to: [d.correo], reply_to: RESPONDER_A, subject: c.asunto(datos), html,
      text: `${texto}\n\n${boton}: ${url}\n\nInmobiliarios Digitales`, tags: [{ name: 'plantilla', value: p.paso }] }),
    signal: AbortSignal.timeout(20_000),
  });
  const j = await r.json().catch(() => ({}));
  return r.ok ? { ok: true, id: j.id as string, texto: `${c.asunto(datos)}\n\n${texto}` } : { ok: false, error: `resend_${r.status}: ${JSON.stringify(j).slice(0, 200)}` };
}

async function enviarPlantilla(m: any): Promise<{ ok: boolean; id?: string; error?: string; omitido?: boolean; texto?: string }> {
  const aj = Object.fromEntries((await sql`select clave, valor from comunidad.ajustes
                                            where clave in ('plantilla_confirmacion', 'plantilla_idioma')`).map((a) => [a.clave, a.valor]));
  if (!aj.plantilla_confirmacion) return { ok: false, omitido: true, error: 'plantilla_inactiva' };
  const [d] = await sql`
    select c.nombre, c.whatsapp, c.baja_en, s.titulo, s.inicio, r.creado_en as registrado_en,
           exists (select 1 from comunidad.eventos e where e.contacto_id = c.id and e.sesion_id = s.id and e.tipo = 'confirmo_whatsapp') as confirmo,
           exists (select 1 from comunidad.entrantes x where x.whatsapp = c.whatsapp and x.recibido_en > r.creado_en - interval '10 minutes') as escribio
      from comunidad.contactos c join comunidad.registros r on r.contacto_id = c.id join comunidad.sesiones s on s.id = r.sesion_id
     where c.id = ${m.contacto_id} and s.id = ${m.sesion_id}`;
  if (!d?.whatsapp || d.baja_en) return { ok: false, omitido: true, error: 'sin_whatsapp_o_baja' };
  if (d.confirmo || d.escribio) return { ok: false, omitido: true, error: 'ya_escribio' };
  if (new Date(d.inicio) <= new Date()) return { ok: false, omitido: true, error: 'clase_pasada' };

  const nombre = d.nombre.split(/\s+/)[0];
  const dia = fmt(new Date(d.inicio), 'America/Mexico_City', { weekday: 'long', day: 'numeric', month: 'long' });
  const r = await fetch(`${ZERNIO}/inbox/conversations`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${Deno.env.get('ZERNIO_API_KEY')}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      accountId: Deno.env.get('ZERNIO_ACCOUNT_ID'),
      participantId: d.whatsapp.replace(/\D/g, ''),
      templateName: aj.plantilla_confirmacion,
      templateLanguage: aj.plantilla_idioma || 'es_MX',
      templateParams: [nombre, d.titulo ?? 'Clase en vivo', dia],
    }),
    signal: AbortSignal.timeout(20_000),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) return { ok: false, error: `zernio_${r.status}: ${JSON.stringify(j).slice(0, 200)}` };

  // Deja el contexto para el agente: si contesta con texto libre (no con el botón), sabe que responde a esta plantilla.
  const texto = textoPlantilla(nombre, d.titulo ?? 'Clase en vivo', dia);
  const nota = `[Nota del sistema: como no había escrito tras registrarse en la página, se le envió esta plantilla de WhatsApp:\n"${texto}"\nLo que escribe a continuación es su respuesta a esa plantilla.]`;
  await sql`insert into comunidad.conversaciones (whatsapp, conversacion_id, nota_pendiente)
            values (${d.whatsapp}, ${j.data?.conversationId ?? null}, ${nota})
            on conflict (whatsapp) do update set
              conversacion_id = coalesce(excluded.conversacion_id, comunidad.conversaciones.conversacion_id),
              nota_pendiente = excluded.nota_pendiente, actualizado_en = now()`;
  return { ok: true, id: j.data?.messageId ?? null, texto };
}

// Programa la secuencia: cuando llega la hora de un paso (y hasta 15 min después), crea un mensaje pendiente por
// persona registrada antes de esa hora. No repite (uno por persona, clase y paso).
async function programarSecuencia() {
  const [a] = await sql`select valor from comunidad.ajustes where clave = 'secuencia_activa'`;
  if (a?.valor !== 'si') return 0;
  const [cd] = await sql`select valor from comunidad.ajustes where clave = 'clase_dia'`;
  const dia = cd?.valor === 'jueves' ? 'jueves' : 'martes';
  const sesiones = await sql`select id, inicio from comunidad.sesiones where inicio between now() - interval '1 hour' and now() + interval '5 days'`;
  let n = 0;
  for (const s of sesiones) {
    for (const p of SECUENCIA) {
      const t = new Date(+new Date(s.inicio) + desdePaso(p, dia) * 60_000);
      if (Date.now() < +t || Date.now() > +t + 15 * 60_000) continue;
      const costo = p.categoria === 'MARKETING' ? 0.0397 : 0.0085;
      const r = await sql`
        insert into comunidad.mensajes (contacto_id, sesion_id, whatsapp, canal, plantilla, categoria_supuesta, ventana_supuesta, costo_supuesto_usd, estado, enviar_en, autor)
        select c.id, ${s.id}, c.whatsapp, 'whatsapp', ${p.paso}, ${p.categoria.toLowerCase()}, 'plantilla', ${costo}, 'pendiente', now(), 'sistema'
          from comunidad.registros r join comunidad.contactos c on c.id = r.contacto_id
         where r.sesion_id = ${s.id} and r.creado_en < ${t} and c.whatsapp is not null and c.baja_en is null
           and not exists (select 1 from comunidad.mensajes m where m.contacto_id = c.id and m.sesion_id = ${s.id} and m.plantilla = ${p.paso} and m.canal = 'whatsapp')
           and (${!p.soloSinEntrar} or not exists (select 1 from comunidad.asistencias x where x.contacto_id = c.id and x.sesion_id = ${s.id} and x.clic_en is not null))
        returning id`;
      n += r.length;
      if (!p.correo) continue;
      const rc = await sql`
        insert into comunidad.mensajes (contacto_id, sesion_id, canal, plantilla, estado, enviar_en, autor)
        select c.id, ${s.id}, 'email', ${p.paso}, 'pendiente', now(), 'sistema'
          from comunidad.registros r join comunidad.contactos c on c.id = r.contacto_id
         where r.sesion_id = ${s.id} and r.creado_en < ${t} and c.correo is not null and c.baja_en is null
           and not exists (select 1 from comunidad.mensajes m where m.contacto_id = c.id and m.sesion_id = ${s.id} and m.plantilla = ${p.paso} and m.canal = 'email')
           and (${!p.soloSinEntrar} or not exists (select 1 from comunidad.asistencias x where x.contacto_id = c.id and x.sesion_id = ${s.id} and x.clic_en is not null))
        returning id`;
      n += rc.length;
    }
  }
  return n;
}

async function enviarPaso(m: any, p: Paso): Promise<{ ok: boolean; id?: string; error?: string; omitido?: boolean; texto?: string; ventana?: boolean }> {
  const [d] = await sql`
    select c.nombre, c.whatsapp, c.baja_en, c.token, s.titulo, s.inicio, s.adelanto, s.material, s.media, v.conversacion_id,
           (select max(recibido_en) from comunidad.entrantes e where e.whatsapp = c.whatsapp) as ultimo_entrante,
           exists (select 1 from comunidad.asistencias x where x.contacto_id = c.id and x.sesion_id = s.id and x.clic_en is not null) as entro
      from comunidad.contactos c join comunidad.sesiones s on s.id = ${m.sesion_id}
      left join comunidad.conversaciones v on v.whatsapp = c.whatsapp
     where c.id = ${m.contacto_id}`;
  if (!d?.whatsapp || d.baja_en) return { ok: false, omitido: true, error: 'sin_whatsapp_o_baja' };
  if (p.soloSinEntrar && d.entro) return { ok: false, omitido: true, error: 'ya_entro' };
  if (p.paso !== 'gracias' && Date.now() > +new Date(d.inicio) + 40 * 60_000) return { ok: false, omitido: true, error: 'clase_pasada' };
  if (p.paso === 'calentamiento_martes' && !d.adelanto) return { ok: false, omitido: true, error: 'sin_adelanto' };

  if (p.sinMaterial && !d.material) p = { ...p, ...p.sinMaterial };
  // Día de la clase en palabras ("martes 15 de diciembre"), para las plantillas que lo llevan como variable.
  const dia = new Intl.DateTimeFormat('es-MX', { timeZone: 'America/Mexico_City', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(d.inicio));
  const vars = p.vars({ nombre: String(d.nombre).split(/\s+/)[0], titulo: d.titulo ?? 'la clase', adelanto: d.adelanto ?? '', material: d.material ?? '', dia, Dia: dia.charAt(0).toUpperCase() + dia.slice(1) });
  const enlace = `${SITIO}/clase?t=${d.token}`;
  // Foto o video que subió el equipo para ese paso; si no hay, sale la versión sin encabezado (`_texto`).
  const media = p.media && d.media?.[p.media]?.url ? d.media[p.media] : null;
  const ofertaUrl = `${SITIO}/oferta?t=${d.token}`;
  const cuerpo = llenar(p.texto, vars);
  const cab = { Authorization: `Bearer ${Deno.env.get('ZERNIO_API_KEY')}`, 'Content-Type': 'application/json', 'Idempotency-Key': `id-${m.id}` };
  const cuenta = Deno.env.get('ZERNIO_ACCOUNT_ID');
  // Ventana abierta (nos escribió hace menos de 23 h): mensaje normal, más barato y sin plantilla.
  const ventana = !!d.conversacion_id && !!d.ultimo_entrante && Date.now() - +new Date(d.ultimo_entrante) < 23 * 3600_000;
  let r: Response, texto: string;
  if (ventana) {
    texto = p.boton === 'url' ? `${cuerpo}\n${enlace}` : p.boton === 'oferta' ? `${cuerpo}\n${ofertaUrl}` : cuerpo;
    r = await fetch(`${ZERNIO}/inbox/conversations/${encodeURIComponent(d.conversacion_id)}/messages`, {
      method: 'POST', headers: cab, signal: AbortSignal.timeout(30_000),
      body: JSON.stringify({
        accountId: cuenta, message: texto,
        ...(media ? { attachmentUrl: media.url, attachmentType: media.tipo } : {}),
        ...(p.boton && RAPIDAS[p.boton] ? { buttons: [{ type: 'postback', title: RAPIDAS[p.boton], payload: p.boton }] } : {}),
      }),
    });
  } else {
    texto = cuerpo + (p.boton === 'url' ? '\n\n[Botón: Entrar a la clase]' : p.boton === 'oferta' ? '\n\n[Botón: Unirme a la comunidad]' : p.boton ? `\n\n[Botón: ${RAPIDAS[p.boton]}]` : '');
    r = await fetch(`${ZERNIO}/inbox/conversations`, {
      method: 'POST', headers: cab, signal: AbortSignal.timeout(30_000),
      body: JSON.stringify({
        accountId: cuenta, participantId: d.whatsapp.replace(/\D/g, ''),
        templateName: p.media ? `${p.plantilla}_${media ? (media.tipo === 'video' ? 'video' : 'foto') : 'texto'}` : p.plantilla,
        templateLanguage: 'es_MX',
        templateParams: [...vars, ...(p.boton === 'url' || p.boton === 'oferta' ? [d.token] : [])],
        ...(media ? { headerMedia: { type: media.tipo, link: media.url } } : {}),
      }),
    });
  }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) return { ok: false, error: `zernio_${r.status}: ${JSON.stringify(j).slice(0, 200)}` };

  // Contexto para el agente: si contesta, sabe qué le mandamos (se acumula hasta que escriba).
  const nota = `[Nota del sistema: el ${new Intl.DateTimeFormat('es-MX', { timeZone: 'America/Mexico_City', weekday: 'long', hour: 'numeric', minute: '2-digit' }).format(new Date())} se le envió este mensaje automático de WhatsApp:\n"${texto}"]`;
  await sql`insert into comunidad.conversaciones (whatsapp, conversacion_id, nota_pendiente)
            values (${d.whatsapp}, ${j.data?.conversationId ?? null}, ${nota})
            on conflict (whatsapp) do update set
              conversacion_id = coalesce(excluded.conversacion_id, comunidad.conversaciones.conversacion_id),
              nota_pendiente = coalesce(comunidad.conversaciones.nota_pendiente || E'\n\n', '') || excluded.nota_pendiente, actualizado_en = now()`;
  return { ok: true, id: j.data?.messageId ?? j.data?.id ?? j.messageId ?? j.id ?? null, texto, ventana };
}

Deno.serve(async (req) => {
  const [s] = await sql`select decrypted_secret as v from vault.decrypted_secrets where name = 'id_cron'`;
  if (!s?.v || req.headers.get('x-cron-secret') !== s.v) return new Response('no', { status: 401 });

  // Alta y estado de la plantilla en Meta vía Zernio: { "plantilla": "crear" | "estado" }.
  const cuerpo = await req.json().catch(() => ({}));
  if (cuerpo.plantilla === 'crear' || cuerpo.plantilla === 'estado') {
    const cab = { Authorization: `Bearer ${Deno.env.get('ZERNIO_API_KEY')}`, 'Content-Type': 'application/json' };
    const cuenta = Deno.env.get('ZERNIO_ACCOUNT_ID')!;
    const r = cuerpo.plantilla === 'crear'
      ? await fetch(`${ZERNIO}/whatsapp/templates`, { method: 'POST', headers: cab, body: JSON.stringify({ accountId: cuenta, ...PLANTILLA_CONFIRMACION }) })
      : await fetch(`${ZERNIO}/whatsapp/templates?accountId=${cuenta}&name=${PLANTILLA_CONFIRMACION.name}`, { headers: cab });
    return Response.json({ status: r.status, respuesta: await r.json().catch(() => null) });
  }

  // Alta y estado de las plantillas de la secuencia: { "secuencia": "crear" | "estado" }.
  if (cuerpo.secuencia === 'crear' || cuerpo.secuencia === 'estado') {
    const cab = { Authorization: `Bearer ${Deno.env.get('ZERNIO_API_KEY')}`, 'Content-Type': 'application/json' };
    const cuenta = Deno.env.get('ZERNIO_ACCOUNT_ID')!;
    const res: Record<string, unknown> = {};
    for (const def of plantillasSecuencia()) {
      if (cuerpo.solo && !cuerpo.solo.includes(def.name)) continue;
      const r = cuerpo.secuencia === 'crear'
        ? await fetch(`${ZERNIO}/whatsapp/templates`, { method: 'POST', headers: cab, body: JSON.stringify({ accountId: cuenta, ...def }) })
        : await fetch(`${ZERNIO}/whatsapp/templates?accountId=${cuenta}&name=${def.name}`, { headers: cab });
      const j = await r.json().catch(() => null);
      res[def.name] = cuerpo.secuencia === 'crear' ? { status: r.status, respuesta: j }
        : { status: r.status, estado: (j?.templates ?? j?.data ?? [])?.[0]?.status ?? j, categoria: (j?.templates ?? j?.data ?? [])?.[0]?.category };
    }
    return Response.json(res);
  }

  // Diagnóstico de solo lectura en Zernio (estado de mensajes y plantillas): { "consulta": "/inbox/conversations/…/messages" }.
  if (typeof cuerpo.consulta === 'string' && /^\/(inbox|whatsapp)\/[\w\/?=&.-]+$/.test(cuerpo.consulta)) {
    const sep = cuerpo.consulta.includes('?') ? '&' : '?';
    const r = await fetch(`${ZERNIO}${cuerpo.consulta}${sep}accountId=${Deno.env.get('ZERNIO_ACCOUNT_ID')}`, { headers: { Authorization: `Bearer ${Deno.env.get('ZERNIO_API_KEY')}` } });
    return Response.json({ status: r.status, respuesta: await r.json().catch(() => null) });
  }

  const programados = await programarSecuencia();

  // Toma un lote y lo marca para que otra ejecución no lo repita.
  const lote = await sql`
    update comunidad.mensajes set estado = 'enviando', actualizado_en = now()
     where id in (select id from comunidad.mensajes
                   where estado = 'pendiente' and enviar_en <= now() and canal in ('email', 'whatsapp')
                   order by enviar_en limit 120 for update skip locked)
    returning *`;

  // De 8 en 8: los mensajes en vivo (7:00, 7:10, 7:25) tienen que salir en un par de minutos aunque haya cientos.
  let ok = 0, fallidos = 0;
  const cola = [...lote];
  await Promise.all(Array.from({ length: 8 }, async () => { for (let m = cola.shift(); m; m = cola.shift()) await procesar(m); }));
  async function procesar(m: any) {
    let r: { ok: boolean; id?: string; error?: string; omitido?: boolean; texto?: string; ventana?: boolean };
    const paso = PASOS.find((p) => p.paso === m.plantilla);
    try {
      r = m.canal !== 'whatsapp' ? (paso?.correo ? await enviarCorreoPaso(m, paso) : await enviarCorreo(m))
        : paso ? await enviarPaso(m, paso) : await enviarPlantilla(m);
    } catch (e) { r = { ok: false, error: (e as Error).message }; }
    if (r.ok) ok++; else if (!r.omitido) fallidos++;
    const estado = r.ok ? 'enviado' : r.omitido ? 'omitido' : 'fallido';
    await sql`update comunidad.mensajes set estado = ${estado}, proveedor_id = ${r.id ?? null}, texto = coalesce(${r.texto ?? null}, texto),
              costo_supuesto_usd = ${r.omitido ? 0 : r.ventana ? 0.0085 : m.costo_supuesto_usd},
              categoria_supuesta = ${r.ventana ? 'service' : m.categoria_supuesta}, ventana_supuesta = ${r.ventana ? 'servicio' : m.ventana_supuesta},
              error = ${r.error ?? null}, enviado_en = ${r.ok ? new Date() : null}, actualizado_en = now() where id = ${m.id}`;
  }
  const revisados = await revisarEntregas();
  return Response.json({ programados, procesados: lote.length, ok, fallidos, revisados });
});

// Zernio acepta la plantilla aunque Meta la rechace después (p. ej. pago pendiente): revisa la entrega real de las
// plantillas enviadas en las últimas 2 h y actualiza estado y error (lo que ve el panel).
async function revisarEntregas() {
  const pend = await sql`
    select m.id, m.proveedor_id, v.conversacion_id from comunidad.mensajes m
      join comunidad.conversaciones v on v.whatsapp = m.whatsapp
     where m.canal = 'whatsapp' and m.plantilla is not null and m.estado in ('enviado', 'entregado')
       and m.enviado_en > now() - interval '2 hours' and m.proveedor_id is not null and v.conversacion_id is not null
     limit 20`;
  let n = 0;
  for (const m of pend) {
    const r = await fetch(`${ZERNIO}/inbox/conversations/${m.conversacion_id}/messages?accountId=${Deno.env.get('ZERNIO_ACCOUNT_ID')}`,
      { headers: { Authorization: `Bearer ${Deno.env.get('ZERNIO_API_KEY')}` }, signal: AbortSignal.timeout(15_000) }).catch(() => null);
    const j = await r?.json().catch(() => null);
    const msg = (j?.messages ?? []).find((x: any) => x.id === m.proveedor_id);
    if (!msg?.deliveryStatus) continue;
    const estado = ({ delivered: 'entregado', read: 'leido', failed: 'fallido' } as Record<string, string>)[msg.deliveryStatus];
    if (!estado) continue;
    const error = msg.deliveryError ? `${msg.deliveryError.code ?? ''} ${msg.deliveryError.title ?? msg.deliveryError.message ?? ''}`.trim() : null;
    await sql`update comunidad.mensajes set estado = ${estado}, error = ${error}, costo_supuesto_usd = ${estado === 'fallido' ? 0 : sql`costo_supuesto_usd`},
              actualizado_en = now() where id = ${m.id}`;
    n++;
  }
  return n;
}
