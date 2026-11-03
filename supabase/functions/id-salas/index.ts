// Crea la sala de Google Meet de cada clase próxima y la agenda en el Calendar del organizador.
//
// - Sala: API de Meet (spaces.create) con acceso ABIERTO (nadie toca para entrar), solo el anfitrión presenta,
//   reporte de asistencia y grabación automática (requieren Business Plus; si no, se reintenta sin ellos).
// - Evento: Google Calendar del organizador (ajuste `organizador_meet`), con el enlace de la sala.
// - Guarda el enlace en comunidad.sesiones.meet_url → los enlaces personales /clase?t= redirigen ahí.
//
// Autenticación con Google: cuenta de servicio con delegación de dominio (secreto GOOGLE_SA_KEY = JSON completo).
// Permisos delegados: calendar.events, meetings.space.created, meetings.space.readonly.
// Se invoca por pg_cron (diario 9 am CDMX) o desde el panel; exige x-cron-secret = Vault `id_cron`.
// Si la clase ya tiene sala y evento, sincroniza el título y la descripción del evento con el tema actual del sitio.

import postgres from 'npm:postgres@3';

const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, { prepare: false, max: 2 });
const SITIO = 'https://inmobiliariosdigitales.com';
const SCOPES = [
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/meetings.space.created',
].join(' ');

const b64url = (b: Uint8Array | string) =>
  btoa(typeof b === 'string' ? unescape(encodeURIComponent(b)) : String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

async function tokenGoogle(sujeto: string) {
  const sa = JSON.parse(Deno.env.get('GOOGLE_SA_KEY') ?? '{}');
  if (!sa.private_key || !sa.client_email) throw new Error('Falta GOOGLE_SA_KEY');
  const der = Uint8Array.from(atob(sa.private_key.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '')), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const ahora = Math.floor(Date.now() / 1000);
  const encabezado = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const cuerpo = b64url(JSON.stringify({ iss: sa.client_email, sub: sujeto, scope: SCOPES, aud: 'https://oauth2.googleapis.com/token', iat: ahora, exp: ahora + 3600 }));
  const firma = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(`${encabezado}.${cuerpo}`)));
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${encabezado}.${cuerpo}.${b64url(firma)}` }),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(`token_google: ${j.error ?? r.status} ${j.error_description ?? ''}`.trim());
  return j.access_token as string;
}

// Sin `existente` crea una sala nueva; con `existente` (spaces/…) le aplica la configuración sin cambiar el enlace.
async function crearSala(token: string, existente?: string) {
  // La máscara de actualización exige cada campo hoja (config.moderationRestrictions.presentRestriction, …).
  const hojas = (o: Record<string, unknown>, pre: string): string[] =>
    Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? hojas(v as Record<string, unknown>, `${pre}${k}.`) : [`${pre}${k}`]));
  const intentar = (config: Record<string, unknown>) =>
    fetch(existente ? `https://meet.googleapis.com/v2/${existente}?updateMask=${hojas(config, 'config.').join(',')}` : 'https://meet.googleapis.com/v2/spaces', {
      method: existente ? 'PATCH' : 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ config }),
    });
  // Configuración completa; si la edición de Workspace no admite algo (p. ej. grabación), se reintenta lo esencial.
  const completa = {
    accessType: 'OPEN',
    entryPointAccess: 'ALL',
    moderation: 'ON',
    // Entran como participantes (con cámara). El micrófono se bloquea en la sesión: Controles del anfitrión →
    // desactivar "Activar su micrófono" antes de que entre la gente (la API de Meet no tiene ese ajuste).
    moderationRestrictions: { presentRestriction: 'HOSTS_ONLY', chatRestriction: 'NO_RESTRICTION', reactionRestriction: 'NO_RESTRICTION', defaultJoinAsViewerType: 'OFF' },
    attendanceReportGenerationType: 'GENERATE_REPORT',
    artifactConfig: { recordingConfig: { autoRecordingGeneration: 'ON' } },
  };
  const errores: string[] = [];
  const probar = async (config: Record<string, unknown>, n: string) => {
    const r = await intentar(config);
    if (!r.ok) errores.push(`${n}: ${(await r.clone().json().catch(() => ({})))?.error?.message ?? r.status}`);
    return r;
  };
  let r = await probar(completa, 'completa');
  let nota = 'completa (controles del anfitrión, solo anfitrión presenta, asistencia, grabación)';
  const { attendanceReportGenerationType, ...sinAsistencia } = completa;
  if (!r.ok) { r = await probar(sinAsistencia, 'sin asistencia'); nota = 'controles del anfitrión y grabación, sin reporte de asistencia'; }
  if (!r.ok) { const { artifactConfig, ...basica } = sinAsistencia; r = await probar(basica, 'sin grabación'); nota = 'controles del anfitrión, sin asistencia ni grabación'; }
  if (!r.ok) { r = await probar({ accessType: 'OPEN', entryPointAccess: 'ALL' }, 'sin moderación'); nota = 'sin controles del anfitrión'; }
  if (!r.ok) { r = await probar({ accessType: 'OPEN' }, 'solo abierto'); nota = 'solo acceso abierto'; }
  const j = await r.json();
  if (!r.ok) throw new Error(`meet: ${errores.join(' | ')}`);
  return { name: j.name as string, uri: j.meetingUri as string, nota: errores.length ? `${nota} — ${errores.join(' | ')}` : nota };
}

