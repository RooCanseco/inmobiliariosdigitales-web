// API del panel interno de Inmobiliarios Digitales (Supabase Edge Function, Deno).
//
// Acceso: correo autorizado (comunidad.admins) → código de 6 dígitos por Resend → token de sesión (12 h).
// Todo lo demás exige `Authorization: Bearer <token>`. Secretos: RESEND_API_KEY; para contestar chats, ZERNIO_API_KEY y ZERNIO_ACCOUNT_ID.
// Agente: prueba (sandbox) y comentarios del equipo (comunidad.agente_notas), que el agente sigue desde el siguiente turno.

import postgres from 'npm:postgres@3';

const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, { prepare: false, max: 2 });
const SITIO = 'https://inmobiliariosdigitales.com';
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, content-type, apikey, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

async function sha256(s: string) {
  const b = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
  return [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
}
const aleatorio = (n: number) => [...crypto.getRandomValues(new Uint8Array(n))].map((x) => x.toString(16).padStart(2, '0')).join('');

async function clases() {
  try {
    const r = await fetch(`${SITIO}/clases.json`, { signal: AbortSignal.timeout(8000) });
    return (await r.json()).clases as any[];
  } catch { return []; }
}

// ---------------------------------------------------------------------------
// Acceso

async function pedirCodigo(email: string) {
  const [admin] = await sql`select email from comunidad.admins where email = ${email}`;
  if (!admin) return; // no revela si el correo existe
  const [{ n }] = await sql`select count(*)::int as n from comunidad.admin_codigos where email = ${email} and creado_en > now() - interval '1 hour'`;
  if (n >= 5) return;
  const codigo = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, '0');
  await sql`insert into comunidad.admin_codigos (email, codigo_hash, expira_en) values (${email}, ${await sha256(codigo + email)}, now() + interval '10 minutes')`;
  await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${Deno.env.get('RESEND_API_KEY')}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: 'Inmobiliarios Digitales <panel@inmobiliariosdigitales.com>',
      to: [email],
      subject: `Tu código del panel: ${codigo}`,
      text: `Tu código para entrar al panel de Inmobiliarios Digitales es ${codigo}.\n\nVence en 10 minutos. Si no lo pediste, ignora este correo.`,
      html: `<div style="font-family:Arial,sans-serif;color:#0f2233"><p>Tu código para entrar al panel de Inmobiliarios Digitales:</p><p style="font-size:32px;font-weight:700;letter-spacing:6px;margin:8px 0 16px">${codigo}</p><p style="color:#5b6b7a;font-size:13px">Vence en 10 minutos. Si no lo pediste, ignora este correo.</p></div>`,
    }),
    signal: AbortSignal.timeout(15000),
  });
}

async function verificar(email: string, codigo: string) {
  const [c] = await sql`select * from comunidad.admin_codigos where email = ${email} and usado_en is null and expira_en > now() order by id desc limit 1`;
  if (!c || c.intentos >= 5) return null;
  if (c.codigo_hash !== (await sha256(codigo + email))) {
    await sql`update comunidad.admin_codigos set intentos = intentos + 1 where id = ${c.id}`;
    return null;
  }
  await sql`update comunidad.admin_codigos set usado_en = now() where id = ${c.id}`;
  const token = aleatorio(32);
  await sql`insert into comunidad.admin_sesiones (token_hash, email, expira_en) values (${await sha256(token)}, ${email}, now() + interval '12 hours')`;
  return token;
}

async function sesionValida(req: Request) {
  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!token || token.length < 32) return null;
  const [s] = await sql`select email from comunidad.admin_sesiones where token_hash = ${await sha256(token)} and expira_en > now()`;
  return s?.email ?? null;
}

// ---------------------------------------------------------------------------
// Datos

