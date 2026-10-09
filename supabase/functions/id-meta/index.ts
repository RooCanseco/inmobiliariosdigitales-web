// Anuncios de Meta (Supabase Edge Function, Deno): trae gasto, impresiones y clics por anuncio (de por vida) de las
// campañas de la comunidad y los guarda en comunidad.anuncios; el panel los cruza con los registros por `ad_id`.
//
// Solo campañas cuyo nombre contenga el ajuste `meta_filtro_campana` y anuncios creados desde `meta_desde` (la cuenta tiene
// campañas viejas y de otros proyectos).
// pg_cron cada 2 h y botón "Actualizar" del panel. Exige x-cron-secret = Vault `id_cron`. Secreto: META_ADS_TOKEN (ads_read).
// Nunca devuelve ni guarda URLs de paginación de Meta: llevan el token.

import postgres from 'npm:postgres@3';

const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, { prepare: false, max: 2 });
const GRAPH = 'https://graph.facebook.com/v23.0';

async function todo(ruta: string, params: Record<string, string>) {
  const filas: any[] = [];
  let after = '';
  for (let i = 0; i < 20; i++) {
    const q = new URLSearchParams({ ...params, limit: '200', access_token: Deno.env.get('META_ADS_TOKEN')! });
    if (after) q.set('after', after);
    const r = await fetch(`${GRAPH}/${ruta}?${q}`, { signal: AbortSignal.timeout(30_000) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(`meta ${r.status}: ${j?.error?.message ?? 'error'}`.slice(0, 300));
    filas.push(...(j.data ?? []));
    after = j.paging?.next ? j.paging?.cursors?.after ?? '' : '';
    if (!after) break;
  }
  return filas;
}

Deno.serve(async (req) => {
  const [s] = await sql`select decrypted_secret as v from vault.decrypted_secrets where name = 'id_cron'`;
  if (!s?.v || req.headers.get('x-cron-secret') !== s.v) return new Response('no', { status: 401 });
  // Conjunto de datos de WhatsApp en Zernio (para conversiones de anuncios de clic a WhatsApp): { "zernio_dataset": true }.
  const b = await req.json().catch(() => ({}));
  if (b.zernio_dataset) {
    const r = await fetch('https://zernio.com/api/v1/whatsapp/dataset', {
      method: 'POST',
      headers: { Authorization: `Bearer ${Deno.env.get('ZERNIO_API_KEY')}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ accountId: Deno.env.get('ZERNIO_ACCOUNT_ID') }),
      signal: AbortSignal.timeout(30_000),
    });
    return Response.json({ status: r.status, respuesta: await r.json().catch(() => null) });
  }
  if (!Deno.env.get('META_ADS_TOKEN')) return Response.json({ ok: false, error: 'Falta META_ADS_TOKEN' });
  const aj = Object.fromEntries((await sql`select clave, valor from comunidad.ajustes where clave in ('meta_cuenta', 'meta_filtro_campana', 'meta_desde')`).map((a) => [a.clave, a.valor]));
  const cuenta = aj.meta_cuenta || 'act_186230979';
  const filtro = JSON.stringify([{ field: 'campaign.name', operator: 'CONTAIN', value: aj.meta_filtro_campana || 'Inmobiliarios' }]);
  try {
    const [ads, insights] = await Promise.all([
      todo(`${cuenta}/ads`, { fields: 'id,name,created_time,effective_status,adset{id,name},campaign{id,name},creative{thumbnail_url}', filtering: filtro }),
      todo(`${cuenta}/insights`, { level: 'ad', date_preset: 'maximum', fields: 'ad_id,spend,impressions,clicks', filtering: filtro }),
    ]);
    const m = new Map(insights.map((x) => [x.ad_id, x]));
    const desde = aj.meta_desde ? new Date(aj.meta_desde + 'T00:00:00-06:00') : null;
    for (const a of ads.filter((x) => !desde || new Date(x.created_time) >= desde)) {
      const i = m.get(a.id) ?? {};
      await sql`insert into comunidad.anuncios (ad_id, nombre, conjunto, conjunto_id, campana, campana_id, estado, miniatura, gasto, impresiones, clics, actualizado_en)
        values (${a.id}, ${a.name}, ${a.adset?.name ?? null}, ${a.adset?.id ?? null}, ${a.campaign?.name ?? null}, ${a.campaign?.id ?? null},
                ${a.effective_status}, ${a.creative?.thumbnail_url ?? null}, ${Number(i.spend ?? 0)}, ${Number(i.impressions ?? 0)}, ${Number(i.clicks ?? 0)}, now())
        on conflict (ad_id) do update set nombre = excluded.nombre, conjunto = excluded.conjunto, conjunto_id = excluded.conjunto_id,
          campana = excluded.campana, campana_id = excluded.campana_id, estado = excluded.estado, miniatura = excluded.miniatura,
          gasto = excluded.gasto, impresiones = excluded.impresiones, clics = excluded.clics, actualizado_en = now(), sincronizado_error = null`;
    }
    return Response.json({ ok: true, anuncios: ads.filter((x) => !desde || new Date(x.created_time) >= desde).length });
  } catch (e) {
    return Response.json({ ok: false, error: (e as Error).message });
  }
});
