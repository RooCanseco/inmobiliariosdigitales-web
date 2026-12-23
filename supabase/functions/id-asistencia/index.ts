// Importa la asistencia real de cada clase desde la API de Google Meet y la empareja con los registrados.
//
// - Lee conferenceRecords → participants → participantSessions de la sala de la clase (sesiones.google_space).
// - Guarda a cada persona en comunidad.meet_participantes (nombre en Meet, entrada, salida, minutos reales).
// - Empareja por nombre con quienes se registraron o dieron clic a su enlace personal; los que no se pueden
//   emparejar quedan "sin identificar" y se vinculan a mano desde el panel (coincidencia = 'manual' se respeta).
// - Llena comunidad.asistencias (entrada, salida, minutos, presente_en_invitacion) y el evento 'asistencia'.
//
// Se invoca por pg_cron (martes 9 pm y 11 pm, miércoles 9 am CDMX) o desde el panel; exige x-cron-secret = Vault `id_cron`.
// Body opcional: { fecha: 'AAAA-MM-DD', forzar: true } (forzar = importar aunque la clase no haya terminado).
// Secreto GOOGLE_SA_KEY; permiso delegado meetings.space.readonly.

import postgres from 'npm:postgres@3';

const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, { prepare: false, max: 2 });
const MEET = 'https://meet.googleapis.com/v2';

