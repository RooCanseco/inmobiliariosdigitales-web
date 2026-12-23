// Imágenes con la persona de Rodrigo (Supabase Edge Function, Deno), pestaña "Imágenes" del panel.
//
// Fotos de referencia en el bucket privado `id-persona`; se mandan a KIE (Nano Banana Pro) como URLs firmadas de 2 h.
// Cada imagen generada queda en comunidad.imagenes y su archivo en el bucket público `id-media/generadas/` (KIE borra los
// suyos a los 14 días; los mensajes de WhatsApp necesitan una URL pública).
// El panel consulta `imagenes` cada pocos segundos mientras hay alguna generándose; esa consulta revisa en KIE las pendientes.
//
// Acceso: mismo token de sesión del panel (comunidad.admin_sesiones) o x-cron-secret. Secretos: KIE_API_KEY.

import postgres from 'npm:postgres@3';

const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, { prepare: false, max: 2 });
const KIE = 'https://api.kie.ai/api/v1';
const MODELO = 'nano-banana-pro';
const BASE = Deno.env.get('SUPABASE_URL')!;
// Llave de servicio para Storage: las llaves nuevas (sb_secret_…) solo valen en `apikey`; las JWT viejas, también como Bearer.
const LLAVE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const SERVICIO: Record<string, string> = { apikey: LLAVE, ...(LLAVE.startsWith('ey') ? { Authorization: `Bearer ${LLAVE}` } : {}) };
const FORMATOS = ['4:5', '9:16', '1:1'];
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, content-type, apikey, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const kie = { Authorization: `Bearer ${Deno.env.get('KIE_API_KEY')}`, 'Content-Type': 'application/json' };

// La descripción la escribe el equipo en español; esto fija la identidad y el estilo.
const IDENTIDAD = 'The man in the reference photos is the main subject: keep his exact identity (same face, facial hair, glasses, hairline and skin tone).';
const ESTILO = 'Photorealistic documentary-style photo, natural light, full-frame camera, 35mm lens, shallow depth of field, real skin texture. If a phone or laptop appears, its screen faces away from the camera. No text, no logos, no watermarks.';

async function sha256(s: string) {
  const b = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
  return [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
}
async function sesionValida(req: Request) {
  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!token || token.length < 32) return null;
  const [s] = await sql`select email from comunidad.admin_sesiones where token_hash = ${await sha256(token)} and expira_en > now()`;
  return s?.email ?? null;
}
const aleatorio = (n: number) => [...crypto.getRandomValues(new Uint8Array(n))].map((x) => x.toString(16).padStart(2, '0')).join('');

// ---------------------------------------------------------------------------
// Fotos de referencia (bucket privado id-persona)

async function listaPersona() {
  const r = await fetch(`${BASE}/storage/v1/object/list/id-persona`, {
    method: 'POST', headers: { ...SERVICIO, 'Content-Type': 'application/json' },
    body: JSON.stringify({ prefix: 'persona', limit: 50, sortBy: { column: 'created_at', order: 'asc' } }),
  });
  const archivos = ((await r.json().catch(() => [])) as any[]).filter((f) => f.id && /\.(jpe?g|png|webp)$/i.test(f.name));
  if (!archivos.length) return [];
  const rutas = archivos.map((f) => `persona/${f.name}`);
  const s = await fetch(`${BASE}/storage/v1/object/sign/id-persona`, {
    method: 'POST', headers: { ...SERVICIO, 'Content-Type': 'application/json' }, body: JSON.stringify({ expiresIn: 7200, paths: rutas }),
  });
  const firmadas = (await s.json().catch(() => [])) as any[];
  return rutas.map((ruta, i) => ({ ruta, url: firmadas[i]?.signedURL ? `${BASE}/storage/v1${firmadas[i].signedURL}` : null }));
}

async function subidaPersona(tipo: string, tamano: number) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(tipo)) return { ok: false, error: 'Sube fotos JPG, PNG o WebP.' };
  if (tamano > 15 * 1024 * 1024) return { ok: false, error: 'La foto pesa más de 15 MB.' };
  if ((await listaPersona()).length >= 8) return { ok: false, error: 'Ya hay 8 fotos (el máximo que usa el modelo). Quita alguna antes de subir otra.' };
  const ruta = `persona/${Date.now()}-${aleatorio(4)}.${tipo === 'image/png' ? 'png' : tipo === 'image/webp' ? 'webp' : 'jpg'}`;
  const r = await fetch(`${BASE}/storage/v1/object/upload/sign/id-persona/${ruta}`, { method: 'POST', headers: { ...SERVICIO, 'Content-Type': 'application/json' }, body: '{}' });
  const j = await r.json().catch(() => ({}));
  return j.url ? { ok: true, subir: `${BASE}/storage/v1${j.url}`, contentType: tipo } : { ok: false, error: 'No se pudo preparar la subida.' };
}

