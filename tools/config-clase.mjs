// Antes de cada build: descarga el día de la clase (switch del panel → comunidad.ajustes `clase_dia`)
// y lo escribe en src/data/clase-config.json. Si no hay red o la función falla, deja el archivo como está.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const archivo = resolve(dirname(fileURLToPath(import.meta.url)), '../src/data/clase-config.json');
const actual = JSON.parse(readFileSync(archivo, 'utf8'));
try {
  const r = await fetch('https://rkuveeimojmhdkajzpca.supabase.co/functions/v1/id-panel', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ accion: 'config' }),
    signal: AbortSignal.timeout(10000),
  });
  const j = await r.json();
  if (j?.ok && (j.dia === 'martes' || j.dia === 'jueves')) {
    // `desde` = fecha (CDMX) del último cambio del switch: solo se mueven las clases de esa semana en adelante.
    const desde = j.actualizado_en ? new Date(j.actualizado_en).toLocaleDateString('en-CA', { timeZone: 'America/Mexico_City' }) : actual.desde;
    writeFileSync(archivo, JSON.stringify({ dia: j.dia, desde }, null, 1) + '\n');
    console.log(`[config-clase] día de la clase: ${j.dia} (desde ${desde})`);
  } else console.log(`[config-clase] sin respuesta válida; se queda ${actual.dia}`);
} catch (e) {
  console.log(`[config-clase] no se pudo leer (${e.message}); se queda ${actual.dia}`);
}