const b64url = (b: Uint8Array | string) =>
  btoa(typeof b === 'string' ? unescape(encodeURIComponent(b)) : String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

async function tokenGoogle(sujeto: string) {
  const sa = JSON.parse(Deno.env.get('GOOGLE_SA_KEY') ?? '{}');
  if (!sa.private_key || !sa.client_email) throw new Error('Falta GOOGLE_SA_KEY');
  const der = Uint8Array.from(atob(sa.private_key.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '')), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const ahora = Math.floor(Date.now() / 1000);
  const encabezado = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const cuerpo = b64url(JSON.stringify({ iss: sa.client_email, sub: sujeto, scope: 'https://www.googleapis.com/auth/meetings.space.readonly', aud: 'https://oauth2.googleapis.com/token', iat: ahora, exp: ahora + 3600 }));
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

// Recorre todas las páginas de un listado de la API de Meet.
async function todo(token: string, ruta: string, campo: string) {
  const items: any[] = [];
  let pagina = '';
  do {
    const r = await fetch(`${MEET}/${ruta}${ruta.includes('?') ? '&' : '?'}pageSize=250${pagina ? `&pageToken=${pagina}` : ''}`, { headers: { Authorization: `Bearer ${token}` } });
    const j = await r.json();
    if (!r.ok) throw new Error(`meet ${ruta.split('?')[0]}: ${j.error?.message ?? r.status}`);
    items.push(...(j[campo] ?? []));
    pagina = j.nextPageToken ?? '';
  } while (pagina);
  return items;
}

// "José Luis Pérez-García" → ['jose', 'luis', 'perez', 'garcia']
const tokens = (s: string | null) =>
  (s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-zñ ]+/g, ' ').split(/\s+/).filter((t) => t.length > 1);

// Coincidencia por nombre: 'exacta' si son las mismas palabras; 'parcial' si comparten el primer nombre y
// todas las palabras del nombre más corto están en el más largo (p. ej. "Juan Pérez" ↔ "Juan Carlos Pérez López").
function compara(meet: string[], contacto: string[]): 'exacta' | 'parcial' | null {
  if (!meet.length || !contacto.length) return null;
  if (meet.join(' ') === contacto.join(' ')) return 'exacta';
  if (meet[0] !== contacto[0]) return null;
  const [corto, largo] = meet.length <= contacto.length ? [meet, contacto] : [contacto, meet];
  if (corto.length < 2) return null; // solo el primer nombre no basta
  return corto.every((t) => largo.includes(t)) ? 'parcial' : null;
}

function empareja(nombre: string | null, candidatos: { id: string; t: string[]; clic: boolean }[]) {
  const m = tokens(nombre);
  for (const nivel of ['exacta', 'parcial'] as const) {
    let hits = candidatos.filter((c) => compara(m, c.t) === nivel);
    if (hits.length > 1) hits = hits.filter((c) => c.clic); // desempata quien dio clic a su enlace
    if (hits.length === 1) return { id: hits[0].id, nivel };
  }
  // Se registró solo con su nombre ("Rodrigo") y en Meet aparece completo ("Rodrigo Canseco"): vale solo si
  // dio clic a su enlace personal y es el único así con ese nombre.
  const solos = candidatos.filter((c) => c.t.length === 1 && c.t[0] === m[0]);
  if (solos.length === 1 && solos[0].clic) return { id: solos[0].id, nivel: 'parcial' as const };
  return null;
}

async function importar(token: string, ses: any, anfitriones: string[][]) {
  const filtro = encodeURIComponent(`space.name = "${ses.google_space}"`);
  const conferencias = await todo(token, `conferenceRecords?filter=${filtro}`, 'conferenceRecords');
  if (!conferencias.length) return { personas: 0, identificadas: 0, nota: 'sin conferencias todavía' };

  const inv = ses.invitacion_activada_en ? new Date(ses.invitacion_activada_en).getTime() : null;
  const personas: any[] = [];
  for (const conf of conferencias) {
    const participantes = await todo(token, `${conf.name}/participants`, 'participants');
    // Sesiones de cada participante (entradas y salidas), de 8 en 8.
    for (let i = 0; i < participantes.length; i += 8) {
      await Promise.all(participantes.slice(i, i + 8).map(async (p) => {
        const tramos = (await todo(token, `${p.name}/participantSessions`, 'participantSessions'))
          .map((s) => [new Date(s.startTime).getTime(), new Date(s.endTime ?? Date.now()).getTime()] as const);
        const u = p.signedinUser ?? p.anonymousUser ?? p.phoneUser ?? {};
        personas.push({
          participante: p.name,
          tipo: p.signedinUser ? 'google' : p.anonymousUser ? 'anonimo' : 'telefono',
          nombre: u.displayName ?? null,
          usuario_google: p.signedinUser?.user ?? null,
          entrada: p.earliestStartTime ?? null,
          salida: p.latestEndTime ?? null,
          minutos: Math.round(tramos.reduce((m, [a, b]) => m + Math.max(0, b - a), 0) / 60000),
          en_invitacion: inv != null && tramos.some(([a, b]) => a <= inv && inv <= b),
        });
      }));
    }
  }

  // Candidatos: registrados a esta clase o con clic en su enlace personal.
  const candidatos = (await sql`
      select c.id, c.nombre, bool_or(a.clic_en is not null) as clic
        from comunidad.contactos c
        left join comunidad.registros r on r.contacto_id = c.id and r.sesion_id = ${ses.id}
        left join comunidad.asistencias a on a.contacto_id = c.id and a.sesion_id = ${ses.id}
       where r.id is not null or a.id is not null
       group by c.id, c.nombre`).map((c: any) => ({ id: c.id, t: tokens(c.nombre), clic: !!c.clic }));
  const manuales = new Map((await sql`
      select participante, contacto_id from comunidad.meet_participantes where sesion_id = ${ses.id} and coincidencia = 'manual'`)
    .map((m: any) => [m.participante, m.contacto_id]));

  for (const p of personas) {
    if (manuales.has(p.participante)) { p.contacto_id = manuales.get(p.participante); p.coincidencia = 'manual'; continue; }
    if (anfitriones.some((a) => compara(tokens(p.nombre), a) === 'exacta')) { p.contacto_id = null; p.coincidencia = 'anfitrion'; continue; }
    const e = empareja(p.nombre, candidatos);
    p.contacto_id = e?.id ?? null;
    p.coincidencia = e?.nivel ?? null;
  }

  await sql.begin(async (tx) => {
    for (const p of personas) {
      await tx`insert into comunidad.meet_participantes
                 (sesion_id, participante, tipo, nombre, usuario_google, entrada, salida, minutos, en_invitacion, contacto_id, coincidencia)
               values (${ses.id}, ${p.participante}, ${p.tipo}, ${p.nombre}, ${p.usuario_google}, ${p.entrada}, ${p.salida}, ${p.minutos},
                       ${p.en_invitacion}, ${p.contacto_id}, ${p.coincidencia})
               on conflict (participante) do update set nombre = excluded.nombre, entrada = excluded.entrada, salida = excluded.salida,
                 minutos = excluded.minutos, en_invitacion = excluded.en_invitacion, contacto_id = excluded.contacto_id,
                 coincidencia = excluded.coincidencia, actualizado_en = now()`;
    }
    await consolidar(tx, ses.id);
  });

  const identificadas = personas.filter((p) => p.contacto_id).length;
  return { personas: personas.filter((p) => p.coincidencia !== 'anfitrion').length, identificadas, sin_identificar: personas.filter((p) => !p.contacto_id && p.coincidencia !== 'anfitrion').length };
}

// Pasa lo de meet_participantes a asistencias (una fila por contacto) y registra el evento 'asistencia'.
async function consolidar(tx: any, sesionId: string) {
  await tx`
    with agg as (
      select contacto_id, min(entrada) as entrada, max(salida) as salida, sum(minutos)::int as minutos,
             bool_or(en_invitacion) as en_invitacion, (array_agg(nombre order by minutos desc))[1] as nombre
        from comunidad.meet_participantes
       where sesion_id = ${sesionId} and contacto_id is not null
       group by contacto_id)
    insert into comunidad.asistencias (contacto_id, sesion_id, entrada, salida, minutos, presente_en_invitacion, nombre_meet, fuente)
    select contacto_id, ${sesionId}, entrada, salida, minutos, en_invitacion, nombre, 'meet' from agg
    on conflict (contacto_id, sesion_id) do update set entrada = excluded.entrada, salida = excluded.salida, minutos = excluded.minutos,
      presente_en_invitacion = excluded.presente_en_invitacion, nombre_meet = excluded.nombre_meet,
      fuente = case when comunidad.asistencias.clic_en is not null then 'enlace_meet' else 'meet' end`;
  // Si un vínculo se deshizo, limpia los datos de Meet de esa asistencia.
  await tx`
    update comunidad.asistencias a set entrada = null, salida = null, minutos = null, presente_en_invitacion = null, nombre_meet = null,
           fuente = case when a.clic_en is not null then 'enlace' else a.fuente end
     where a.sesion_id = ${sesionId} and a.minutos is not null
       and not exists (select 1 from comunidad.meet_participantes p where p.sesion_id = a.sesion_id and p.contacto_id = a.contacto_id)`;
  await tx`
    insert into comunidad.eventos (contacto_id, sesion_id, tipo, datos)
    select a.contacto_id, a.sesion_id, 'asistencia', jsonb_build_object('minutos', a.minutos, 'en_invitacion', a.presente_en_invitacion)
      from comunidad.asistencias a
     where a.sesion_id = ${sesionId} and a.minutos is not null
       and not exists (select 1 from comunidad.eventos e where e.contacto_id = a.contacto_id and e.sesion_id = a.sesion_id and e.tipo = 'asistencia')`;
}

Deno.serve(async (req) => {
  const [s] = await sql`select decrypted_secret as v from vault.decrypted_secrets where name = 'id_cron'`;
  if (!s?.v || req.headers.get('x-cron-secret') !== s.v) return new Response('no', { status: 401 });
  const body = await req.json().catch(() => ({}));
  const solo: string | null = body.fecha ?? null;
  const forzar = solo != null && body.forzar === true;

  const ajustes = Object.fromEntries((await sql`select clave, valor from comunidad.ajustes where clave in ('organizador_meet', 'anfitrion_nombres')`).map((a: any) => [a.clave, a.valor]));
  const organizador = ajustes.organizador_meet ?? 'rodrigo@canseco.mx';
  const anfitriones = String(ajustes.anfitrion_nombres ?? '').split(',').map((n) => tokens(n)).filter((t) => t.length);

  // Clases ya terminadas con sala propia: la indicada, o las de los últimos 3 días.
  const sesiones = await sql`
    select id, fecha, google_space, invitacion_activada_en from comunidad.sesiones
     where google_space is not null and (${forzar}::boolean or fin < now() - interval '5 minutes')
       and (${solo}::date is not null and fecha = ${solo}::date or ${solo}::date is null and fin > now() - interval '3 days')
     order by fecha`;

  const resultados: unknown[] = [];
  let token: string | null = null;
  for (const ses of sesiones) {
    const fecha = String(ses.fecha instanceof Date ? ses.fecha.toISOString() : ses.fecha).slice(0, 10);
    try {
      token ??= await tokenGoogle(organizador);
      const r = await importar(token, ses, anfitriones);
      await sql`update comunidad.sesiones set asistencia_importada_en = now(), asistencia_error = null where id = ${ses.id}`;
      resultados.push({ fecha, ...r });
    } catch (e) {
      await sql`update comunidad.sesiones set asistencia_error = ${(e as Error).message} where id = ${ses.id}`;
      resultados.push({ fecha, error: (e as Error).message });
    }
  }
  return Response.json({ ok: true, resultados });
});
