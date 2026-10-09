// Envíos programados de Inmobiliarios Digitales (Supabase Edge Function, Deno).
//
// pg_cron la llama cada minuto. Toma de comunidad.mensajes lo pendiente (enviar_en <= ahora) y lo manda.
// - Correo de confirmación por Resend.
// - Plantilla de WhatsApp de confirmación por Zernio, unos minutos después del registro en la landing, solo si la persona
//   no nos escribió (ajustes `plantilla_confirmacion` = nombre aprobado en Meta, vacío = apagado; `plantilla_confirmacion_minutos`).
//   Su botón de respuesta rápida "Confirmar mi lugar" lo contesta wa-agente con un mensaje fijo.
//
// Seguridad: solo responde si trae el encabezado x-cron-secret igual al secreto `id_cron` del Vault.
// Secretos: RESEND_API_KEY, ZERNIO_API_KEY, ZERNIO_ACCOUNT_ID (Supabase → Edge Functions → Secrets).

import postgres from 'npm:postgres@3';

const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, { prepare: false, max: 2 });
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

  // Diagnóstico de solo lectura en Zernio (estado de mensajes y plantillas): { "consulta": "/inbox/conversations/…/messages" }.
  if (typeof cuerpo.consulta === 'string' && /^\/(inbox|whatsapp)\/[\w\/?=&.-]+$/.test(cuerpo.consulta)) {
    const sep = cuerpo.consulta.includes('?') ? '&' : '?';
    const r = await fetch(`${ZERNIO}${cuerpo.consulta}${sep}accountId=${Deno.env.get('ZERNIO_ACCOUNT_ID')}`, { headers: { Authorization: `Bearer ${Deno.env.get('ZERNIO_API_KEY')}` } });
    return Response.json({ status: r.status, respuesta: await r.json().catch(() => null) });
  }

  // Toma un lote y lo marca para que otra ejecución no lo repita.
  const lote = await sql`
    update comunidad.mensajes set estado = 'enviando', actualizado_en = now()
     where id in (select id from comunidad.mensajes
                   where estado = 'pendiente' and enviar_en <= now() and canal in ('email', 'whatsapp')
                   order by enviar_en limit 40 for update skip locked)
    returning *`;

  let ok = 0, fallidos = 0;
  for (const m of lote) {
    let r: { ok: boolean; id?: string; error?: string; omitido?: boolean; texto?: string };
    try { r = m.canal === 'whatsapp' ? await enviarPlantilla(m) : await enviarCorreo(m); } catch (e) { r = { ok: false, error: (e as Error).message }; }
    if (r.ok) ok++; else if (!r.omitido) fallidos++;
    const estado = r.ok ? 'enviado' : r.omitido ? 'omitido' : 'fallido';
    await sql`update comunidad.mensajes set estado = ${estado}, proveedor_id = ${r.id ?? null}, texto = coalesce(${r.texto ?? null}, texto),
              costo_supuesto_usd = ${r.omitido ? 0 : m.costo_supuesto_usd},
              error = ${r.error ?? null}, enviado_en = ${r.ok ? new Date() : null}, actualizado_en = now() where id = ${m.id}`;
  }
  const revisados = await revisarEntregas();
  return Response.json({ procesados: lote.length, ok, fallidos, revisados });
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