const datosEvento = (c: any, uri: string) => ({
  summary: `Clase en vivo · Inmobiliarios Digitales: ${c.titulo}`,
  description: `Sala: ${uri}\n\nPágina de la clase: ${SITIO}/clases/${c.slug}\n\nLos registrados entran con su enlace personal (inmobiliariosdigitales.com/clase?t=…), que redirige a esta sala y deja registro de asistencia.`,
  source: { title: 'Inmobiliarios Digitales', url: `${SITIO}/clases/${c.slug}` },
});

// Mantiene el evento al día si el tema de la clase cambia (p. ej. al reprogramar temas).
async function actualizarEvento(token: string, organizador: string, eventoId: string, c: any, uri: string) {
  const r = await fetch(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(organizador)}/events/${encodeURIComponent(eventoId)}`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(datosEvento(c, uri)),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(`calendar: ${j.error?.message ?? r.status}`);
  return j.summary as string;
}

async function crearEvento(token: string, organizador: string, c: any, uri: string) {
  const inicio = new Date(c.inicio), fin = new Date(inicio.getTime() + 75 * 60000);
  const r = await fetch(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(organizador)}/events`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...datosEvento(c, uri),
      location: uri,
      start: { dateTime: inicio.toISOString(), timeZone: 'America/Mexico_City' },
      end: { dateTime: fin.toISOString(), timeZone: 'America/Mexico_City' },
      reminders: { useDefault: false, overrides: [{ method: 'popup', minutes: 30 }, { method: 'popup', minutes: 10 }] },
    }),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(`calendar: ${j.error?.message ?? r.status}`);
  return j.id as string;
}

Deno.serve(async (req) => {
  const [s] = await sql`select decrypted_secret as v from vault.decrypted_secrets where name = 'id_cron'`;
  if (!s?.v || req.headers.get('x-cron-secret') !== s.v) return new Response('no', { status: 401 });
  const body = await req.json().catch(() => ({}));
  const solo: string | null = body.fecha ?? null;
  const reconfigurar = body.reconfigurar === true;

  const [org] = await sql`select valor from comunidad.ajustes where clave = 'organizador_meet'`;
  const organizador = org?.valor ?? 'rodrigo@canseco.mx';
  // `pasada` de clases.json se calcula al publicar el sitio y se queda viejo: la vigencia se calcula aquí con la fecha
  // de hoy en CDMX (por eso la clase del 29-oct-2026 se quedó sin sala: tomaba siempre las del 15 y el 22).
  const hoy = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Mexico_City' });
  const clases = ((await (await fetch(`${SITIO}/clases.json`)).json()).clases as any[])
    .filter((c) => c.fecha >= hoy && (!solo || c.fecha === solo))
    .slice(0, solo ? 1 : 2);

  const resultados: unknown[] = [];
  let token: string | null = null;
  for (const c of clases) {
    // Primero asegura la fila (insert) y luego la lee: en una sola consulta la fila nueva no es visible.
    const [{ id }] = await sql`select comunidad.asegura_sesion(${c.fecha}::date, ${c.slug}, ${c.titulo}) as id`;
    const [ses] = await sql`select id, meet_url, google_space, google_event_id from comunidad.sesiones where id = ${id}`;
    if (ses.google_space && ses.meet_url) {
      if (!reconfigurar) {
        let evento: string | null = null;
        if (ses.google_event_id) {
          try { token ??= await tokenGoogle(organizador); evento = await actualizarEvento(token, organizador, ses.google_event_id, c, ses.meet_url); }
          catch (e) { evento = `error: ${(e as Error).message}`; }
        }
        resultados.push({ fecha: c.fecha, estado: 'ya_tenia', meet_url: ses.meet_url, evento });
        continue;
      }
      try {
        token ??= await tokenGoogle(organizador);
        const sala = await crearSala(token, ses.google_space);
        resultados.push({ fecha: c.fecha, estado: 'reconfigurada', meet_url: ses.meet_url, config: sala.nota });
      } catch (e) { resultados.push({ fecha: c.fecha, estado: 'error', error: (e as Error).message }); }
      continue;
    }
    try {
      token ??= await tokenGoogle(organizador);
      const sala = await crearSala(token);
      let eventoId: string | null = null, avisoCal: string | null = null;
      try { eventoId = await crearEvento(token, organizador, c, sala.uri); } catch (e) { avisoCal = (e as Error).message; }
      await sql`update comunidad.sesiones set meet_url = ${sala.uri}, google_space = ${sala.name}, google_event_id = ${eventoId},
                sala_creada_en = now(), sala_error = ${avisoCal} where id = ${ses.id}`;
      resultados.push({ fecha: c.fecha, estado: 'creada', meet_url: sala.uri, config: sala.nota, calendario: eventoId ? 'ok' : avisoCal });
    } catch (e) {
      await sql`update comunidad.sesiones set sala_error = ${(e as Error).message} where id = ${ses.id}`;
      resultados.push({ fecha: c.fecha, estado: 'error', error: (e as Error).message });
    }
  }
  return Response.json({ ok: true, organizador, resultados });
});
