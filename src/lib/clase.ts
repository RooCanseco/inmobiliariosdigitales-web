// Calcula la próxima clase en vivo (martes 7:00 pm, hora del centro de México).
// Se usa en el build (HTML inicial y schema) y en el navegador (siempre actualizado).
import { CLASE, TEMAS, PAISES } from '../data/site';

const pad = (n: number) => String(n).padStart(2, '0');

// Desfase de una zona horaria en minutos para un instante dado (ej. CDMX = -360).
const offsetMin = (tz: string, at: Date) => {
  const p = new Intl.DateTimeFormat('en-US', {
    timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  }).formatToParts(at);
  const g = (t: string) => +p.find((x) => x.type === t)!.value;
  return (Date.UTC(g('year'), g('month') - 1, g('day'), g('hour'), g('minute')) - Math.floor(at.getTime() / 60000) * 60000) / 60000;
};

export type Tema = { titulo: string; descripcion: string; slug?: string };

export function nextClass(now = new Date(), temas: Record<string, Tema> = TEMAS) {
  const tz = CLASE.timeZone;
  const local = new Date(now.getTime() + offsetMin(tz, now) * 60000); // reloj de CDMX expresado en UTC
  let days = (CLASE.weekday - local.getUTCDay() + 7) % 7;
  const minsNow = local.getUTCHours() * 60 + local.getUTCMinutes();
  const endMins = CLASE.hour * 60 + CLASE.minute + CLASE.durationMin;
  if (days === 0 && minsNow >= endMins) days = 7;
  const y = local.getUTCFullYear(), m = local.getUTCMonth(), d = local.getUTCDate() + days;
  const guess = new Date(Date.UTC(y, m, d, CLASE.hour, CLASE.minute));
  const start = new Date(guess.getTime() - offsetMin(tz, guess) * 60000);
  const end = new Date(start.getTime() + CLASE.durationMin * 60000);
  const key = `${guess.getUTCFullYear()}-${pad(guess.getUTCMonth() + 1)}-${pad(guess.getUTCDate())}`;
  const tema: Tema = temas[key] ?? CLASE.temaPorDefecto;
  const live = days === 0 && minsNow >= CLASE.hour * 60 + CLASE.minute - 10 && minsNow < endMins;
  // Antes del inicio o en un día sin clase, salta a la semana siguiente.
  if (key < CLASE.inicio || CLASE.sinClase.includes(key)) return nextClass(new Date(end.getTime() + 60000), temas);
  const today = days === 0;
  const tomorrow = days === 1;
  return { start, end, key, tema, live, today, tomorrow };
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function labels(start: Date, today = false, tomorrow = false) {
  const tz = CLASE.timeZone;
  // El día de la semana solo se escribe si la clase cae en martes; en las anteriores va solo la fecha.
  const enMartes = new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short' }).format(start) === 'Tue';
  const wd = enMartes ? { weekday: 'long' as const } : {};
  const fecha = cap(new Intl.DateTimeFormat('es-MX', { timeZone: tz, ...wd, day: 'numeric', month: 'short' }).format(start)).replace('.', '');
  const fechaLarga = cap(new Intl.DateTimeFormat('es-MX', { timeZone: tz, ...wd, day: 'numeric', month: 'long' }).format(start));
  const hora = (z: string) =>
    new Intl.DateTimeFormat('es-MX', { timeZone: z, hour: 'numeric', minute: '2-digit', hour12: true }).format(start).replace(/\s?a\.?\s?m\.?/i, ' am').replace(/\s?p\.?\s?m\.?/i, ' pm');
  const dia = today ? 'Hoy' : tomorrow ? 'Mañana' : fecha;
  // Agrupa los países por la hora local de la clase: [{ hora: '8:00 pm', paises: [{ code, pais }] }]
  const grupos: { hora: string; orden: number; paises: { code: string; pais: string }[] }[] = [];
  for (const p of PAISES) {
    const d = new Intl.DateTimeFormat('es-MX', { timeZone: p.tz, weekday: 'short' }).format(start).replace('.', '');
    const sameDay = new Intl.DateTimeFormat('en-CA', { timeZone: p.tz }).format(start) === new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(start);
    const h = hora(p.tz) + (sameDay ? '' : ` (${d})`);
    const g = grupos.find((x) => x.hora === h);
    if (g) g.paises.push({ code: p.code, pais: p.pais }); else grupos.push({ hora: h, orden: offsetMin(p.tz, start), paises: [{ code: p.code, pais: p.pais }] });
  }
  // De la hora más temprana a la más tardía (EE. UU. Pacífico primero, Chile y Argentina al final).
  const paises = grupos.sort((a, b) => a.orden - b.orden).map(({ hora, paises }) => ({ hora, paises }));
  const parte = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('es-MX', { timeZone: tz, ...o }).format(start).replace('.', '');
  return { dia, fecha, fechaLarga, hora: hora(tz), paises, num: parte({ day: 'numeric' }), mes: parte({ month: 'short' }) };
}

// Enlaces para agregar al calendario.
export function calendarLinks(start: Date, end: Date, titulo: string, url: string, detalle?: string) {
  const f = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const text = `Clase en vivo · Inmobiliarios Digitales: ${titulo}`;
  const details = detalle ?? `El enlace a la transmisión te llega por WhatsApp y correo. ${url}`;
  const google = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(text)}&dates=${f(start)}/${f(end)}&details=${encodeURIComponent(details)}`;
  const ics = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Inmobiliarios Digitales//Clase//ES', 'BEGIN:VEVENT',
    `UID:${f(start)}@inmobiliariosdigitales.com`, `DTSTAMP:${f(new Date())}`, `DTSTART:${f(start)}`, `DTEND:${f(end)}`,
    `SUMMARY:${text}`, `DESCRIPTION:${details}`, 'BEGIN:VALARM', 'TRIGGER:-PT30M', 'ACTION:DISPLAY', 'DESCRIPTION:Clase en vivo', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n');
  return { google, ics: `data:text/calendar;charset=utf-8,${encodeURIComponent(ics)}` };
}

// Inicio de una clase (fecha AAAA-MM-DD) como instante real, según la hora de CDMX.
export function classStart(fecha: string) {
  const [y, m, d] = fecha.split('-').map(Number);
  const guess = new Date(Date.UTC(y, m - 1, d, CLASE.hour, CLASE.minute));
  return new Date(guess.getTime() - offsetMin(CLASE.timeZone, guess) * 60000);
}

// HTML de la lista de horas con banderas (lo usan el servidor y el navegador).
export function horasHTML(grupos: { hora: string; paises: { code: string; pais: string }[] }[]) {
  return grupos
    .map((g) => `<li><b>${g.hora}</b><span class="flags">${g.paises.map((p) => `<img src="/flags/${p.code}.png" alt="${p.pais}" title="${p.pais}" width="24" height="18" loading="lazy">`).join('')}</span></li>`)
    .join('');
}