async function resumen() {
  const [lista, sesiones, totales, paises, origen, gasto, facturas, chats, meet] = await Promise.all([
    clases(),
    sql`select s.id, s.fecha, s.slug, s.titulo, s.inicio, s.fin, s.meet_url, s.invitacion_activada_en, s.sala_creada_en, s.sala_error, s.google_event_id,
          s.google_space, s.asistencia_importada_en, s.asistencia_error, s.finalizada_en,
          (select count(*) from comunidad.meet_participantes p where p.sesion_id = s.id and p.coincidencia is distinct from 'anfitrion')::int as en_meet,
          (select count(*) from comunidad.meet_participantes p where p.sesion_id = s.id and p.contacto_id is null and p.coincidencia is distinct from 'anfitrion' and p.coincidencia is distinct from 'manual')::int as sin_identificar,
          (select count(*) from comunidad.registros r where r.sesion_id = s.id)::int as registros,
          (select count(*) from comunidad.registros r join comunidad.contactos c on c.id = r.contacto_id where r.sesion_id = s.id and c.calificado)::int as calificados,
          (select count(*) from comunidad.registros r where r.sesion_id = s.id and r.fuente = 'whatsapp')::int as por_whatsapp,
          (select count(*) from comunidad.registros r where r.sesion_id = s.id and r.fuente is distinct from 'whatsapp')::int as por_landing,
          (select count(distinct e.contacto_id) from comunidad.eventos e where e.sesion_id = s.id and e.tipo = 'confirmo_whatsapp')::int as confirmaron_wa,
          (select count(*) from comunidad.asistencias a where a.sesion_id = s.id and a.clic_en is not null)::int as entraron,
          (select count(*) from comunidad.asistencias a where a.sesion_id = s.id and a.minutos is not null)::int as con_minutos,
          (select count(*) from comunidad.asistencias a where a.sesion_id = s.id and a.presente_en_invitacion)::int as en_invitacion,
          (select count(*) from comunidad.eventos e where e.sesion_id = s.id and e.tipo = 'clic_aplicar')::int as clic_aplicar,
          (select count(distinct e.contacto_id) from comunidad.eventos e where e.sesion_id = s.id and e.tipo in ('abrio_oferta', 'clic_pago'))::int as abrieron_oferta,
          (select count(distinct e.contacto_id) from comunidad.eventos e where e.sesion_id = s.id and e.tipo = 'clic_pago')::int as clic_pago,
          (select count(*) from comunidad.miembros mi where mi.clase_fecha = s.fecha)::int as compraron,
          (select coalesce(sum(mi.precio_usd), 0) from comunidad.miembros mi where mi.clase_fecha = s.fecha)::float as ventas_usd,
          (select count(*) from comunidad.eventos e where e.sesion_id = s.id and e.tipo = 'aplicacion')::int as solicitudes,
          -- Calentamiento: plantillas id_calentamiento_* entregadas para esta clase; interactuaron = nos escribieron después.
          (select count(distinct m.contacto_id) from comunidad.mensajes m where m.sesion_id = s.id and m.plantilla like 'calentamiento%'
              and m.estado in ('entregado', 'leido'))::int as calentados,
          (select count(distinct m.contacto_id) from comunidad.mensajes m where m.sesion_id = s.id and m.plantilla like 'calentamiento%'
              and m.estado in ('entregado', 'leido')
              and exists (select 1 from comunidad.entrantes x where x.whatsapp = m.whatsapp and x.recibido_en > m.enviado_en and x.recibido_en < s.inicio))::int as interactuaron
        from comunidad.sesiones s order by s.fecha desc`,
    sql`select count(*)::int as contactos, count(*) filter (where calificado)::int as calificados,
               count(*) filter (where baja_en is not null)::int as bajas,
               count(*) filter (where creado_en > now() - interval '24 hours')::int as ultimas_24h
          from comunidad.contactos`,
    sql`select coalesce(nullif(pais,''), 'Sin dato') as pais, count(*)::int as n from comunidad.contactos group by 1 order by 2 desc limit 8`,
    sql`select origen, count(*)::int as n from comunidad.contactos group by 1`,
    sql`select to_char(date_trunc('month', coalesce(enviado_en, actualizado_en)), 'YYYY-MM') as mes, canal,
               count(*)::int as mensajes, count(*) filter (where estado = 'fallido')::int as fallidos,
               coalesce(sum(costo_supuesto_usd), 0)::float as supuesto, coalesce(sum(costo_reportado_usd), 0)::float as reportado
          from comunidad.mensajes group by 1, 2 order by 1 desc, 2`,
    sql`select to_char(mes, 'YYYY-MM') as mes, proveedor, monto_usd::float, notas from comunidad.facturas order by mes desc`,
    sql`select v.whatsapp, v.nombre_perfil, v.pausado, v.actualizado_en, c.nombre
          from comunidad.conversaciones v left join comunidad.contactos c on c.whatsapp = v.whatsapp
         where v.pausado order by v.actualizado_en desc limit 50`,
    sql`select valor from comunidad.ajustes where clave = 'meet_url'`,
  ]);
  // Une las clases del sitio (aunque aún no tengan registros) con las sesiones de la base.
  const porFecha = new Map(sesiones.map((s: any) => [String(s.fecha instanceof Date ? s.fecha.toISOString().slice(0, 10) : s.fecha).slice(0, 10), s]));
  for (const c of lista) {
    if (!porFecha.has(c.fecha)) porFecha.set(c.fecha, { id: null, fecha: c.fecha, slug: c.slug, titulo: c.titulo, inicio: c.inicio, registros: 0, calificados: 0, por_whatsapp: 0, por_landing: 0, confirmaron_wa: 0, entraron: 0, con_minutos: 0, abrieron_oferta: 0, clic_pago: 0, compraron: 0, ventas_usd: 0, en_meet: 0, sin_identificar: 0, en_invitacion: 0, clic_aplicar: 0, solicitudes: 0, calentados: 0, interactuaron: 0 });
    else { const s: any = porFecha.get(c.fecha); s.titulo ??= c.titulo; s.slug ??= c.slug; }
  }
  const todas = [...porFecha.values()].sort((a: any, b: any) => String(b.fecha).localeCompare(String(a.fecha)));
  return { sesiones: todas, totales: totales[0], paises, origen, gasto, facturas, chats, meet_url: meet[0]?.valor ?? null };
}

