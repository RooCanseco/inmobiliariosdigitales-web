// Arma los anuncios: inserta las fotos en la plantilla, genera la página de revisión y exporta cada creativo a PNG.
//
// Uso:   node tools/imagenes/componer.mjs [docs/anuncios/anuncios-clase-15.tpl.html]
// En la plantilla:
//   __FOTO__            → foto fija de Rodrigo (src/assets/speaker.jpg)
//   __IMG:<escena>__    → foto generada con generar.mjs (tools/imagenes/salida/<escena>-4x5.jpg; en 9:16 usa -9x16 si existe)
//   <!--ad:nombre--> … <!--/ad-->  marca cada creativo que se exporta
// Deja:  docs/anuncios/<nombre de la plantilla sin .tpl>.html (página de revisión; se publica como artifact)
//        docs/anuncios/png/<creativo>-<landing|whatsapp>-4x5.png y -9x16.png (1080 × 1350 y 1080 × 1920, listos para Meta).
//        La versión WhatsApp cambia el botón de la imagen a "Escríbenos".
// Requiere Google Chrome instalado (se usa en modo headless) y sips (macOS) para reducir fotos.

import { readFileSync, writeFileSync, existsSync, mkdirSync, mkdtempSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = resolve(AQUI, '../..');
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const plantilla = resolve(RAIZ, process.argv[2] ?? 'docs/anuncios/anuncios-clase-15.tpl.html');
const tmp = mkdtempSync(join(tmpdir(), 'anuncios-'));

// Foto a data URI, reducida para que la página pese poco (en el PNG final se ve igual a 1080 px).
function dataUri(ruta, ancho = 1080) {
  const salida = join(tmp, `${Math.random().toString(36).slice(2)}.jpg`);
  execFileSync('sips', ['-Z', String(ancho), '-s', 'format', 'jpeg', '-s', 'formatOptions', '75', ruta, '--out', salida], { stdio: 'ignore' });
  return `data:image/jpeg;base64,${readFileSync(salida).toString('base64')}`;
}

let html = readFileSync(plantilla, 'utf8');
const foto = dataUri(join(RAIZ, 'src/assets/speaker.jpg'));
const escenas = (formato) => (_, escena) => {
  const preferida = join(AQUI, 'salida', `${escena}-${formato}.jpg`);
  const base = join(AQUI, 'salida', `${escena}-4x5.jpg`);
  const ruta = existsSync(preferida) ? preferida : base;
  if (!existsSync(ruta)) throw new Error(`Falta la imagen de la escena "${escena}": corre node tools/imagenes/generar.mjs ${escena}`);
  return dataUri(ruta);
};
const conFotos = (h, formato) => h.replaceAll('__FOTO__', foto).replace(/__IMG:([\w-]+)__/g, escenas(formato));

// 1) Página de revisión.
const pagina = plantilla.replace(/\.tpl\.html$/, '.html');
writeFileSync(pagina, conFotos(html, '4x5'));
console.log(`Página de revisión → ${pagina}`);

// 2) PNG de cada creativo en 4:5 y 9:16.
const css = html.match(/<style>([\s\S]*?)<\/style>/)[1];
const fuentes = html.match(/<link rel="stylesheet" href="https:\/\/fonts[^>]+>/)?.[0] ?? '';
const creativos = [...html.matchAll(/<!--ad:([\w-]+)-->([\s\S]*?)<!--\/ad-->/g)];
const dirPng = join(dirname(plantilla), 'png');
mkdirSync(dirPng, { recursive: true });
const VERSIONES = { landing: (h) => h, whatsapp: (h) => h.replace(/(<span class="ad__cta">)[^<]*(<\/span>)/g, '$1Escríbenos$2') };
for (const [, nombre, adBase] of creativos) for (const [version, aplicar] of Object.entries(VERSIONES)) {
  const ad = aplicar(adBase);
  for (const [formato, alto] of [['4x5', 1350], ['9x16', 1920]]) {
    const doc = `<!doctype html><html><head><meta charset="utf-8">${fuentes}<style>${css}
      html, body { margin: 0; background: #fff; }
      .ad { width: 1080px !important; max-width: none !important; height: ${alto}px !important; aspect-ratio: auto !important; border-radius: 0 !important; box-shadow: none !important; }
      ${formato === '9x16' ? `/* Historias y reels: contenido centrado y fuera de las zonas que tapa la interfaz (arriba ~14 %, abajo ~20 %). */
      .ad__in { justify-content: center; padding-top: 22cqw; padding-bottom: 34cqw; gap: 4.5cqw; }
      .ad__pie { margin-top: 5cqw; }
      .ad__velo { background: linear-gradient(180deg, rgba(11,53,80,.7) 0%, rgba(11,53,80,.25) 16%, rgba(11,53,80,.6) 32%, rgba(11,53,80,.93) 46%, rgba(11,53,80,.97) 100%) !important; }` : ''}
    </style></head><body>${conFotos(ad, formato)}</body></html>`;
    const archivo = join(tmp, `${nombre}-${version}-${formato}.html`);
    writeFileSync(archivo, doc);
    const png = join(dirPng, `${nombre}-${version}-${formato}.png`);
    execFileSync(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
      `--window-size=1080,${alto}`, '--virtual-time-budget=4000', `--screenshot=${png}`, `file://${archivo}`], { stdio: 'ignore' });
    console.log(`${nombre} ${version} ${formato} → ${png}`);
  }
}