// ---------------------------------------------------------------------------
// Generación (KIE)

// `conPersona` = false: escena sin Rodrigo (gente genérica), sin fotos de referencia.
async function generar(descripcion: string, formatos: string[], admin: string, conPersona = true) {
  if (!Deno.env.get('KIE_API_KEY')) return { ok: false, error: 'Falta la llave de KIE en los secretos de Supabase (KIE_API_KEY).' };
  const refs = conPersona ? (await listaPersona()).map((f) => f.url).filter(Boolean).slice(0, 8) : [];
  if (conPersona && !refs.length) return { ok: false, error: 'Primero sube tus fotos de referencia (o desmarca "Conmigo").' };
  const prompt = `${descripcion.trim()}\n\n${conPersona ? `${IDENTIDAD} ` : ''}${ESTILO}`;
  const creadas = [];
  for (const formato of formatos.filter((f) => FORMATOS.includes(f))) {
    const r = await fetch(`${KIE}/jobs/createTask`, {
      method: 'POST', headers: kie,
      body: JSON.stringify({ model: MODELO, input: { prompt, image_input: refs, aspect_ratio: formato, resolution: '2K', output_format: 'jpg' } }),
    });
    const j = await r.json().catch(() => ({}));
    const ok = j.code === 200 && j.data?.taskId;
    const [fila] = await sql`insert into comunidad.imagenes (descripcion, formato, estado, task_id, error, creado_por, con_persona)
      values (${descripcion.trim()}, ${formato}, ${ok ? 'generando' : 'fallida'}, ${j.data?.taskId ?? null}, ${ok ? null : String(j.msg ?? r.status)}, ${admin}, ${conPersona}) returning id, estado, error`;
    creadas.push(fila);
  }
  return { ok: creadas.some((c) => c.estado === 'generando'), creadas, error: creadas.find((c) => c.error)?.error };
}

// Revisa en KIE las que siguen generándose; al terminar guarda el archivo en id-media/generadas/.
async function revisarPendientes() {
  const pend = await sql`select id, task_id from comunidad.imagenes where estado = 'generando' and task_id is not null and creado_en > now() - interval '1 hour'`;
  await sql`update comunidad.imagenes set estado = 'fallida', error = 'Se tardó más de una hora' where estado = 'generando' and creado_en <= now() - interval '1 hour'`;
  for (const p of pend) {
    const e = await (await fetch(`${KIE}/jobs/recordInfo?taskId=${p.task_id}`, { headers: kie })).json().catch(() => ({}));
    const d = e.data ?? {};
    if (d.state === 'fail') {
      await sql`update comunidad.imagenes set estado = 'fallida', error = ${String(d.failMsg || d.failCode || 'KIE no pudo generarla').slice(0, 300)} where id = ${p.id}`;
    } else if (d.state === 'success') {
      const url = (JSON.parse(d.resultJson || '{}').resultUrls ?? [])[0];
      const img = url ? await fetch(url).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null) : null;
      if (!img) { await sql`update comunidad.imagenes set estado = 'fallida', error = 'No se pudo descargar el resultado' where id = ${p.id}`; continue; }
      const ruta = `generadas/${p.id}.jpg`;
      const up = await fetch(`${BASE}/storage/v1/object/id-media/${ruta}`, { method: 'POST', headers: { ...SERVICIO, 'Content-Type': 'image/jpeg', 'x-upsert': 'true' }, body: img });
      if (!up.ok) { await sql`update comunidad.imagenes set estado = 'fallida', error = ${`No se pudo guardar la imagen (${up.status}: ${(await up.text()).slice(0, 160)})`} where id = ${p.id}`; continue; }
      await sql`update comunidad.imagenes set estado = 'lista', url = ${`${BASE}/storage/v1/object/public/id-media/${ruta}`}, lista_en = now() where id = ${p.id}`;
    }
  }
}

