// Arma los anuncios: inserta las fotos en la plantilla, genera la página de revisión y exporta cada creativo a PNG.
//
// Uso:   node tools/imagenes/componer.mjs [--dia martes|jueves] [docs/anuncios/anuncios-clase-15.tpl.html]
//        --dia (default martes) llena __Dia__ / __dia__ de la plantilla y deja los PNG en docs/anuncios/png/<dia>/.
// En la plantilla:
//   __FOTO__            → foto fija de Rodrigo (src/assets/speaker.jpg)
//   __IMG:<escena>__    → foto generada con generar.mjs (tools/imagenes/salida/<escena>-4x5.jpg; en 9:16 usa -9x16 si existe)
//   <!--ad:nombre--> … <!--/ad-->  marca cada creativo que se exporta
// Deja:  docs/anuncios/<nombre de la plantilla sin .tpl>.html (página de revisión; se publica como artifact)
//        docs/anuncios/png/<creativo>-<landing|whatsapp>-1x1.png y -9x16.png (1080 × 1080 y 1080 × 1920, listos para Meta).
//        La versión WhatsApp cambia el botón de la imagen a "Regístrate por WhatsApp".
// Requiere Google Chrome instalado (se usa en modo headless) y sips (macOS) para reducir fotos.

import { readFileSync, writeFileSync, existsSync, mkdirSync, mkdtempSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = resolve(AQUI, '../..');
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const args = process.argv.slice(2);
const iDia = args.indexOf('--dia');
const dia = (iDia >= 0 ? args.splice(iDia, 2)[1] : 'martes').toLowerCase();
const Dia = dia.charAt(0).toUpperCase() + dia.slice(1);
const plantilla = resolve(RAIZ, args[0] ?? 'docs/anuncios/anuncios-clase-15.tpl.html');
const tmp = mkdtempSync(join(tmpdir(), 'anuncios-'));

// Foto a data URI, reducida para que la página pese poco (en el PNG final se ve igual a 1080 px).
function dataUri(ruta, ancho = 1080) {
  const salida = join(tmp, `${Math.random().toString(36).slice(2)}.jpg`);
  execFileSync('sips', ['-Z', String(ancho), '-s', 'format', 'jpeg', '-s', 'formatOptions', '75', ruta, '--out', salida], { stdio: 'ignore' });
  return `data:image/jpeg;base64,${readFileSync(salida).toString('base64')}`;
}

let html = readFileSync(plantilla, 'utf8').replaceAll('__Dia__', Dia).replaceAll('__dia__', dia);
const foto = dataUri(join(RAIZ, 'src/assets/speaker.jpg'));
const escenas = (formato) => (_, escena) => {
  const preferida = join(AQUI, 'salida', `${escena}-${formato}.jpg`);
  const base = [`${escena}-1x1.jpg`, `${escena}-4x5.jpg`].map((f) => join(AQUI, 'salida', f)).find((f) => existsSync(f)) ?? join(AQUI, 'salida', `${escena}-4x5.jpg`);
  const ruta = existsSync(preferida) ? preferida : base;
  if (!existsSync(ruta)) throw new Error(`Falta la imagen de la escena "${escena}": corre node tools/imagenes/generar.mjs ${escena}`);
  return dataUri(ruta);
};
const conFotos = (h, formato) => h.replaceAll('__FOTO__', foto).replace(/__IMG:([\w-]+)__/g, escenas(formato));

// 1) Página de revisión.
const pagina = plantilla.replace(/\.tpl\.html$/, `-${dia}.html`);
writeFileSync(pagina, conFotos(html, '1x1'));
console.log(`Página de revisión → ${pagina}`);

// 2) PNG de cada creativo en 4:5 y 9:16.
const css = html.match(/<style>([\s\S]*?)<\/style>/)[1];
const fuentes = html.match(/<link rel="stylesheet" href="https:\/\/fonts[^>]+>/)?.[0] ?? '';
const creativos = [...html.matchAll(/<!--ad:([\w-]+)-->([\s\S]*?)<!--\/ad-->/g)];
const dirPng = join(dirname(plantilla), 'png', dia);
mkdirSync(dirPng, { recursive: true });
const VERSIONES = { landing: (h) => h, whatsapp: (h) => h.replace(/(<span class="ad__cta">)[^<]*(<\/span>)/g, '$1Regístrate por WhatsApp$2') };
for (const [, nombre, adBase] of creativos) for (const [version, aplicar] of Object.entries(VERSIONES)) {
  const ad = aplicar(adBase);
  for (const [formato, alto] of [['1x1', 1080], ['9x16', 1920]]) {
    const doc = `<!doctype html><html><head><meta charset="utf-8">${fuentes}<style>${css}
      html, body { margin: 0; background: #fff; }
      .ad { width: 1080px !important; max-width: none !important; height: ${alto}px !important; aspect-ratio: auto !important; border-radius: 0 !important; box-shadow: none !important; }
      ${formato === '9x16' ? `/* Historias y reels: contenido centrado y fuera de las zonas que tapa la interfaz (arriba ~14 %, abajo ~20 %). */
      .ad__in { padding-top: 24cqw; padding-bottom: 36cqw; gap: 4.5cqw; }
      .ad__velo { background: linear-gradient(180deg, rgba(11,53,80,.7) 0%, rgba(11,53,80,.5) 15%, rgba(11,53,80,0) 28%, rgba(11,53,80,.1) 34%, rgba(11,53,80,.85) 52%, rgba(11,53,80,.95) 100%) !important; }
      .ad:not(.ad--foto) .ad__in { justify-content: center; gap: 5cqw; }
      .ad:not(.ad--foto) .ad__marca { font-size: 3.6cqw; } .ad:not(.ad--foto) .ad__marca i { width: 4.4cqw; height: 4.4cqw; }
      .ad:not(.ad--foto) .ad__h { font-size: 7.6cqw; }
      .ad:not(.ad--foto) .chip { font-size: 3.3cqw; padding: 1.4cqw 3cqw; }
      .ad:not(.ad--foto) .chat { font-size: 3.7cqw; gap: 3.2cqw; padding: 3.6cqw; }
      .ad:not(.ad--foto) .burb--mal::after { font-size: 2.7cqw; top: -2.8cqw; }
      .ad:not(.ad--foto) .espera { font-size: 2.9cqw; }
      .ad:not(.ad--foto) .resultado { grid-template-columns: auto auto; gap: 5cqw 9cqw; } .ad:not(.ad--foto) .resultado__total { grid-column: 1 / -1; } .ad:not(.ad--foto) .resultado__total b { font-size: 14cqw; } .ad:not(.ad--foto) .resultado b { font-size: 9.6cqw; } .ad:not(.ad--foto) .resultado span { font-size: 3.3cqw; white-space: normal; }
      .ad:not(.ad--foto) .ad__fecha { font-size: 3.3cqw; } .ad:not(.ad--foto) .ad__fecha b { font-size: 3.9cqw; }
      .ad:not(.ad--foto) .ad__cta { font-size: 3.6cqw; padding: 2.4cqw 4.4cqw; }
      .ad__fecha .horas { font-size: 3.7cqw; }
      .ad--foto .ad__marca { font-size: 3.6cqw; } .ad--foto .ad__marca i { width: 4.4cqw; height: 4.4cqw; } .ad--foto .ad__h { font-size: 7.6cqw; } .ad--foto .ad__p { font-size: 3.9cqw; } .ad--foto .chip { font-size: 3.3cqw; padding: 1.4cqw 3cqw; }
      .ad--foto .datos-ad div { grid-template-columns: 14cqw minmax(0, 1fr); } .ad--foto .datos-ad b { font-size: 9cqw; } .ad--foto .datos-ad span { font-size: 4cqw; }
      .ad--foto .ad__fecha b { font-size: 3.9cqw; } .ad--foto .ad__cta { font-size: 3.6cqw; padding: 2.4cqw 4.4cqw; }
      .ad:not(.ad--foto) .ad__pie, .ad:not(.ad--foto) .resultado { margin-top: 6cqw; }` : ''}
    </style></head><body>${conFotos(ad, formato)}</body></html>`;
    const archivo = join(tmp, `${nombre}-${version}-${formato}.html`);
    writeFileSync(archivo, doc);
    const png = join(dirPng, `${nombre}-${version}-${formato}.png`);
    execFileSync(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
      `--window-size=1080,${alto}`, '--virtual-time-budget=4000', `--screenshot=${png}`, `file://${archivo}`], { stdio: 'ignore' });
    console.log(`${nombre} ${version} ${formato} → ${png}`);
  }
}
