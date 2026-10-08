// Envíos programados de Inmobiliarios Digitales (Supabase Edge Function, Deno).
//
// pg_cron la llama cada minuto. Toma de comunidad.mensajes lo pendiente (enviar_en <= ahora) y lo manda.
// Hoy: correo de confirmación por Resend. Después: plantillas de WhatsApp por Zernio.
//
// Seguridad: solo responde si trae el encabezado x-cron-secret igual al secreto `id_cron` del Vault.
// Secretos: RESEND_API_KEY (Supabase → Edge Functions → Secrets).

import postgres from 'npm:postgres@3';

const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, { prepare: false, max: 2 });
const SITIO = 'https://inmobiliariosdigitales.com';
const WHATSAPP = '525594486140'; // número de la comunidad (Zernio)
const REMITENTE = 'Inmobiliarios Digitales <clases@inmobiliariosdigitales.com>';
const RESPONDER_A = 'contacto@canseco.mx';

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

function correoConfirmacion(p: { nombre: string; titulo: string; inicio: Date; fin: Date; enlace: string; slug: string | null; wa?: string }) {
  const nombre = p.nombre.split(/\s+/)[0];
  const dia = fmt(p.inicio, 'America/Mexico_City', { weekday: 'long', day: 'numeric', month: 'long' });
  p.wa = `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(`Hola, confirmo mi registro a la clase del ${dia}. Soy ${nombre}.`)}`;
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
<p style="margin:0 0 10px;font-size:15px;line-height:1.5"><b>Confirma tu registro por WhatsApp</b> y ahí te entregamos tu acceso y lo que necesitas para la clase.</p>
<p style="margin:0 0 18px"><a href="${p.wa}" style="display:inline-block;background:#1fae5b;color:#ffffff;text-decoration:none;font-weight:700;padding:14px 24px;border-radius:999px">Confirmar por WhatsApp</a></p>
<p style="margin:0 0 22px;font-size:14px;color:#5b6b7a">Tu enlace personal para entrar: <a href="${p.enlace}" style="color:#0b3550;font-weight:700">${p.enlace.replace('https://', '')}</a></p>
<p style="margin:0 0 6px;font-size:14px;color:#5b6b7a">Agrégala a tu calendario: <a href="${google}" style="color:#0b3550;font-weight:700">Google Calendar</a> · o abre el archivo adjunto (Apple u Outlook).</p>
${p.slug ? `<p style="margin:14px 0 0;font-size:14px;color:#5b6b7a">Detalles de la clase: <a href="${SITIO}/clases/${p.slug}" style="color:#0b3550">${SITIO.replace('https://', '')}/clases/${p.slug}</a></p>` : ''}
</td></tr>
<tr><td style="padding:18px 28px;background:#f8f9fb;font-size:12px;color:#7a8896;line-height:1.5">Recibes este correo porque te registraste en una clase de Inmobiliarios Digitales, comunidad educativa del sector inmobiliario. Si no quieres recibir más avisos, responde a este correo con la palabra "baja". <a href="${SITIO}/aviso-de-privacidad" style="color:#7a8896">Aviso de privacidad</a>.</td></tr>
</table></td></tr></table></body></html>`;
  const texto = `${nombre}, tu lugar está reservado.\n\nClase en vivo y gratuita: ${p.titulo}\n${dia}, 7:00 pm (hora del centro de México)\n\nConfirma tu registro por WhatsApp: ${p.wa}\n\nTu enlace personal para entrar: ${p.enlace}\n\nInmobiliarios Digitales`;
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

Deno.serve(async (req) => {
  const [s] = await sql`select decrypted_secret as v from vault.decrypted_secrets where name = 'id_cron'`;
  if (!s?.v || req.headers.get('x-cron-secret') !== s.v) return new Response('no', { status: 401 });

  // Toma un lote y lo marca para que otra ejecución no lo repita.
  const lote = await sql`
    update comunidad.mensajes set estado = 'enviando', actualizado_en = now()
     where id in (select id from comunidad.mensajes
                   where estado = 'pendiente' and enviar_en <= now() and canal = 'email'
                   order by enviar_en limit 40 for update skip locked)
    returning *`;

  let ok = 0, fallidos = 0;
  for (const m of lote) {
    let r: { ok: boolean; id?: string; error?: string };
    try { r = await enviarCorreo(m); } catch (e) { r = { ok: false, error: (e as Error).message }; }
    if (r.ok) ok++; else fallidos++;
    await sql`update comunidad.mensajes set estado = ${r.ok ? 'enviado' : 'fallido'}, proveedor_id = ${r.id ?? null},
              error = ${r.error ?? null}, enviado_en = ${r.ok ? new Date() : null}, actualizado_en = now() where id = ${m.id}`;
  }
  return Response.json({ procesados: lote.length, ok, fallidos });
});