async function registros(fecha: string | null) {
  return await sql`
    select c.id as contacto_id, c.nombre, c.whatsapp, c.correo, c.pais, c.perfil, c.pauta, c.calificado, c.origen, c.baja_en, c.problema,
           mi.plan as miembro_plan, mi.bonos as miembro_bonos,
           exists (select 1 from comunidad.eventos e where e.contacto_id = c.id and e.sesion_id = s.id and e.tipo in ('abrio_oferta', 'clic_pago')) as abrio_oferta,
           r.creado_en as registrado_en, r.fuente, s.fecha, r.utm,
           (select an.nombre from comunidad.anuncios an where an.ad_id = r.utm->>'ad_id') as anuncio, a.clic_en, a.entrada, a.minutos, a.presente_en_invitacion, a.nombre_meet,
           (select m.estado from comunidad.mensajes m where m.contacto_id = c.id and m.sesion_id = s.id and m.plantilla = 'confirmacion' and m.canal = 'email' order by m.actualizado_en desc limit 1) as correo_confirmacion,
           (select m.estado from comunidad.mensajes m where m.contacto_id = c.id and m.sesion_id = s.id and m.plantilla = 'confirmacion' and m.canal = 'whatsapp' order by m.actualizado_en desc limit 1) as wa_confirmacion,
           exists (select 1 from comunidad.eventos e where e.contacto_id = c.id and e.sesion_id = s.id and e.tipo = 'confirmo_whatsapp') as wa_confirmo
      from comunidad.registros r
      join comunidad.contactos c on c.id = r.contacto_id
      join comunidad.sesiones s on s.id = r.sesion_id
      left join comunidad.asistencias a on a.contacto_id = c.id and a.sesion_id = s.id
      left join comunidad.miembros mi on mi.contacto_id = c.id and mi.estado = 'activo'
     where (${fecha}::date is null or s.fecha = ${fecha}::date)
     order by r.creado_en desc limit 2000`;
}

// ---------------------------------------------------------------------------
// Chats de WhatsApp (bandeja unificada) y mensajes

async function chats() {
  return await sql`
    select v.whatsapp, v.nombre_perfil, v.pausado, c.nombre, c.perfil, c.calificado, coalesce(c.problema, v.problema) as problema,
           u.texto as ultimo, u.en as ultimo_en, u.de as ultimo_de,
           (select max(recibido_en) from comunidad.entrantes e where e.whatsapp = v.whatsapp) as ultimo_entrante,
           (select count(*) from comunidad.entrantes e where e.whatsapp = v.whatsapp and not e.procesado)::int as sin_responder
      from comunidad.conversaciones v
      left join comunidad.contactos c on c.whatsapp = v.whatsapp
      left join lateral (
        select texto, en, de from (
          select texto, recibido_en as en, 'contacto' as de from comunidad.entrantes where whatsapp = v.whatsapp
          union all
          select texto, enviado_en, coalesce(autor, 'agente') from comunidad.mensajes
           where whatsapp = v.whatsapp and canal = 'whatsapp' and texto is not null
        ) x order by en desc nulls last limit 1) u on true
     order by v.pausado desc, coalesce(u.en, v.actualizado_en) desc
     limit 300`;
}

async function chat(whatsapp: string) {
  return await sql`
    select * from (
      select 'contacto' as autor, texto, recibido_en as en, null as estado, null as plantilla
        from comunidad.entrantes where whatsapp = ${whatsapp}
      union all
      select coalesce(autor, 'agente'), coalesce(texto, '[Plantilla: ' || plantilla || ']'), coalesce(enviado_en, enviar_en), estado, plantilla
        from comunidad.mensajes where whatsapp = ${whatsapp} and canal = 'whatsapp'
    ) x order by en limit 500`;
}