// ---------------------------------------------------------------------------

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'método' }, 405);
  let b: any = {};
  try { b = await req.json(); } catch { return json({ error: 'json' }, 400); }
  try {
    // Acceso interno (pruebas, otras funciones): x-cron-secret = Vault `id_cron`.
    const [c] = req.headers.get('x-cron-secret') ? await sql`select decrypted_secret as v from vault.decrypted_secrets where name = 'id_cron'` : [];
    const admin = c?.v && req.headers.get('x-cron-secret') === c.v ? 'sistema' : await sesionValida(req);
    if (!admin) return json({ error: 'sesion' }, 401);
    switch (b.accion) {
      case 'creditos': {
        const r = await fetch(`${KIE}/chat/credit`, { headers: kie });
        const j = await r.json().catch(() => ({}));
        return json({ ok: j.code === 200, creditos: j.data ?? null, error: j.code === 200 ? null : j.msg ?? r.status });
      }
      case 'persona': return json({ ok: true, fotos: await listaPersona() });
      case 'subida_persona': return json(await subidaPersona(String(b.tipo ?? ''), Number(b.tamano ?? 0)));
      case 'quitar_persona': {
        if (!/^persona\/[\w.-]+$/.test(String(b.ruta ?? ''))) return json({ ok: false, error: 'ruta' }, 400);
        await fetch(`${BASE}/storage/v1/object/id-persona`, { method: 'DELETE', headers: { ...SERVICIO, 'Content-Type': 'application/json' }, body: JSON.stringify({ prefixes: [b.ruta] }) });
        return json({ ok: true });
      }
      case 'escenas': return json({ ok: true, escenas: await sql`select id, nombre, descripcion from comunidad.escenas order by orden, id` });
      case 'guardar_escena': {
        const nombre = String(b.nombre ?? '').trim().slice(0, 80), descripcion = String(b.descripcion ?? '').trim().slice(0, 1500);
        if (!nombre || !descripcion) return json({ ok: false, error: 'Ponle nombre y descripción.' }, 400);
        const [e] = b.id
          ? await sql`update comunidad.escenas set nombre = ${nombre}, descripcion = ${descripcion} where id = ${b.id} returning id`
          : await sql`insert into comunidad.escenas (nombre, descripcion, orden) values (${nombre}, ${descripcion}, (select coalesce(max(orden), 0) + 1 from comunidad.escenas)) returning id`;
        return json({ ok: true, id: e?.id });
      }
      case 'borrar_escena': { await sql`delete from comunidad.escenas where id = ${b.id}`; return json({ ok: true }); }
      case 'generar': {
        const descripcion = String(b.descripcion ?? '').trim().slice(0, 1500);
        if (descripcion.length < 10) return json({ ok: false, error: 'Describe la escena (qué estás haciendo y dónde).' }, 400);
        return json(await generar(descripcion, Array.isArray(b.formatos) ? b.formatos : ['4:5'], admin, b.con_persona !== false));
      }
      case 'imagenes': {
        await revisarPendientes();
        return json({ ok: true, imagenes: await sql`select id, descripcion, formato, estado, url, error, con_persona, creado_en from comunidad.imagenes order by creado_en desc limit 60` });
      }
      case 'borrar_imagen': {
        const [i] = await sql`delete from comunidad.imagenes where id = ${b.id} returning url`;
        if (i?.url) await fetch(`${BASE}/storage/v1/object/id-media`, { method: 'DELETE', headers: { ...SERVICIO, 'Content-Type': 'application/json' }, body: JSON.stringify({ prefixes: [`generadas/${b.id}.jpg`] }) });
        return json({ ok: true });
      }
      // Usarla como foto de un mensaje de la semana (viernes 10 am, lunes 8 pm o martes 6 pm).
      case 'usar_imagen': {
        if (!['adelanto', 'manana', 'hora'].includes(b.cual)) return json({ ok: false, error: 'cual' }, 400);
        const [i] = await sql`select url from comunidad.imagenes where id = ${b.id} and estado = 'lista'`;
        if (!i) return json({ ok: false, error: 'La imagen no está lista.' }, 400);
        const valor = { url: i.url, tipo: 'image', subido_en: new Date().toISOString(), por: admin, imagen_id: b.id };
        const r = await sql`update comunidad.sesiones set media = jsonb_set(media, array[${b.cual}::text], ${sql.json(valor)}) where fecha = ${b.fecha}::date returning id`;
        return json(r.length ? { ok: true } : { ok: false, error: 'Esa clase todavía no está en la base.' });
      }
    }
    return json({ error: 'accion' }, 400);
  } catch (e) {
    console.error('[id-imagenes]', (e as Error).message);
    return json({ error: 'interno' }, 500);
  }
});
