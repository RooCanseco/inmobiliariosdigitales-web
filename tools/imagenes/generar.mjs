// Genera fotos de Rodrigo en distintas escenas con KIE (modelo Nano Banana Pro) usando sus fotos de referencia.
//
// Uso:   node tools/imagenes/generar.mjs <escena> [--formato 4:5] [--resolucion 2K]
//        node tools/imagenes/generar.mjs --lista
// Lee:   tools/imagenes/.env (KIE_API_KEY), tools/imagenes/persona/*.jpg|png (referencias), tools/imagenes/escenas.json
// Deja:  tools/imagenes/salida/<escena>-<formato>.jpg  (KIE borra sus archivos a los 14 días: aquí quedan guardados)
//
// Las fotos de referencia se suben a KIE en cada corrida (las borra a las 24 h); nunca van al repositorio.

import { readFileSync, readdirSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, dirname, extname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = dirname(fileURLToPath(import.meta.url));
const API = 'https://api.kie.ai/api/v1';
const SUBIDA = 'https://kieai.redpandaai.co/api/file-stream-upload';
const MODELO = 'nano-banana-pro';

function llave() {
  const env = join(AQUI, '.env');
  const linea = existsSync(env) ? readFileSync(env, 'utf8').split('\n').find((l) => l.startsWith('KIE_API_KEY=')) : null;
  const k = (process.env.KIE_API_KEY || linea?.slice('KIE_API_KEY='.length) || '').trim();
  if (!k) throw new Error('Falta KIE_API_KEY: cópiala en tools/imagenes/.env (ver .env.example).');
  return k;
}

const args = process.argv.slice(2);
const opcion = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const config = JSON.parse(readFileSync(join(AQUI, 'escenas.json'), 'utf8'));

if (!args[0] || args[0] === '--lista') {
  console.log('Escenas disponibles:\n' + Object.entries(config.escenas).map(([k, e]) => `  ${k.padEnd(18)} ${e.uso}`).join('\n'));
  process.exit(0);
}

const nombre = args[0];
const escena = config.escenas[nombre];
if (!escena) throw new Error(`No existe la escena "${nombre}". Usa --lista.`);
const formatos = opcion('--formato') ? [opcion('--formato')] : escena.formatos;
const resolucion = opcion('--resolucion', '2K');

const KEY = llave();
const cab = { Authorization: `Bearer ${KEY}` };

async function subirReferencias() {
  const dir = join(AQUI, 'persona');
  const fotos = readdirSync(dir).filter((f) => /\.(jpe?g|png|webp)$/i.test(f)).slice(0, 8);
  if (!fotos.length) throw new Error('No hay fotos en tools/imagenes/persona (ver LEEME.md).');
  const urls = [];
  for (const f of fotos) {
    const form = new FormData();
    const tipo = extname(f).toLowerCase() === '.png' ? 'image/png' : extname(f).toLowerCase() === '.webp' ? 'image/webp' : 'image/jpeg';
    form.append('file', new Blob([readFileSync(join(dir, f))], { type: tipo }), basename(f));
    form.append('uploadPath', 'inmobiliarios-digitales/persona');
    form.append('fileName', basename(f));
    const r = await fetch(SUBIDA, { method: 'POST', headers: cab, body: form });
    const j = await r.json().catch(() => ({}));
    if (j.code !== 200 || !j.data?.downloadUrl) throw new Error(`No se pudo subir ${f}: ${j.msg ?? r.status}`);
    urls.push(j.data.downloadUrl);
  }
  console.log(`Referencias subidas: ${urls.length}`);
  return urls;
}

async function generar(refs, formato) {
  const prompt = `${escena.prompt} Keep the exact identity of the man in the reference photos: same face, facial hair, glasses, hairline and skin tone. ${config.estilo}`;
  const r = await fetch(`${API}/jobs/createTask`, {
    method: 'POST', headers: { ...cab, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: MODELO, input: { prompt, image_input: refs, aspect_ratio: formato, resolution: resolucion, output_format: 'jpg' } }),
  });
  const j = await r.json().catch(() => ({}));
  if (j.code !== 200 || !j.data?.taskId) throw new Error(`KIE no aceptó la tarea: ${j.msg ?? r.status}`);
  const id = j.data.taskId;
  process.stdout.write(`${formato}: generando (tarea ${id})`);
  for (let i = 0; i < 90; i++) {
    await new Promise((s) => setTimeout(s, 4000));
    const e = await (await fetch(`${API}/jobs/recordInfo?taskId=${id}`, { headers: cab })).json().catch(() => ({}));
    const d = e.data ?? {};
    if (d.state === 'success') {
      const url = (JSON.parse(d.resultJson || '{}').resultUrls ?? [])[0];
      const img = Buffer.from(await (await fetch(url)).arrayBuffer());
      mkdirSync(join(AQUI, 'salida'), { recursive: true });
      const salida = join(AQUI, 'salida', `${nombre}-${formato.replace(':', 'x')}.jpg`);
      writeFileSync(salida, img);
      console.log(`\n${formato}: listo → ${salida}`);
      return;
    }
    if (d.state === 'fail') throw new Error(`\n${formato}: falló (${d.failMsg || d.failCode || 'sin detalle'})`);
    process.stdout.write('.');
  }
  throw new Error(`\n${formato}: se tardó más de 6 minutos; revisa https://kie.ai/logs`);
}

const refs = await subirReferencias();
for (const f of formatos) await generar(refs, f);