async function enviarChat(whatsapp: string, texto: string) {
  const [v] = await sql`select v.conversacion_id, (select max(recibido_en) from comunidad.entrantes e where e.whatsapp = v.whatsapp) as ultimo
                          from comunidad.conversaciones v where v.whatsapp = ${whatsapp}`;
  if (!v?.conversacion_id) return { ok: false, error: 'Esta conversación todavía no está conectada con WhatsApp.' };
  if (!v.ultimo || Date.now() - +new Date(v.ultimo) > 24 * 3600_000) {
    return { ok: false, error: 'Pasaron más de 24 horas desde su último mensaje: WhatsApp solo permite escribirle con una plantilla aprobada.' };
  }
  if (!Deno.env.get('ZERNIO_API_KEY')) return { ok: false, error: 'Falta conectar Zernio (secretos).' };
  const r = await fetch(`https://zernio.com/api/v1/inbox/conversations/${encodeURIComponent(v.conversacion_id)}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${Deno.env.get('ZERNIO_API_KEY')}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ accountId: Deno.env.get('ZERNIO_ACCOUNT_ID'), message: texto }),
    signal: AbortSignal.timeout(20_000),
  });
  const cuerpo = await r.text();
  let id: string | null = null;
  try { const j = JSON.parse(cuerpo); id = j?.id ?? j?.messageId ?? j?.data?.id ?? null; } catch { /* sin json */ }
  // Si contestas tú, el agente se pausa en ese chat y lo pendiente queda atendido.
  await sql`update comunidad.conversaciones set pausado = true, actualizado_en = now() where whatsapp = ${whatsapp}`;
  await sql`update comunidad.entrantes set procesado = true where whatsapp = ${whatsapp} and not procesado`;
  await sql`insert into comunidad.mensajes (contacto_id, whatsapp, canal, categoria_supuesta, ventana_supuesta, costo_supuesto_usd, proveedor_id, estado, error, enviado_en, texto, autor)
            values ((select id from comunidad.contactos where whatsapp = ${whatsapp}), ${whatsapp}, 'whatsapp', 'service', 'servicio', 0.0085,
                    ${id}, ${r.ok ? 'enviado' : 'fallido'}, ${r.ok ? null : cuerpo.slice(0, 300)}, now(), ${texto}, 'persona')`;
  return r.ok ? { ok: true } : { ok: false, error: `Zernio respondió ${r.status}` };
}

// Seguimiento de envíos: por plantilla/canal (programados, enviados, entregados, leídos, fallidos, respondieron) y bitácora.
async function mensajes() {
  const [porTipo, bitacora] = await Promise.all([
    sql`select coalesce(m.plantilla, case when m.autor = 'persona' then 'respuesta_equipo' else 'respuesta_agente' end) as tipo, m.canal,
               count(*) filter (where m.estado = 'pendiente')::int as programados,
               count(*) filter (where m.estado in ('enviado', 'entregado', 'leido'))::int as enviados,
               count(*) filter (where m.estado in ('entregado', 'leido'))::int as entregados,
               count(*) filter (where m.estado = 'leido')::int as leidos,
               count(*) filter (where m.estado = 'fallido')::int as fallidos,
               count(*) filter (where m.plantilla is not null and m.canal = 'whatsapp' and exists (
                 select 1 from comunidad.entrantes e where e.whatsapp = m.whatsapp and e.recibido_en between m.enviado_en and m.enviado_en + interval '24 hours'))::int as respondieron
          from comunidad.mensajes m group by 1, 2 order by 1, 2`,
    sql`select m.id, m.canal, m.plantilla, m.autor, m.estado, m.error, coalesce(m.enviado_en, m.enviar_en) as en, m.whatsapp, c.nombre
          from comunidad.mensajes m left join comunidad.contactos c on c.id = m.contacto_id
         order by coalesce(m.enviado_en, m.enviar_en) desc nulls last limit 150`,
  ]);
  return { porTipo, bitacora };
}

// Anuncios de Meta (comunidad.anuncios, los llena id-meta) cruzados con los registros por ad_id.
async function anuncios() {
  const [lista, origen] = await Promise.all([
    sql`select a.ad_id, a.nombre, a.conjunto, a.campana, a.estado, a.miniatura, a.gasto::float as gasto, a.impresiones, a.clics, a.moneda, a.actualizado_en,
               coalesce(x.registros, 0)::int as registros, coalesce(x.calificados, 0)::int as calificados
          from comunidad.anuncios a
          left join (select r.utm->>'ad_id' as ad_id, count(*) as registros, count(*) filter (where c.calificado) as calificados
                       from comunidad.registros r join comunidad.contactos c on c.id = r.contacto_id
                      where r.utm ? 'ad_id' group by 1) x on x.ad_id = a.ad_id
         order by a.gasto desc`,
    sql`select case when r.utm ? 'ad_id' then 'anuncio' when r.fuente = 'whatsapp' then 'whatsapp_directo' else coalesce(nullif(r.utm->>'utm_source', ''), 'directo') end as origen,
               count(*)::int as registros, count(*) filter (where c.calificado)::int as calificados
          from comunidad.registros r join comunidad.contactos c on c.id = r.contacto_id group by 1 order by 2 desc`,
  ]);
  return { anuncios: lista, origen };
}

// Mensajes de la semana (id-envios los manda): adelanto, foto/video de cada paso y cómo va cada paso.
async function secuencia(fecha: string) {
  const [s] = await sql`select id, inicio, adelanto, material, media from comunidad.sesiones where fecha = ${fecha}::date`;
  const [a] = await sql`select valor from comunidad.ajustes where clave = 'secuencia_activa'`;
  if (!s) return { activa: a?.valor === 'si', sesion: null, pasos: [] };
  const pasos = await sql`
    select m.plantilla as paso, count(*)::int as total,
           count(*) filter (where m.estado in ('enviado', 'entregado', 'leido'))::int as enviados,
           count(*) filter (where m.estado in ('entregado', 'leido'))::int as entregados,
           count(*) filter (where m.estado = 'leido')::int as leidos,
           count(*) filter (where m.estado = 'omitido')::int as omitidos,
           count(*) filter (where m.estado = 'fallido')::int as fallidos,
           count(*) filter (where m.estado in ('pendiente', 'enviando'))::int as pendientes
      from comunidad.mensajes m where m.sesion_id = ${s.id} and m.canal = 'whatsapp' and m.autor = 'sistema' and m.plantilla is not null
     group by 1`;
  // Botones de la secuencia: "Ahí estaré", "Sí, lo quiero" (material) y "Sí, avísame".
  const botones = Object.fromEntries((await sql`select tipo, count(distinct contacto_id)::int as n from comunidad.eventos
      where sesion_id = ${s.id} and tipo in ('confirmo_asistencia', 'aparto_material', 'pidio_aviso') group by 1`).map((x) => [x.tipo, x.n]));
  return { activa: a?.valor === 'si', sesion: { inicio: s.inicio, adelanto: s.adelanto, material: s.material, media: s.media ?? {} }, pasos, botones };
}

// Llave de servicio para Storage: las llaves nuevas (sb_secret_…) solo valen en `apikey`; las JWT viejas, también como Bearer.
function servicio(): Record<string, string> {
  const k = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  return { apikey: k, ...(k.startsWith('ey') ? { Authorization: `Bearer ${k}` } : {}) };
}

// URL firmada para subir directo al almacenamiento (el archivo no pasa por esta función). WhatsApp: foto ≤ 5 MB, video MP4 ≤ 16 MB.
async function subidaMedia(fecha: string, cual: string, tipo: string, tamano: number) {
  const video = tipo === 'video/mp4' || tipo === 'video/quicktime';
  if (!['image/jpeg', 'image/png'].includes(tipo) && !video) return { ok: false, error: 'Sube una foto JPG o PNG, o un video MP4.' };
  if (tamano > (video ? 16 : 5) * 1024 * 1024) return { ok: false, error: video ? 'El video pesa más de 16 MB: grábalo más corto o en menor calidad.' : 'La foto pesa más de 5 MB.' };
  const ruta = `${fecha}/${cual}-${aleatorio(6)}.${video ? 'mp4' : tipo === 'image/png' ? 'png' : 'jpg'}`;
  const base = Deno.env.get('SUPABASE_URL');
  const r = await fetch(`${base}/storage/v1/object/upload/sign/id-media/${ruta}`, {
    method: 'POST', headers: { ...servicio(), 'Content-Type': 'application/json' }, body: '{}',
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.url) return { ok: false, error: 'No se pudo preparar la subida.' };
  return { ok: true, subir: `${base}/storage/v1${j.url}`, publica: `${base}/storage/v1/object/public/id-media/${ruta}`, contentType: video ? 'video/mp4' : tipo };
}

// Sandbox del agente (wa-agente con { prueba }): mismo agente, sin WhatsApp y sin registrar a nadie.
async function probarAgente(prueba: Record<string, unknown>) {
  const [s] = await sql`select decrypted_secret as v from vault.decrypted_secrets where name = 'id_cron'`;
  const r = await fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/wa-agente`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'x-cron-secret': s.v }, body: JSON.stringify({ prueba }),
  });
  return await r.json().catch(() => ({ ok: false, error: 'wa-agente' }));
}

// ---------------------------------------------------------------------------
// "Asistió calificado" → Meta, por el contenedor de servidor (Stape, etiqueta "FB - Asistió calificado").
// Cuenta: registrado en la clase, calificado, sin baja y con 30 minutos o más en Meet. Se envía solo desde el botón del panel,
// una vez por persona y clase (comunidad.eventos, tipo 'asistio_calificado'). Stape responde 200 al recibirlo; Meta se revisa aparte.

const MINUTOS_META = 30;
const STAPE = 'https://srv.inmobiliariosdigitales.com/data';

async function asistentesMeta(fecha: string) {
  const filas = await sql`
    select c.id, c.nombre, c.correo, c.whatsapp, c.pais, a.entrada, a.minutos, a.sesion_id, r.creado_en as registro_en,
           coalesce(r.utm->>'fbclid', c.fbclid) as fbclid,
           not exists (select 1 from comunidad.meet_participantes p where p.sesion_id = a.sesion_id and p.contacto_id = a.contacto_id
                        and p.coincidencia is distinct from 'exacta' and p.coincidencia is distinct from 'manual') as identificado,
           (select e.enviado_meta_en from comunidad.eventos e where e.contacto_id = c.id and e.sesion_id = a.sesion_id
              and e.tipo = 'asistio_calificado' and e.enviado_meta_en is not null limit 1) as enviado_en
      from comunidad.asistencias a
      join comunidad.sesiones s on s.id = a.sesion_id
      join comunidad.contactos c on c.id = a.contacto_id
      join comunidad.registros r on r.contacto_id = c.id and r.sesion_id = a.sesion_id
     where s.fecha = ${fecha}::date and c.calificado and c.baja_en is null and a.minutos >= ${MINUTOS_META}
     order by a.minutos desc`;
  const [x] = await sql`select count(*)::int as n from comunidad.meet_participantes p join comunidad.sesiones s on s.id = p.sesion_id
                         where s.fecha = ${fecha}::date and p.contacto_id is null and p.coincidencia is null and p.minutos >= ${MINUTOS_META}`;
  return { filas, sin_identificar: x.n };
}

async function mandarStape(c: any, eventId: string, hora: number, prueba?: string) {
  const [nombre, ...resto] = String(c.nombre ?? '').trim().toLowerCase().split(/\s+/);
  const meta_user: Record<string, string> = { external_id: String(c.id) };
  if (c.correo) meta_user.em = String(c.correo).trim().toLowerCase();
  if (c.whatsapp) meta_user.ph = String(c.whatsapp).replace(/\D/g, '');
  if (nombre) meta_user.fn = nombre;
  if (resto.length) meta_user.ln = resto.join(' ');
  if (/^m[eé]xico/i.test(String(c.pais ?? ''))) meta_user.country = 'mx';
  if (c.fbclid) meta_user.fbc = `fb.1.${new Date(c.registro_en).getTime()}.${c.fbclid}`;
  const r = await fetch(STAPE, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ event_name: 'AsistioCalificado', event_id: eventId, event_time: hora, meta_user, ...(prueba ? { test_event_code: prueba } : {}) }),
    signal: AbortSignal.timeout(15000),
  });
  return r.ok;
}

async function enviarAsistentesMeta(fecha: string, admin: string) {
  const { filas } = await asistentesMeta(fecha);
  let enviados = 0, errores = 0;
  for (const c of filas.filter((f) => f.identificado && !f.enviado_en)) {
    const hora = Math.floor(new Date(c.entrada).getTime() / 1000);
    if (hora < Date.now() / 1000 - 7 * 86400) { errores++; continue; } // Meta no acepta eventos de más de 7 días
    const eventId = `asistio-${c.sesion_id}-${c.id}`; // fijo: si se repite, Meta lo descarta
    if (!(await mandarStape(c, eventId, hora).catch(() => false))) { errores++; continue; }
    await sql`insert into comunidad.eventos (contacto_id, sesion_id, tipo, event_id, datos, enviado_meta_en)
              values (${c.id}, ${c.sesion_id}, 'asistio_calificado', ${eventId}, ${sql.json({ minutos: c.minutos, por: admin })}, now())`;
    enviados++;
  }
  return { ok: errores === 0, enviados, errores };
}

// Llama a id-asistencia (importa de Meet y consolida en asistencias).
async function asistencia(cuerpo: Record<string, unknown>) {
  const [s] = await sql`select decrypted_secret as v from vault.decrypted_secrets where name = 'id_cron'`;
  const r = await fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/id-asistencia`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'x-cron-secret': s.v }, body: JSON.stringify(cuerpo),
  });
  return await r.json().catch(() => ({ ok: false, error: 'id-asistencia' }));
}

// ---------------------------------------------------------------------------

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'método' }, 405);
  let b: any = {};
  try { b = await req.json(); } catch { return json({ error: 'json' }, 400); }
  const email = String(b.email ?? '').trim().toLowerCase();

  try {
    if (b.accion === 'pedir_codigo') { await pedirCodigo(email); return json({ ok: true }); }
    if (b.accion === 'verificar') {
      const token = await verificar(email, String(b.codigo ?? '').replace(/\D/g, ''));
      return token ? json({ ok: true, token, email }) : json({ ok: false, error: 'codigo' }, 401);
    }

    const admin = await sesionValida(req);
    if (!admin) return json({ error: 'sesion' }, 401);

    switch (b.accion) {
      case 'resumen': return json({ ok: true, admin, ...(await resumen()) });
      case 'registros': return json({ ok: true, filas: await registros(b.fecha ?? null) });
      case 'guardar_meet': {
        const url = String(b.meet_url ?? '').trim();
        if (url && !/^https:\/\/meet\.google\.com\/[a-z0-9-]+$/i.test(url)) return json({ ok: false, error: 'El enlace debe ser de meet.google.com' }, 400);
        if (b.fecha) {
          const [s] = await sql`select comunidad.asegura_sesion(${b.fecha}::date, ${b.slug ?? null}, ${b.titulo ?? null}) as id`;
          await sql`update comunidad.sesiones set meet_url = ${url || null} where id = ${s.id}`;
        } else {
          await sql`insert into comunidad.ajustes (clave, valor) values ('meet_url', ${url || null})
                    on conflict (clave) do update set valor = excluded.valor, actualizado_en = now()`;
        }
        return json({ ok: true });
      }
      // "Sesión finalizada": importa la asistencia de Meet y programa el "Gracias por asistir" (WhatsApp y correo)
      // para quien entró a la clase (clic en su enlace o minutos en Meet). Lo manda id-envios en el siguiente minuto.
      case 'finalizar_sesion': {
        const [s] = await sql`select id, fecha, finalizada_en from comunidad.sesiones where fecha = ${b.fecha}::date`;
        if (!s) return json({ ok: false, error: 'No hay sesión para esa fecha.' }, 404);
        if (s.finalizada_en) return json({ ok: false, error: 'Esta sesión ya se marcó como finalizada.' }, 409);
        const imp = await asistencia({ fecha: b.fecha, forzar: true }).catch(() => null);
        await sql`update comunidad.sesiones set finalizada_en = now() where id = ${s.id}`;
        const wa = await sql`
          insert into comunidad.mensajes (contacto_id, sesion_id, whatsapp, canal, plantilla, categoria_supuesta, ventana_supuesta, costo_supuesto_usd, estado, enviar_en, autor)
          select c.id, ${s.id}, c.whatsapp, 'whatsapp', 'gracias', 'marketing', 'plantilla', 0.0397, 'pendiente', now(), 'sistema'
            from comunidad.contactos c where c.id in (select a.contacto_id from comunidad.asistencias a where a.sesion_id = ${s.id} and (a.clic_en is not null or coalesce(a.minutos, 0) > 0)) and c.whatsapp is not null and c.baja_en is null
             and not exists (select 1 from comunidad.mensajes m where m.contacto_id = c.id and m.sesion_id = ${s.id} and m.plantilla = 'gracias' and m.canal = 'whatsapp')
          returning id`;
        const em = await sql`
          insert into comunidad.mensajes (contacto_id, sesion_id, canal, plantilla, estado, enviar_en, autor)
          select c.id, ${s.id}, 'email', 'gracias', 'pendiente', now(), 'sistema'
            from comunidad.contactos c where c.id in (select a.contacto_id from comunidad.asistencias a where a.sesion_id = ${s.id} and (a.clic_en is not null or coalesce(a.minutos, 0) > 0)) and c.correo is not null and c.baja_en is null
             and not exists (select 1 from comunidad.mensajes m where m.contacto_id = c.id and m.sesion_id = ${s.id} and m.plantilla = 'gracias' and m.canal = 'email')
          returning id`;
        return json({ ok: true, whatsapp: wa.length, correo: em.length, asistencia: imp?.ok ?? null });
      }
      // Compra de la comunidad: da de alta al miembro, le manda la bienvenida y lo saca del seguimiento de venta.
      case 'marcar_compra': {
        const PLANES: Record<string, { plan: string; precio: number; bonos: boolean }> = {
          anual_clase_bonos: { plan: 'anual_clase', precio: 299, bonos: true }, anual_clase: { plan: 'anual_clase', precio: 299, bonos: false },
          anual: { plan: 'anual', precio: 499, bonos: false }, mensual: { plan: 'mensual', precio: 49, bonos: false },
        };
        const p = PLANES[b.plan];
        const [c] = await sql`select id, nombre, whatsapp, correo from comunidad.contactos where id::text = ${String(b.contacto_id)}`;
        if (!p || !c) return json({ ok: false, error: 'Falta la persona o el plan.' }, 400);
        const aj = Object.fromEntries((await sql`select clave, valor from comunidad.ajustes where clave in ('comunidad_acceso_url', 'comunidad_bonos_url')`).map((a) => [a.clave, a.valor]));
        if (!aj.comunidad_acceso_url) return json({ ok: false, error: 'Falta el enlace de acceso a la comunidad (ajuste comunidad_acceso_url).' }, 409);
        if (p.bonos && !aj.comunidad_bonos_url) return json({ ok: false, error: 'Falta el enlace de los bonos (ajuste comunidad_bonos_url).' }, 409);
        const [ya] = await sql`select estado from comunidad.miembros where contacto_id = ${c.id}`;
        if (ya?.estado === 'activo') return json({ ok: false, error: 'Ya es miembro.' }, 409);
        await sql`insert into comunidad.miembros (contacto_id, plan, precio_usd, bonos, clase_fecha, registro)
                  values (${c.id}, ${p.plan}, ${p.precio}, ${p.bonos}, ${b.fecha ?? null}::date, ${admin})
                  on conflict (contacto_id) do update set plan = excluded.plan, precio_usd = excluded.precio_usd, bonos = excluded.bonos,
                    clase_fecha = excluded.clase_fecha, registro = excluded.registro, estado = 'activo', entro_en = now(), baja_en = null`;
        for (const canal of ['whatsapp', 'email']) {
          if (canal === 'whatsapp' ? !c.whatsapp : !c.correo) continue;
          const wa = canal === 'whatsapp';
          await sql`insert into comunidad.mensajes (contacto_id, whatsapp, canal, plantilla, categoria_supuesta, ventana_supuesta, costo_supuesto_usd, estado, enviar_en, autor)
                    values (${c.id}, ${wa ? c.whatsapp : null}, ${canal}, 'bienvenida_miembro', ${wa ? 'utility' : null}, ${wa ? 'plantilla' : null}, ${wa ? 0.0085 : null}, 'pendiente', now(), 'sistema')`;
        }
        return json({ ok: true });
      }
      case 'baja_miembro': {
        const r = await sql`update comunidad.miembros set estado = 'baja', baja_en = now() where contacto_id::text = ${String(b.contacto_id)} and estado = 'activo' returning contacto_id`;
        return json({ ok: r.length > 0, error: r.length ? undefined : 'No estaba activo.' });
      }
      case 'activar_invitacion': {
        const [s] = await sql`select comunidad.asegura_sesion(${b.fecha}::date, ${b.slug ?? null}, ${b.titulo ?? null}) as id`;
        const [r] = await sql`update comunidad.sesiones set invitacion_activada_en = coalesce(invitacion_activada_en, now()) where id = ${s.id} returning invitacion_activada_en`;
        await sql`insert into comunidad.eventos (sesion_id, tipo, datos) values (${s.id}, 'invitacion_activada', ${sql.json({ por: admin })})`;
        return json({ ok: true, activada_en: r.invitacion_activada_en });
      }
      case 'crear_salas': {
        const [s] = await sql`select decrypted_secret as v from vault.decrypted_secrets where name = 'id_cron'`;
        const r = await fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/id-salas`, {
          method: 'POST', headers: { 'Content-Type': 'application/json', 'x-cron-secret': s.v }, body: JSON.stringify(b.fecha ? { fecha: b.fecha } : {}),
        });
        return json(await r.json().catch(() => ({ ok: false, error: 'id-salas' })));
      }
      case 'importar_asistencia': return json(await asistencia({ fecha: b.fecha, forzar: true }));
      case 'participantes': {
        const [s] = await sql`select id from comunidad.sesiones where fecha = ${b.fecha}::date`;
        if (!s) return json({ ok: true, participantes: [], registrados: [] });
        const [participantes, registrados] = await Promise.all([
          sql`select p.id, p.nombre, p.tipo, p.entrada, p.salida, p.minutos, p.en_invitacion, p.contacto_id, p.coincidencia, c.nombre as contacto
                from comunidad.meet_participantes p left join comunidad.contactos c on c.id = p.contacto_id
               where p.sesion_id = ${s.id} order by p.coincidencia is not distinct from 'anfitrion', p.contacto_id is not null, p.minutos desc nulls last`,
          sql`select c.id, c.nombre, c.whatsapp from comunidad.registros r join comunidad.contactos c on c.id = r.contacto_id
               where r.sesion_id = ${s.id} order by c.nombre`,
        ]);
        return json({ ok: true, participantes, registrados });
      }
      case 'vincular': {
        // contacto_id null = "no es ningún registrado" (queda fijo y no se vuelve a emparejar solo).
        const [p] = await sql`update comunidad.meet_participantes set contacto_id = ${b.contacto_id || null}, coincidencia = 'manual', actualizado_en = now()
                               where id = ${b.id} returning (select fecha from comunidad.sesiones where id = sesion_id) as fecha`;
        if (!p) return json({ ok: false, error: 'participante' }, 404);
        return json(await asistencia({ fecha: String(p.fecha instanceof Date ? p.fecha.toISOString() : p.fecha).slice(0, 10), forzar: true }));
      }
      case 'asistentes_meta': {
        const { filas, sin_identificar } = await asistentesMeta(String(b.fecha));
        return json({ ok: true, minimo: MINUTOS_META, sin_identificar,
          filas: filas.map((f) => ({ nombre: f.nombre, minutos: f.minutos, identificado: f.identificado, enviado_en: f.enviado_en })) });
      }
      case 'enviar_asistentes_meta': return json(await enviarAsistentesMeta(String(b.fecha), admin));
      case 'secuencia': return json({ ok: true, ...(await secuencia(String(b.fecha))) });
      case 'guardar_adelanto': {
        // Adelanto (viernes) y material (lunes): van a mitad de frase, sin punto final.
        const limpio = (x: unknown) => String(x ?? '').trim().replace(/\s+/g, ' ').replace(/[.\s]+$/, '').slice(0, 300) || null;
        await sql`update comunidad.sesiones set adelanto = ${limpio(b.adelanto)}, material = ${limpio(b.material)} where fecha = ${b.fecha}::date`;
        return json({ ok: true });
      }
      case 'subida_media': {
        if (!['adelanto', 'manana', 'hora'].includes(b.cual)) return json({ ok: false, error: 'cual' }, 400);
        return json(await subidaMedia(String(b.fecha), b.cual, String(b.tipo ?? ''), Number(b.tamano ?? 0)));
      }
      case 'guardar_media': {
        if (!['adelanto', 'manana', 'hora'].includes(b.cual)) return json({ ok: false, error: 'cual' }, 400);
        const url = String(b.url ?? '');
        if (url && !url.startsWith(`${Deno.env.get('SUPABASE_URL')}/storage/v1/object/public/id-media/`)) return json({ ok: false, error: 'url' }, 400);
        const valor = url ? { url, tipo: b.tipo === 'video' ? 'video' : 'image', subido_en: new Date().toISOString(), por: admin } : null;
        await sql`update comunidad.sesiones set media = case when ${valor === null} then media - ${b.cual}::text
                    else jsonb_set(media, array[${b.cual}::text], ${sql.json(valor ?? {})}) end where fecha = ${b.fecha}::date`;
        return json({ ok: true });
      }
      case 'anuncios': return json({ ok: true, ...(await anuncios()) });
      case 'sincronizar_anuncios': {
        const [s] = await sql`select decrypted_secret as v from vault.decrypted_secrets where name = 'id_cron'`;
        const r = await fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/id-meta`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-cron-secret': s.v }, body: '{}' });
        return json(await r.json().catch(() => ({ ok: false, error: 'id-meta' })));
      }
      case 'chats': return json({ ok: true, chats: await chats() });
      case 'chat': return json({ ok: true, mensajes: await chat(String(b.whatsapp ?? '')) });
      case 'chat_enviar': {
        const texto = String(b.texto ?? '').trim().slice(0, 4000);
        if (!texto) return json({ ok: false, error: 'Escribe un mensaje.' }, 400);
        return json(await enviarChat(String(b.whatsapp ?? ''), texto));
      }
      case 'pausar_chat': {
        await sql`update comunidad.conversaciones set pausado = true, actualizado_en = now() where whatsapp = ${b.whatsapp}`;
        return json({ ok: true });
      }
      case 'mensajes': return json({ ok: true, ...(await mensajes()) });
      case 'probar_agente': {
        const texto = String(b.texto ?? '').trim().slice(0, 2000);
        if (!texto) return json({ ok: false, error: 'Escribe un mensaje.' }, 400);
        return json(await probarAgente({ id: b.id || undefined, texto, persona: b.persona }));
      }
      case 'notas_agente': return json({ ok: true, notas: await sql`select * from comunidad.agente_notas order by activa desc, id desc limit 200` });
      case 'nota_agente': {
        const comentario = String(b.comentario ?? '').trim().slice(0, 1000);
        if (!comentario) return json({ ok: false, error: 'Escribe el comentario.' }, 400);
        const origen = ['prueba', 'real', 'general'].includes(b.origen) ? b.origen : 'general';
        await sql`insert into comunidad.agente_notas (origen, whatsapp, prueba_id, pregunta, respuesta, comentario)
                  values (${origen}, ${b.whatsapp ?? null}, ${b.prueba_id ?? null}, ${String(b.pregunta ?? '').slice(0, 2000) || null},
                          ${String(b.respuesta ?? '').slice(0, 4000) || null}, ${comentario})`;
        return json({ ok: true });
      }
      case 'nota_activa': {
        await sql`update comunidad.agente_notas set activa = ${b.activa === true} where id = ${b.id}`;
        return json({ ok: true });
      }
      case 'reanudar_chat': {
        await sql`update comunidad.conversaciones set pausado = false, actualizado_en = now() where whatsapp = ${b.whatsapp}`;
        return json({ ok: true });
      }
      case 'guardar_factura': {
        const monto = Number(b.monto_usd);
        if (!/^\d{4}-\d{2}$/.test(b.mes ?? '') || !['meta', 'zernio', 'resend', 'anthropic'].includes(b.proveedor) || !(monto >= 0)) return json({ ok: false, error: 'datos' }, 400);
        await sql`insert into comunidad.facturas (mes, proveedor, monto_usd, notas) values (${b.mes + '-01'}::date, ${b.proveedor}, ${monto}, ${b.notas ?? null})`;
        return json({ ok: true });
      }
      case 'salir': {
        const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
        await sql`delete from comunidad.admin_sesiones where token_hash = ${await sha256(token)}`;
        return json({ ok: true });
      }
    }
    return json({ error: 'accion' }, 400);
  } catch (e) {
    console.error('[id-panel]', (e as Error).message);
    return json({ error: 'interno' }, 500);
  }
});
