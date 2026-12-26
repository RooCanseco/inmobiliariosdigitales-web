// Envíos programados de Inmobiliarios Digitales (Supabase Edge Function, Deno).
//
// pg_cron la llama cada minuto. Toma de comunidad.mensajes lo pendiente (enviar_en <= ahora) y lo manda.
// - Correo de confirmación por Resend.
// - Plantilla de WhatsApp de confirmación por Zernio, unos minutos después del registro en la landing, solo si la persona
//   no nos escribió (ajustes `plantilla_confirmacion` = nombre aprobado en Meta, vacío = apagado; `plantilla_confirmacion_minutos`).
//   Su botón de respuesta rápida "Confirmar mi lugar" lo contesta wa-agente con un mensaje fijo.
// - Secuencia de la semana (ajuste `secuencia_activa` = 'si'). La clase es el martes 7 pm (CDMX).
//   Viernes 10 am adelanto (foto/video), lunes 8 pm "mañana" (foto/video + "¿te aparto el material?"; sin material, "¿te aviso cuando empecemos?"),
//   martes 10 am "hoy" (botón "Ahí estaré"), 6 pm "falta una hora" (foto/video) y en vivo 7:00, 7:10 y 7:25 solo a quien
//   no ha entrado con su enlace. Si la persona nos escribió en las últimas 23 h va como mensaje normal; si no, plantilla.
// - Cierre (ajuste `cierre_activo` = 'si'): del martes en la noche al viernes, a quien asistió y no ha entrado a la comunidad
//   (pasos en CIERRE), y "te la perdiste" a quien faltó. Solo si la clase se marcó como finalizada en el panel.
// - Miembros (tabla `miembros`): bienvenida al marcar la compra en el panel; con `comunidad_activa` = 'si', aviso del jueves
//   a las 10 am (correo) y a las 6:50 pm (WhatsApp) con la sala.
//
// Seguridad: solo responde si trae el encabezado x-cron-secret igual al secreto `id_cron` del Vault.
// Secretos: RESEND_API_KEY, ZERNIO_API_KEY, ZERNIO_ACCOUNT_ID (Supabase → Edge Functions → Secrets).

import postgres from 'npm:postgres@3';

const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, { prepare: false, max: 4 });
const SITIO = 'https://inmobiliariosdigitales.com';
const REMITENTE = 'Inmobiliarios Digitales <clases@inmobiliariosdigitales.com>';
const RESPONDER_A = 'contacto@canseco.mx';
const ZERNIO = 'https://zernio.com/api/v1';

// Texto aprobado de la plantilla (docs/plantillas-whatsapp.md). Se guarda para el panel y para que el agente sepa qué recibió.
const textoPlantilla = (nombre: string, titulo: string, dia: string) =>
  `Hola ${nombre}, recibimos tu registro a la clase en vivo de Inmobiliarios Digitales:\n\n*${titulo}*\n📅 ${dia}, 7:00 pm (CDMX) por Google Meet\n\nToca el botón para confirmar tu lugar y aquí mismo te enviamos tu enlace de acceso.\n\n[Botón: Confirmar mi lugar]`;

// Definición para darla de alta en Meta (mismo texto que textoPlantilla, con variables).
const PLANTILLA_CONFIRMACION = {
  name: 'id_confirmacion',
  category: 'UTILITY',
  language: 'es_MX',
  components: [
    {
      type: 'body',
      text: 'Hola {{1}}, recibimos tu registro a la clase en vivo de Inmobiliarios Digitales:\n\n*{{2}}*\n📅 {{3}}, 7:00 pm (CDMX) por Google Meet\n\nToca el botón para confirmar tu lugar y aquí mismo te enviamos tu enlace de acceso.',
      example: { body_text: [['Laura', 'Un agente de IA en tu WhatsApp', 'martes 15 de diciembre']] },
    },
    { type: 'buttons', buttons: [{ type: 'quick_reply', text: 'Confirmar mi lugar' }] },
  ],
};

// Secuencia de la semana. `desde` = minutos respecto al inicio de la clase (martes 7 pm CDMX).
// Las plantillas del adelanto y de "mañana" llevan el día como variable. Los textos son los de
// docs/plantillas-whatsapp.md; `{{n}}` se llena con `vars`. `categoria` = la que dejó Meta al aprobar (para el costo). `boton: 'url'` = botón "Entrar a la clase" con su enlace personal.
type Paso = {
  paso: string; desde: number; categoria: 'MARKETING' | 'UTILITY'; plantilla: string; texto: string;
  media?: 'adelanto' | 'manana' | 'hora'; boton?: Boton; soloSinEntrar?: boolean;
  // Pasos posteriores a la clase. `publico`: quién lo recibe. `soloCorreo`: no lleva plantilla de WhatsApp.
  publico?: 'asistio' | 'abrio_oferta' | 'falto'; soloCorreo?: boolean; usaSiguiente?: boolean;
  foto?: string; // foto fija del encabezado (la misma cada semana)
  // Versión por correo (mismo momento que el WhatsApp). Sin `correo`, el paso solo va por WhatsApp.
  correo?: { asunto: (d: Datos) => string; texto: (d: Datos) => string; boton?: 'entrar' | 'oferta' | 'siguiente' };
  vars: (d: Datos) => string[];
  // Versión cuando la clase no tiene material cargado (lunes).
  sinMaterial?: { plantilla: string; texto: string; boton: Boton; vars: (d: Datos) => string[] };
};
type Boton = 'url' | 'oferta' | 'ahi_estare' | 'lo_quiero' | 'avisame' | 'duda' | 'apartame';
type Datos = { nombre: string; titulo: string; adelanto: string; material: string; dia: string; Dia: string;
  siguiente?: { titulo: string; dia: string; slug: string } };
// Respuestas rápidas: texto del botón (lo contesta wa-agente con mensaje fijo).
const RAPIDAS: Record<string, string> = { ahi_estare: 'Ahí estaré', lo_quiero: 'Sí, lo quiero', avisame: 'Sí, avísame', duda: 'Tengo una duda', apartame: 'Sí, apártame' };
const SECUENCIA: Paso[] = [
  // Adelanto: viernes 10 am (4 días 9 h antes de la clase). Conserva su nombre interno.
  { paso: 'calentamiento_martes', desde: -(4 * 24 + 9) * 60, categoria: 'MARKETING', plantilla: 'id_adelanto', media: 'adelanto',
    texto: 'Hola {{1}}, estamos preparando la próxima clase 🙌\n\nTe adelanto lo que vamos a ver: {{2}}.\n\nNos vemos el {{3}} a las 7:00 pm (CDMX).',
    vars: (d) => [d.nombre, d.adelanto, d.dia],
    correo: { asunto: (d) => `Lo que vamos a ver el ${d.dia}`, boton: 'entrar',
      texto: (d) => `Hola ${d.nombre}, estamos preparando la próxima clase.\n\nTe adelanto lo que vamos a ver: ${d.adelanto}.\n\nNos vemos el ${d.dia} a las 7:00 pm (CDMX). Con este botón entras directo:` } },
  // Lunes 8 pm: quien contesta después de las 7:25 pm tiene la ventana de 24 h abierta durante toda la clase del martes.
  { paso: 'recordatorio_manana', desde: -23 * 60, categoria: 'MARKETING', plantilla: 'id_manana', media: 'manana', boton: 'lo_quiero',
    texto: 'Hola {{1}}, estoy ultimando detalles para la clase de mañana 💪\n\n*{{2}}*\n🕖 {{3}}, 7:00 pm (CDMX)\n\nEn la clase voy a compartir {{4}}. ¿Quieres que te lo aparte?',
    vars: (d) => [d.nombre, d.titulo, d.Dia, d.material],
    correo: { asunto: (d) => `Mañana es la clase: ${d.titulo}`, boton: 'entrar',
      texto: (d) => `Hola ${d.nombre}, estoy ultimando detalles para la clase de mañana.\n\n${d.titulo}\n${d.Dia}, 7:00 pm (CDMX), en vivo por Google Meet.${d.material ? `\n\nEn la clase voy a compartir ${d.material}.` : ''}\n\nGuarda tu enlace personal para entrar:` },
    sinMaterial: { plantilla: 'id_manana_aviso', boton: 'avisame', vars: (d) => [d.nombre, d.titulo, d.Dia],
      texto: 'Hola {{1}}, estoy ultimando detalles para la clase de mañana 💪\n\n*{{2}}*\n🕖 {{3}}, 7:00 pm (CDMX)\n\n¿Quieres que te avise por aquí cuando estemos por empezar?' } },
  { paso: 'recordatorio_hoy', desde: -9 * 60, categoria: 'UTILITY', plantilla: 'id_hoy', boton: 'ahi_estare',
    texto: '¡Buen día, {{1}}! Hoy es la clase:\n\n*{{2}}*\n🕖 7:00 pm (CDMX)\n\nUnos minutos antes te mando por aquí el enlace para entrar.',
    vars: (d) => [d.nombre, d.titulo],
    correo: { asunto: () => 'Hoy es la clase, 7:00 pm (CDMX)', boton: 'entrar',
      texto: (d) => `¡Buen día, ${d.nombre}! Hoy es la clase:\n\n${d.titulo}\n7:00 pm (CDMX), en vivo por Google Meet.\n\nEste es tu enlace personal para entrar:` } },
  { paso: 'recordatorio_1h', desde: -60, categoria: 'UTILITY', plantilla: 'id_falta_hora', media: 'hora',
    texto: 'Hola {{1}}, falta una hora para la clase ⏰ Ya estoy preparando todo.\n\nBusca un lugar tranquilo y algo para anotar. Unos minutos antes de empezar te mando el enlace por aquí.',
    vars: (d) => [d.nombre],
    correo: { asunto: () => 'Falta una hora para la clase', boton: 'entrar',
      texto: (d) => `Hola ${d.nombre}, falta una hora para la clase. Ya estoy preparando todo.\n\nBusca un lugar tranquilo y algo para anotar. A las 7:00 pm (CDMX) entras con tu enlace personal:` } },
  { paso: 'en_vivo_inicio', desde: 0, categoria: 'MARKETING', plantilla: 'id_empezamos', boton: 'url', soloSinEntrar: true,
    texto: '🔴 Ya empezamos, {{1}}. Te esperamos, entra con el botón de abajo:',
    vars: (d) => [d.nombre],
    correo: { asunto: () => 'Ya empezamos: entra a la clase', boton: 'entrar',
      texto: (d) => `${d.nombre}, ya empezamos. Te esperamos: entra con tu enlace personal.` } },
  { paso: 'en_vivo_10', desde: 10, categoria: 'MARKETING', plantilla: 'id_en_vivo', boton: 'url', soloSinEntrar: true,
    texto: 'Ya estamos en vivo, {{1}}, y hay varios conectados. Todavía estás a tiempo de entrar:',
    vars: (d) => [d.nombre] },
  { paso: 'en_vivo_25', desde: 25, categoria: 'MARKETING', plantilla: 'id_lo_importante', boton: 'url', soloSinEntrar: true,
    texto: 'Hola {{1}}, en unos minutos viene la parte más importante de la clase. Si todavía no entras, es el momento:',
    vars: (d) => [d.nombre] },
];
// "Gracias por asistir": no tiene hora fija. Lo programa id-panel cuando el equipo marca la sesión como finalizada,
// solo para quien entró a la clase (clic en su enlace o minutos en Meet). Invita a la comunidad (/oferta).
const GRACIAS: Paso = { paso: 'gracias', desde: 0, categoria: 'MARKETING', plantilla: 'id_gracias', boton: 'oferta',
  texto: '¡Gracias por estar en la clase, {{1}}! 🙌\n\nComo te comenté al final, aquí tienes la invitación para unirte a la comunidad de Inmobiliarios Digitales:',
  vars: (d) => [d.nombre],
  correo: { asunto: () => 'Gracias por estar en la clase', boton: 'oferta',
    texto: (d) => `¡Gracias por estar en la clase, ${d.nombre}!\n\nComo te comenté al final, aquí tienes la invitación para unirte a la comunidad de Inmobiliarios Digitales:` } };
// ---- Cierre de la semana: seguimiento general después de la clase (sirve para cualquier tema).
const PRECIO = { clase: 'US$299', anual: 'US$499', mensual: 'US$49' };
const VENCE_MIN = 48 * 60; // el precio de la clase vence el jueves 7 pm: 48 h después de empezar
// Invitación a la comunidad: reemplaza al "gracias". La versión tardía sale si la sesión se finaliza después del martes (ya sin bonos).
const INCLUYE = '✅ Los 4 módulos del método, abiertos desde hoy\n✅ Tu propio CRM, incluido: por tu cuenta cuesta desde US$97 al mes\n✅ Sesión en vivo cada jueves a las 7:00 pm (CDMX), con grabación, para implementar y resolver tus dudas\n✅ Comunidad privada';
const INVITACION = `¡Ya puedes unirte a la comunidad privada de Inmobiliarios Digitales, {{1}}! 🙌\n\nImplementa en 12 semanas el sistema para lograr tu próxima venta, del anuncio al cierre. O más rápido: tú pones el ritmo.\n\n${INCLUYE}\n\nPor estar en la clase, el año te queda en {{2}} en lugar de {{3}}, y renuevas siempre a ese precio. Termina el jueves a las 7:00 pm (CDMX).`;
const FINAL = 'Mira todo lo que incluye y asegura tu lugar aquí:';
const invitacion = (plantilla: string, texto: string): Paso => ({ ...GRACIAS, plantilla, texto, foto: `${SITIO}/whatsapp/oferta.jpg`,
  vars: (d) => [d.nombre, PRECIO.clase, PRECIO.anual],
  correo: { asunto: () => 'Ya puedes unirte a la comunidad', boton: 'oferta', texto: (d) => llenar(texto, [d.nombre, PRECIO.clase, PRECIO.anual]) } });
const GRACIAS_BONOS = invitacion('id_gracias_bonos', `${INVITACION}\n\n🎁 Si entras hoy antes de las 11:59 pm, te llevas 3 bonos: biblioteca de prompts, plantillas y plan de implementación.\n\n${FINAL}`);
const GRACIAS_TARDE = invitacion('id_gracias_precio', `${INVITACION}\n\n${FINAL}`);
const repite = (d: Datos) => d.siguiente?.titulo === d.titulo;
const CIERRE: Paso[] = [
  // Martes 9:30 pm, solo correo: último aviso de los bonos.
  { paso: 'cierre_bonos', desde: 150, categoria: 'MARKETING', plantilla: '', texto: '', vars: () => [], publico: 'asistio', soloCorreo: true,
    correo: { asunto: () => 'Los 3 bonos terminan hoy a las 11:59 pm', boton: 'oferta',
      texto: (d) => `Hola ${d.nombre}, un recordatorio corto.\n\nSi entras hoy al plan anual, te llevas los 3 bonos:\n\n1. Biblioteca de prompts, ordenada por los 12 pasos del método.\n2. Plantillas de anuncios, mensajes y guion de cita.\n3. Plan de implementación, con una ruta de 2 semanas y otra de 12.\n\nEl precio de ${PRECIO.clase} sigue hasta el jueves a las 7:00 pm (CDMX). Los bonos, solo hasta las 11:59 pm de hoy.` } },
  // Miércoles 11 am: abrir la conversación y resolver dudas.
  { paso: 'cierre_duda', desde: 16 * 60, categoria: 'MARKETING', plantilla: 'id_duda_comunidad', boton: 'duda', publico: 'asistio',
    texto: 'Hola {{1}}, ¿cómo te fue con lo que vimos ayer?\n\nLa clase te da el panorama. En la comunidad implementas los 4 módulos, del anuncio al cierre, y cada jueves resolvemos en vivo tus dudas.\n\n¿Tienes alguna duda antes de entrar? Contéstame por aquí.',
    vars: (d) => [d.nombre],
    correo: { asunto: () => 'Cómo se trabaja en la comunidad', boton: 'oferta',
      texto: (d) => `Hola ${d.nombre}, la clase del martes te da el panorama. En la comunidad implementas el método completo:\n\n1. Estrategia y comunicación: tu mercado, tu cliente ideal y tu imagen.\n2. Atracción y conversión: tus anuncios, tu página de venta y el reimpacto.\n3. Contacto y seguimiento: tus respuestas, tu agente de IA y la calificación.\n4. Citas y cierres: tu agenda, tu cita y tu cierre.\n\nVes el video, lo haces en tu negocio y llegas el jueves a las 7:00 pm (CDMX) con tus dudas. Ahí las resolvemos en vivo.\n\nEl ritmo sugerido es de 12 semanas. Con el plan anual tienes todo abierto y avanzas como prefieras.\n\nEl año también incluye tu propio CRM, con el embudo, las páginas y la agenda ya preparados. Contratarlo por tu cuenta cuesta desde US$97 al mes.\n\nSi un jueves no puedes, la sesión queda grabada.\n\n¿Tienes alguna duda? Responde a este correo.` } },
  // Miércoles 12 pm: a quien se registró y no entró. Invita a la siguiente clase; no lleva la oferta.
  { paso: 'cierre_falto', desde: 17 * 60, categoria: 'MARKETING', plantilla: 'id_siguiente_clase', boton: 'apartame', publico: 'falto', usaSiguiente: true,
    texto: 'Hola {{1}}, ayer no alcanzaste a entrar a la clase. La siguiente también es gratis y en vivo:\n\n*{{2}}*\n📅 {{3}}, 7:00 pm (CDMX)\n\n¿Quieres que te aparte tu lugar?',
    vars: (d) => [d.nombre, d.siguiente?.titulo ?? '', d.siguiente?.dia ?? ''],
    correo: { asunto: (d) => `Te esperamos el ${d.siguiente?.dia ?? 'martes'}`, boton: 'siguiente',
      texto: (d) => `Hola ${d.nombre}, ayer no alcanzaste a entrar a la clase. La siguiente también es gratis y en vivo:\n\n${d.siguiente?.titulo}\n${d.siguiente?.dia}, 7:00 pm (CDMX)\n\nAparta tu lugar con este botón:` } },
  // Jueves 10 am: hoy vence el precio.
  { paso: 'cierre_precio', desde: 39 * 60, categoria: 'MARKETING', plantilla: 'id_precio_hoy', boton: 'oferta', publico: 'asistio',
    texto: 'Hola {{1}}, hoy a las 7:00 pm (CDMX) empieza la sesión de la comunidad y termina el precio de la clase.\n\nHasta esa hora el año cuesta {{2}}, con tu CRM incluido, y renuevas siempre a ese precio. Después, {{3}}.\n\nSi entras antes de las 7:00, hoy mismo te conectas con nosotros:',
    vars: (d) => [d.nombre, PRECIO.clase, PRECIO.anual],
    correo: { asunto: () => `Hoy a las 7:00 pm termina el precio de ${PRECIO.clase}`, boton: 'oferta',
      texto: (d) => `Hola ${d.nombre}, hoy a las 7:00 pm (CDMX) empieza la sesión de la comunidad y termina el precio de la clase.\n\nHasta esa hora el año cuesta ${PRECIO.clase} y renuevas siempre a ese precio. Después, ${PRECIO.anual}.\n\nIncluye tu propio CRM. Solo eso, por tu cuenta, cuesta desde US$97 al mes.\n\nSi no quieres pagar el año, también puedes entrar por ${PRECIO.mensual} al mes, con un módulo cada mes.\n\nSi entras antes de las 7:00, hoy mismo te conectas con nosotros:` } },
  // Jueves 5 pm, solo WhatsApp y solo a quien abrió la oferta.
  { paso: 'cierre_ultimas', desde: 46 * 60, categoria: 'MARKETING', plantilla: 'id_ultimas_horas', boton: 'oferta', publico: 'abrio_oferta',
    texto: '{{1}}, en dos horas empezamos la sesión de la comunidad.\n\nSi vas a entrar con el precio de la clase, es hasta las 7:00 pm (CDMX). Si algo te detiene, dímelo por aquí y lo vemos.',
    vars: (d) => [d.nombre] },
  // Viernes 12 pm, solo correo: vuelve a la clase gratis. Ya no se habla de la oferta. Si la clase se repite, no se le
  // invita otra vez a lo que ya vio: se le pide que la comparta.
  { paso: 'cierre_siguiente', desde: 65 * 60, categoria: 'MARKETING', plantilla: '', texto: '', vars: () => [], publico: 'asistio', soloCorreo: true, usaSiguiente: true,
    correo: { asunto: (d) => repite(d) ? '¿A quién de tu equipo le serviría la clase?' : `La próxima clase gratis: ${d.siguiente?.titulo}`, boton: 'siguiente',
      texto: (d) => repite(d)
        ? `Hola ${d.nombre}, la clase en la que estuviste se repite:\n\n${d.titulo}\n${d.siguiente?.dia}, 7:00 pm (CDMX)\n\nEs gratis y en vivo. Si le sirve a alguien de tu equipo o a un colega, reenvíale este correo. Con este botón aparta su lugar:`
        : `Hola ${d.nombre}, la siguiente clase ya tiene fecha:\n\n${d.siguiente?.titulo}\n${d.siguiente?.dia}, 7:00 pm (CDMX)\n\nEs gratis y en vivo, como la anterior. Aparta tu lugar:` } },
];
const POSTERIORES = new Set(['gracias', ...CIERRE.map((p) => p.paso)]);
// Con el cierre encendido, el "gracias" lleva la oferta que siga vigente en ese momento.
function graciasVigente(inicio: Date): Paso {
  const dia = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: 'America/Mexico_City' });
  if (dia(new Date()) === dia(inicio)) return GRACIAS_BONOS;
  return Date.now() < +inicio + VENCE_MIN * 60_000 ? GRACIAS_TARDE : GRACIAS;
}
const PASOS = [...SECUENCIA, GRACIAS, ...CIERRE];
const ajuste = async (clave: string) => (await sql`select valor from comunidad.ajustes where clave = ${clave}`)[0]?.valor ?? '';

// Siguiente clase con registro abierto (abre 6 días antes). Sale del sitio, igual que en wa-agente.
let clasesCache: { t: number; lista: any[] } | null = null;
async function siguienteClase(): Promise<Datos['siguiente'] | null> {
  if (!clasesCache || Date.now() - clasesCache.t > 10 * 60_000) {
    const r = await fetch(`${SITIO}/clases.json`, { signal: AbortSignal.timeout(8000) });
    clasesCache = { t: Date.now(), lista: (await r.json()).clases ?? [] };
  }
  const c = clasesCache.lista.filter((x) => +new Date(x.inicio) > Date.now()).sort((a, b) => a.fecha.localeCompare(b.fecha))[0];
  if (!c || +new Date(c.inicio) > Date.now() + 6.5 * 86400_000) return null;
  const dia = new Intl.DateTimeFormat('es-MX', { timeZone: 'America/Mexico_City', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(c.inicio)).replace(',', '');
  return { titulo: c.titulo, dia, slug: c.slug };
}

const MEDIA_FIJA = { url: `${SITIO}/whatsapp/rodrigo.jpg`, tipo: 'image' as const }; // solo de muestra para que Meta apruebe las plantillas con foto
const MUESTRA_VIDEO = `${SITIO}/whatsapp/muestra.mp4`; // solo para que Meta apruebe las plantillas con video
const llenar = (t: string, v: string[]) => t.replace(/\{\{(\d)\}\}/g, (_, n) => v[Number(n) - 1] ?? '');

// Definiciones para Meta: una por paso; los de foto/video llevan dos (`_foto` y `_video`), porque Meta fija el tipo de
// encabezado al aprobar (el archivo sí cambia en cada envío).
function plantillasSecuencia() {
  const ej: Datos = { nombre: 'Laura', titulo: 'Un agente de IA en tu WhatsApp', adelanto: 'qué preguntas puede contestar un agente de IA con tu inventario y cuándo le pasa la plática a tu asesor', material: 'la lista de lo que tu agente debe contestar y lo que debe pasarle a un asesor', dia: 'martes 15 de diciembre', Dia: 'Martes 15 de diciembre',
    siguiente: { titulo: 'Un agente de IA en tu WhatsApp', dia: 'martes 15 de diciembre', slug: 'ejemplo' } };
  const defs: any[] = [];
  const variantes = [...PASOS, GRACIAS_BONOS, GRACIAS_TARDE].filter((p) => !p.soloCorreo).flatMap((p) => [p, ...(p.sinMaterial ? [{ ...p, ...p.sinMaterial }] : [])]);
  for (const p of variantes) {
    const cuerpo = { type: 'body', text: p.texto, example: { body_text: [p.vars(ej)] } };
    const botones = p.boton === 'url'
      ? [{ type: 'buttons', buttons: [{ type: 'url', text: 'Entrar a la clase', url: `${SITIO}/clase?t={{1}}`, example: ['5f3a9c1e7b2d4a60'] }] }]
      : p.boton === 'oferta'
      ? [{ type: 'buttons', buttons: [{ type: 'url', text: 'Unirme a la comunidad', url: `${SITIO}/oferta?t={{1}}`, example: ['5f3a9c1e7b2d4a60'] }] }]
      : p.boton ? [{ type: 'buttons', buttons: [{ type: 'quick_reply', text: RAPIDAS[p.boton] }] }] : [];
    const base = { category: p.categoria, language: 'es_MX' };
    if (p.media) {
      for (const [suf, format, muestra] of [['foto', 'image', MEDIA_FIJA.url], ['video', 'video', MUESTRA_VIDEO]]) {
        defs.push({ ...base, name: `${p.plantilla}_${suf}`, components: [{ type: 'header', format, example: { header_handle: [muestra] } }, cuerpo, ...botones] });
      }
      // Sin foto ni video cargados en el panel, sale esta versión sin encabezado.
      defs.push({ ...base, name: `${p.plantilla}_texto`, components: [cuerpo, ...botones] });
    } else defs.push({ ...base, name: p.plantilla, components: [...(p.foto ? [{ type: 'header', format: 'image', example: { header_handle: [p.foto] } }] : []), cuerpo, ...botones] });
  }
  defs.push({ category: 'UTILITY', language: 'es_MX', name: MIEMBROS.bienvenida.plantilla, components: [{ type: 'body', text: MIEMBROS.bienvenida.texto, example: { body_text: [['Laura', 'https://inmobiliariosdigitales.com/comunidad']] } }] });
  defs.push({ category: 'UTILITY', language: 'es_MX', name: MIEMBROS.sesion.plantilla, components: [{ type: 'body', text: MIEMBROS.sesion.texto, example: { body_text: [['Laura', 'https://meet.google.com/abc-defg-hij']] } }] });
  return defs;
}

const esc = (s: string) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const fmt = (d: Date, tz: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('es-MX', { timeZone: tz, ...o }).format(d);
const hora = (d: Date, tz: string) => fmt(d, tz, { hour: 'numeric', minute: '2-digit', hour12: true }).replace(/\s?a\.?\s?m\.?/i, ' am').replace(/\s?p\.?\s?m\.?/i, ' pm');

function ics(inicio: Date, fin: Date, titulo: string, url: string) {
  const f = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Inmobiliarios Digitales//Clase//ES', 'METHOD:PUBLISH', 'BEGIN:VEVENT',
    `UID:${f(inicio)}-${crypto.randomUUID()}@inmobiliariosdigitales.com`, `DTSTAMP:${f(new Date())}`, `DTSTART:${f(inicio)}`, `DTEND:${f(fin)}`,
    `SUMMARY:Clase en vivo · Inmobiliarios Digitales: ${titulo}`, `DESCRIPTION:Entra con tu enlace personal: ${url}`, `URL:${url}`,
    'BEGIN:VALARM', 'TRIGGER:-PT30M', 'ACTION:DISPLAY', 'DESCRIPTION:Clase en vivo', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n');
}

// Correo = confirmación del registro completo (enlace personal + calendario). La confirmación por WhatsApp la empuja
// la página de gracias y, si no escribe, la plantilla a los 3 min; los recordatorios van por WhatsApp.
function correoConfirmacion(p: { nombre: string; titulo: string; inicio: Date; fin: Date; enlace: string; slug: string | null }) {
  const nombre = p.nombre.split(/\s+/)[0];
  const dia = fmt(p.inicio, 'America/Mexico_City', { weekday: 'long', day: 'numeric', month: 'long' });
  const horas = [
    ['México y Centroamérica', 'America/Mexico_City'],
    ['Colombia · Perú · Ecuador', 'America/Bogota'],
    ['Chile · Argentina · Uruguay', 'America/Argentina/Buenos_Aires'],
  ].map(([pais, tz]) => `<tr><td style="padding:4px 0;color:#5b6b7a">${pais}</td><td style="padding:4px 0;text-align:right;font-weight:700">${hora(p.inicio, tz)}</td></tr>`).join('');
  const f = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const google = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(`Clase en vivo · Inmobiliarios Digitales: ${p.titulo}`)}&dates=${f(p.inicio)}/${f(p.fin)}&details=${encodeURIComponent(`Entra con tu enlace personal: ${p.enlace}`)}`;
  const html = `<!doctype html><html lang="es"><body style="margin:0;background:#f3f5f8;font-family:Arial,Helvetica,sans-serif;color:#0f2233">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f5f8;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:20px;overflow:hidden">
<tr><td style="background:#0b3550;padding:22px 28px;color:#ffffff;font-size:16px;font-weight:700">Inmobiliarios <span style="color:#ff8b95">Digitales</span></td></tr>
<tr><td style="padding:28px">
<p style="margin:0 0 6px;font-size:13px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#e42939">Registro confirmado</p>
<h1 style="margin:0 0 14px;font-size:26px;line-height:1.15">${esc(nombre)}, tu lugar está reservado.</h1>
<p style="margin:0 0 18px;font-size:16px;line-height:1.5;color:#33475a">Clase en vivo y gratuita:</p>
<p style="margin:0 0 6px;font-size:19px;font-weight:700;line-height:1.3">${esc(p.titulo)}</p>
<p style="margin:0 0 18px;font-size:15px;color:#33475a;text-transform:capitalize">${esc(dia)}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;border-top:1px solid #e6eaef;border-bottom:1px solid #e6eaef;margin-bottom:22px">${horas}</table>
<p style="margin:0 0 10px;font-size:15px;line-height:1.5">Este es tu <b>enlace personal</b> para entrar a la clase. Guárdalo: es solo tuyo.</p>
<p style="margin:0 0 8px"><a href="${p.enlace}" style="display:inline-block;background:#e42939;color:#ffffff;text-decoration:none;font-weight:700;padding:14px 24px;border-radius:999px">Entrar a la clase</a></p>
<p style="margin:0 0 22px;font-size:13px;color:#7a8896">${p.enlace.replace('https://', '')}</p>
<p style="margin:0 0 6px;font-size:14px;color:#33475a"><b>Agrégala a tu calendario:</b> <a href="${google}" style="color:#0b3550;font-weight:700">Google Calendar</a> · Apple u Outlook: abre el archivo adjunto.</p>
${p.slug ? `<p style="margin:14px 0 0;font-size:14px;color:#5b6b7a">Detalles de la clase: <a href="${SITIO}/clases/${p.slug}" style="color:#0b3550">${SITIO.replace('https://', '')}/clases/${p.slug}</a></p>` : ''}
</td></tr>
<tr><td style="padding:18px 28px;background:#f8f9fb;font-size:12px;color:#7a8896;line-height:1.5">Recibes este correo porque te registraste en una clase de Inmobiliarios Digitales, comunidad educativa del sector inmobiliario. Si no quieres recibir más avisos, responde a este correo con la palabra "baja". <a href="${SITIO}/aviso-de-privacidad" style="color:#7a8896">Aviso de privacidad</a>.</td></tr>
</table></td></tr></table></body></html>`;
  const texto = `${nombre}, tu lugar está reservado.\n\nClase en vivo y gratuita: ${p.titulo}\n${dia}, 7:00 pm (hora del centro de México)\n\nTu enlace personal para entrar: ${p.enlace}\nAgrégala a tu calendario (Google): ${google}\n\nInmobiliarios Digitales`;
  return { asunto: `Tu lugar está confirmado: ${p.titulo}`, html, texto };
}

async function enviarCorreo(m: any) {
  const [d] = await sql`
    select c.nombre, c.correo, c.token, s.titulo, s.slug, s.inicio, s.fin
      from comunidad.contactos c left join comunidad.sesiones s on s.id = ${m.sesion_id}
     where c.id = ${m.contacto_id}`;
  if (!d?.correo) return { ok: false, error: 'sin_correo' };
  const enlace = `${SITIO}/clase?t=${d.token}`;
  const inicio = new Date(d.inicio), fin = new Date(d.fin);
  const c = correoConfirmacion({ nombre: d.nombre, titulo: d.titulo ?? 'Clase en vivo', inicio, fin, enlace, slug: d.slug });
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${Deno.env.get('RESEND_API_KEY')}`, 'Content-Type': 'application/json', 'Idempotency-Key': `id-${m.id}` },
    body: JSON.stringify({
      from: REMITENTE, to: [d.correo], reply_to: RESPONDER_A, subject: c.asunto, html: c.html, text: c.texto,
      attachments: [{ filename: 'clase-inmobiliarios-digitales.ics', content: btoa(unescape(encodeURIComponent(ics(inicio, fin, d.titulo ?? 'Clase en vivo', enlace)))) }],
      tags: [{ name: 'plantilla', value: m.plantilla ?? 'confirmacion' }],
    }),
    signal: AbortSignal.timeout(20_000),
  });
  const j = await r.json().catch(() => ({}));
  return r.ok ? { ok: true, id: j.id as string } : { ok: false, error: `resend_${r.status}: ${JSON.stringify(j).slice(0, 200)}` };
}

// Correo de un paso de la secuencia (o del "Gracias por asistir"). Mismo diseño que la confirmación; si el equipo subió
// una FOTO para ese paso, va arriba (los videos no se mandan por correo).
async function enviarCorreoPaso(m: any, p: Paso): Promise<{ ok: boolean; id?: string; error?: string; omitido?: boolean; texto?: string }> {
  const [d] = await sql`
    select c.nombre, c.correo, c.baja_en, c.token, s.titulo, s.inicio, s.adelanto, s.material, s.media,
           exists (select 1 from comunidad.asistencias x where x.contacto_id = c.id and x.sesion_id = s.id and x.clic_en is not null) as entro,
           exists (select 1 from comunidad.miembros mi where mi.contacto_id = c.id and mi.estado = 'activo') as es_miembro
      from comunidad.contactos c join comunidad.sesiones s on s.id = ${m.sesion_id}
     where c.id = ${m.contacto_id}`;
  if (!d?.correo || d.baja_en) return { ok: false, omitido: true, error: 'sin_correo_o_baja' };
  if (p.soloSinEntrar && d.entro) return { ok: false, omitido: true, error: 'ya_entro' };
  if (!POSTERIORES.has(p.paso) && Date.now() > +new Date(d.inicio) + 40 * 60_000) return { ok: false, omitido: true, error: 'clase_pasada' };
  if (p.paso === 'calentamiento_martes' && !d.adelanto) return { ok: false, omitido: true, error: 'sin_adelanto' };
  if (POSTERIORES.has(p.paso)) {
    if (d.es_miembro) return { ok: false, omitido: true, error: 'ya_es_miembro' };
    // Un envío atrasado no debe anunciar un precio o un bono que ya venció.
    const min = (Date.now() - +new Date(d.inicio)) / 60_000;
    if ((p.paso === 'cierre_bonos' && min >= 5 * 60) || (['cierre_duda', 'cierre_precio', 'cierre_ultimas'].includes(p.paso) && min >= VENCE_MIN)) return { ok: false, omitido: true, error: 'oferta_vencida' };
    if (p.paso === 'gracias' && await ajuste('cierre_activo') === 'si') p = graciasVigente(new Date(d.inicio));
  }
  const siguiente = p.usaSiguiente ? await siguienteClase() : null;
  if (p.usaSiguiente && !siguiente) return { ok: false, omitido: true, error: 'sin_siguiente_clase' };
  const dia = new Intl.DateTimeFormat('es-MX', { timeZone: 'America/Mexico_City', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(d.inicio));
  const datos: Datos = { nombre: String(d.nombre).split(/\s+/)[0], titulo: d.titulo ?? 'la clase', adelanto: d.adelanto ?? '', material: d.material ?? '',
    dia, Dia: dia.charAt(0).toUpperCase() + dia.slice(1), siguiente: siguiente ?? undefined };
  const c = p.correo!;
  const texto = c.texto(datos);
  const url = c.boton === 'oferta' ? `${SITIO}/oferta?t=${d.token}` : c.boton === 'siguiente' ? `${SITIO}/clases/${siguiente!.slug}` : `${SITIO}/clase?t=${d.token}`;
  const boton = c.boton === 'oferta' ? 'Unirme a la comunidad' : c.boton === 'siguiente' ? 'Apartar mi lugar' : 'Entrar a la clase';
  const foto = p.foto ?? (p.media && d.media?.[p.media]?.url && d.media[p.media].tipo !== 'video' ? d.media[p.media].url : null);
  const parrafos = texto.split('\n\n').map((t) => `<p style="margin:0 0 16px;font-size:16px;line-height:1.5;color:#33475a">${esc(t).replace(/\n/g, '<br>')}</p>`).join('');
  const html = `<!doctype html><html lang="es"><body style="margin:0;background:#f3f5f8;font-family:Arial,Helvetica,sans-serif;color:#0f2233">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f5f8;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:20px;overflow:hidden">
<tr><td style="background:#0b3550;padding:22px 28px;color:#ffffff;font-size:16px;font-weight:700">Inmobiliarios <span style="color:#ff8b95">Digitales</span></td></tr>
${foto ? `<tr><td><img src="${esc(foto)}" alt="" width="560" style="display:block;width:100%;height:auto"></td></tr>` : ''}
<tr><td style="padding:28px">${parrafos}
<p style="margin:4px 0 8px"><a href="${url}" style="display:inline-block;background:#e42939;color:#ffffff;text-decoration:none;font-weight:700;padding:14px 24px;border-radius:999px">${boton}</a></p>
<p style="margin:0;font-size:13px;color:#7a8896">${url.replace('https://', '')}</p>
</td></tr>
<tr><td style="padding:18px 28px;background:#f8f9fb;font-size:12px;color:#7a8896;line-height:1.5">Recibes este correo porque te registraste en una clase de Inmobiliarios Digitales, comunidad educativa del sector inmobiliario. Si no quieres recibir más avisos, responde a este correo con la palabra "baja". <a href="${SITIO}/aviso-de-privacidad" style="color:#7a8896">Aviso de privacidad</a>.</td></tr>
</table></td></tr></table></body></html>`;
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${Deno.env.get('RESEND_API_KEY')}`, 'Content-Type': 'application/json', 'Idempotency-Key': `id-${m.id}` },
    body: JSON.stringify({ from: REMITENTE, to: [d.correo], reply_to: RESPONDER_A, subject: c.asunto(datos), html,
      text: `${texto}\n\n${boton}: ${url}\n\nInmobiliarios Digitales`, tags: [{ name: 'plantilla', value: p.paso }] }),
    signal: AbortSignal.timeout(20_000),
  });
  const j = await r.json().catch(() => ({}));
  return r.ok ? { ok: true, id: j.id as string, texto: `${c.asunto(datos)}\n\n${texto}` } : { ok: false, error: `resend_${r.status}: ${JSON.stringify(j).slice(0, 200)}` };
}

async function enviarPlantilla(m: any): Promise<{ ok: boolean; id?: string; error?: string; omitido?: boolean; texto?: string }> {
  const aj = Object.fromEntries((await sql`select clave, valor from comunidad.ajustes
                                            where clave in ('plantilla_confirmacion', 'plantilla_idioma')`).map((a) => [a.clave, a.valor]));
  if (!aj.plantilla_confirmacion) return { ok: false, omitido: true, error: 'plantilla_inactiva' };
  const [d] = await sql`
    select c.nombre, c.whatsapp, c.baja_en, s.titulo, s.inicio, r.creado_en as registrado_en,
           exists (select 1 from comunidad.eventos e where e.contacto_id = c.id and e.sesion_id = s.id and e.tipo = 'confirmo_whatsapp') as confirmo,
           exists (select 1 from comunidad.entrantes x where x.whatsapp = c.whatsapp and x.recibido_en > r.creado_en - interval '10 minutes') as escribio
      from comunidad.contactos c join comunidad.registros r on r.contacto_id = c.id join comunidad.sesiones s on s.id = r.sesion_id
     where c.id = ${m.contacto_id} and s.id = ${m.sesion_id}`;
  if (!d?.whatsapp || d.baja_en) return { ok: false, omitido: true, error: 'sin_whatsapp_o_baja' };
  if (d.confirmo || d.escribio) return { ok: false, omitido: true, error: 'ya_escribio' };
  if (new Date(d.inicio) <= new Date()) return { ok: false, omitido: true, error: 'clase_pasada' };

  const nombre = d.nombre.split(/\s+/)[0];
  const dia = fmt(new Date(d.inicio), 'America/Mexico_City', { weekday: 'long', day: 'numeric', month: 'long' });
  const r = await fetch(`${ZERNIO}/inbox/conversations`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${Deno.env.get('ZERNIO_API_KEY')}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      accountId: Deno.env.get('ZERNIO_ACCOUNT_ID'),
      participantId: d.whatsapp.replace(/\D/g, ''),
      templateName: aj.plantilla_confirmacion,
      templateLanguage: aj.plantilla_idioma || 'es_MX',
      templateParams: [nombre, d.titulo ?? 'Clase en vivo', dia],
    }),
    signal: AbortSignal.timeout(20_000),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) return { ok: false, error: `zernio_${r.status}: ${JSON.stringify(j).slice(0, 200)}` };

  // Deja el contexto para el agente: si contesta con texto libre (no con el botón), sabe que responde a esta plantilla.
  const texto = textoPlantilla(nombre, d.titulo ?? 'Clase en vivo', dia);
  const nota = `[Nota del sistema: como no había escrito tras registrarse en la página, se le envió esta plantilla de WhatsApp:\n"${texto}"\nLo que escribe a continuación es su respuesta a esa plantilla.]`;
  await sql`insert into comunidad.conversaciones (whatsapp, conversacion_id, nota_pendiente)
            values (${d.whatsapp}, ${j.data?.conversationId ?? null}, ${nota})
            on conflict (whatsapp) do update set
              conversacion_id = coalesce(excluded.conversacion_id, comunidad.conversaciones.conversacion_id),
              nota_pendiente = excluded.nota_pendiente, actualizado_en = now()`;
  return { ok: true, id: j.data?.messageId ?? null, texto };
}

// Programa la secuencia: cuando llega la hora de un paso (y hasta 15 min después), crea un mensaje pendiente por
// persona registrada antes de esa hora. No repite (uno por persona, clase y paso).
async function programarSecuencia() {
  const [a] = await sql`select valor from comunidad.ajustes where clave = 'secuencia_activa'`;
  if (a?.valor !== 'si') return 0;
  const sesiones = await sql`select id, inicio from comunidad.sesiones where inicio between now() - interval '1 hour' and now() + interval '5 days'`;
  let n = 0;
  for (const s of sesiones) {
    for (const p of SECUENCIA) {
      const t = new Date(+new Date(s.inicio) + p.desde * 60_000);
      if (Date.now() < +t || Date.now() > +t + 15 * 60_000) continue;
      const costo = p.categoria === 'MARKETING' ? 0.0397 : 0.0085;
      const r = await sql`
        insert into comunidad.mensajes (contacto_id, sesion_id, whatsapp, canal, plantilla, categoria_supuesta, ventana_supuesta, costo_supuesto_usd, estado, enviar_en, autor)
        select c.id, ${s.id}, c.whatsapp, 'whatsapp', ${p.paso}, ${p.categoria.toLowerCase()}, 'plantilla', ${costo}, 'pendiente', now(), 'sistema'
          from comunidad.registros r join comunidad.contactos c on c.id = r.contacto_id
         where r.sesion_id = ${s.id} and r.creado_en < ${t} and c.whatsapp is not null and c.baja_en is null
           and not exists (select 1 from comunidad.mensajes m where m.contacto_id = c.id and m.sesion_id = ${s.id} and m.plantilla = ${p.paso} and m.canal = 'whatsapp')
           and (${!p.soloSinEntrar} or not exists (select 1 from comunidad.asistencias x where x.contacto_id = c.id and x.sesion_id = ${s.id} and x.clic_en is not null))
        returning id`;
      n += r.length;
      if (!p.correo) continue;
      const rc = await sql`
        insert into comunidad.mensajes (contacto_id, sesion_id, canal, plantilla, estado, enviar_en, autor)
        select c.id, ${s.id}, 'email', ${p.paso}, 'pendiente', now(), 'sistema'
          from comunidad.registros r join comunidad.contactos c on c.id = r.contacto_id
         where r.sesion_id = ${s.id} and r.creado_en < ${t} and c.correo is not null and c.baja_en is null
           and not exists (select 1 from comunidad.mensajes m where m.contacto_id = c.id and m.sesion_id = ${s.id} and m.plantilla = ${p.paso} and m.canal = 'email')
           and (${!p.soloSinEntrar} or not exists (select 1 from comunidad.asistencias x where x.contacto_id = c.id and x.sesion_id = ${s.id} and x.clic_en is not null))
        returning id`;
      n += rc.length;
    }
  }
  return n;
}

// Programa el cierre: igual que la semana, pero para clases que ya se dieron y se marcaron como finalizadas.
async function programarCierre() {
  if (await ajuste('cierre_activo') !== 'si') return 0;
  const sesiones = await sql`select id, inicio from comunidad.sesiones where finalizada_en is not null and inicio between now() - interval '4 days' and now()`;
  let n = 0;
  for (const s of sesiones) {
    for (const p of CIERRE) {
      const t = new Date(+new Date(s.inicio) + p.desde * 60_000);
      if (Date.now() < +t || Date.now() > +t + 15 * 60_000) continue;
      for (const canal of ['whatsapp', 'email']) {
        if (canal === 'whatsapp' ? p.soloCorreo : !p.correo) continue;
        const wa = canal === 'whatsapp';
        const r = await sql`
          insert into comunidad.mensajes (contacto_id, sesion_id, whatsapp, canal, plantilla, categoria_supuesta, ventana_supuesta, costo_supuesto_usd, estado, enviar_en, autor)
          select c.id, ${s.id}, case when ${wa}::boolean then c.whatsapp end, ${canal}, ${p.paso}, ${wa ? 'marketing' : null}, ${wa ? 'plantilla' : null}, ${wa ? 0.0397 : null}, 'pendiente', now(), 'sistema'
            from comunidad.registros r join comunidad.contactos c on c.id = r.contacto_id
           where r.sesion_id = ${s.id} and c.baja_en is null
             and case when ${wa}::boolean then c.whatsapp is not null else c.correo is not null end
             and (${p.publico !== 'falto'}::boolean) = exists (select 1 from comunidad.asistencias a where a.contacto_id = c.id and a.sesion_id = ${s.id} and (a.clic_en is not null or coalesce(a.minutos, 0) > 0))
             and (${p.publico !== 'abrio_oferta'}::boolean or exists (select 1 from comunidad.eventos e where e.contacto_id = c.id and e.sesion_id = ${s.id} and e.tipo in ('abrio_oferta', 'clic_pago')))
             and (not ${!!p.usaSiguiente}::boolean or not exists (select 1 from comunidad.registros r2 join comunidad.sesiones s2 on s2.id = r2.sesion_id where r2.contacto_id = c.id and s2.inicio > now()))
             and not exists (select 1 from comunidad.miembros mi where mi.contacto_id = c.id and mi.estado = 'activo')
             and not exists (select 1 from comunidad.mensajes m where m.contacto_id = c.id and m.sesion_id = ${s.id} and m.plantilla = ${p.paso} and m.canal = ${canal})
          returning id`;
        n += r.length;
      }
    }
  }
  return n;
}

// ---- Miembros: bienvenida (la encola id-panel al marcar la compra) y avisos de la sesión del jueves.
const MIEMBROS = {
  bienvenida: { plantilla: 'id_bienvenida_miembro',
    texto: '¡Ya eres parte de la comunidad, {{1}}! 🙌 Tu lugar está activo.\n\nEntra aquí y preséntate: {{2}}\n\nNos vemos cada jueves a las 7:00 pm (CDMX). El mismo jueves te mando por aquí el enlace de la sesión.' },
  sesion: { plantilla: 'id_sesion_jueves',
    texto: 'Hola {{1}}, en 10 minutos empieza la sesión de la comunidad.\n\nEntra aquí: {{2}}\n\nTen a la mano tus dudas y lo que llevas avanzado.' },
};
async function programarMiembros() {
  if (await ajuste('comunidad_activa') !== 'si' || !(await ajuste('comunidad_meet_url'))) return 0;
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City', year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  const hoy = `${p.year}-${p.month}-${p.day}`, min = Number(p.hour) * 60 + Number(p.minute);
  if (p.weekday !== 'Thu' || (await ajuste('comunidad_sin_sesion')).split(',').map((x: string) => x.trim()).includes(hoy)) return 0;
  // Los avisos solo sirven antes de empezar: 10:00 am correo, 6:50 pm WhatsApp.
  const paso = min >= 600 && min < 615 ? ['email', 'miembro_hoy'] : min >= 1130 && min < 1140 ? ['whatsapp', 'miembro_sesion'] : null;
  if (!paso) return 0;
  const wa = paso[0] === 'whatsapp';
  const r = await sql`
    insert into comunidad.mensajes (contacto_id, whatsapp, canal, plantilla, categoria_supuesta, ventana_supuesta, costo_supuesto_usd, estado, enviar_en, autor)
    select c.id, case when ${wa}::boolean then c.whatsapp end, ${paso[0]}, ${paso[1]}, ${wa ? 'utility' : null}, ${wa ? 'plantilla' : null}, ${wa ? 0.0085 : null}, 'pendiente', now(), 'sistema'
      from comunidad.miembros mi join comunidad.contactos c on c.id = mi.contacto_id
     where mi.estado = 'activo' and c.baja_en is null and case when ${wa}::boolean then c.whatsapp is not null else c.correo is not null end
       and not exists (select 1 from comunidad.mensajes m where m.contacto_id = c.id and m.plantilla = ${paso[1]} and m.canal = ${paso[0]} and m.enviar_en > now() - interval '20 hours')
    returning id`;
  return r.length;
}
async function enviarMiembro(m: any): Promise<{ ok: boolean; id?: string; error?: string; omitido?: boolean; texto?: string; ventana?: boolean }> {
  const [d] = await sql`
    select c.nombre, c.whatsapp, c.correo, c.baja_en, mi.bonos, mi.plan, mi.estado, v.conversacion_id,
           (select max(recibido_en) from comunidad.entrantes e where e.whatsapp = c.whatsapp) as ultimo_entrante
      from comunidad.miembros mi join comunidad.contactos c on c.id = mi.contacto_id
      left join comunidad.conversaciones v on v.whatsapp = c.whatsapp where c.id = ${m.contacto_id}`;
  if (!d || d.estado !== 'activo' || (d.baja_en && m.plantilla !== 'bienvenida_miembro')) return { ok: false, omitido: true, error: 'no_es_miembro_o_baja' };
  const nombre = String(d.nombre).split(/\s+/)[0];
  const [acceso, sala, bonos] = [await ajuste('comunidad_acceso_url'), await ajuste('comunidad_meet_url'), await ajuste('comunidad_bonos_url')];
  if (m.canal === 'email') {
    if (!d.correo) return { ok: false, omitido: true, error: 'sin_correo' };
    const hola = m.plantilla === 'bienvenida_miembro';
    const url = hola ? acceso : sala;
    if (!url) return { ok: false, error: hola ? 'falta_comunidad_acceso_url' : 'falta_comunidad_meet_url' };
    const asunto = hola ? 'Tu acceso a la comunidad de Inmobiliarios Digitales' : 'Hoy, 7:00 pm (CDMX): sesión de la comunidad';
    const texto = hola
      ? `¡Ya eres parte de la comunidad, ${nombre}! Tu lugar está activo.\n\nTres cosas para empezar:\n\n1. Entra a la comunidad y preséntate: qué vendes, en qué ciudad y qué quieres resolver primero.\n2. Empieza por el módulo 1 y haz el primer paso en tu negocio.\n3. Aparta los jueves a las 7:00 pm (CDMX) y llega con tus dudas. Ese día te mandamos el enlace.${d.plan === 'mensual' ? '' : '\n\nEl acceso a tu CRM te llega en un correo aparte.'}${d.bonos ? `\n\nTus 3 bonos están aquí: ${bonos}` : ''}\n\n¿Alguna duda? Responde a este correo.`
      : `Hola ${nombre}, hoy a las 7:00 pm (CDMX) es la sesión de la comunidad.\n\nTrae las dudas que te salieron al implementar y lo que quieras revisar: tu anuncio, tu página o tu seguimiento.\n\nEntra con este botón a las 7:00:`;
    const boton = hola ? 'Entrar a la comunidad' : 'Entrar a la sesión';
    const cuerpo = esc(texto).split('\n\n').map((t) => `<p style="margin:0 0 16px;font-size:16px;line-height:1.5;color:#33475a">${t.replace(/\n/g, '<br>')}</p>`).join('');
    const html = `<!doctype html><html lang="es"><body style="margin:0;background:#f3f5f8;font-family:Arial,Helvetica,sans-serif;color:#0f2233"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f5f8;padding:24px 12px"><tr><td align="center"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:20px;overflow:hidden"><tr><td style="background:#0b3550;padding:22px 28px;color:#ffffff;font-size:16px;font-weight:700">Inmobiliarios <span style="color:#ff8b95">Digitales</span></td></tr><tr><td style="padding:28px">${cuerpo}<p style="margin:4px 0 8px"><a href="${esc(url)}" style="display:inline-block;background:#e42939;color:#ffffff;text-decoration:none;font-weight:700;padding:14px 24px;border-radius:999px">${boton}</a></p></td></tr><tr><td style="padding:18px 28px;background:#f8f9fb;font-size:12px;color:#7a8896;line-height:1.5">Recibes este correo porque eres miembro de la comunidad de Inmobiliarios Digitales. <a href="${SITIO}/aviso-de-privacidad" style="color:#7a8896">Aviso de privacidad</a>.</td></tr></table></td></tr></table></body></html>`;
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST', headers: { Authorization: `Bearer ${Deno.env.get('RESEND_API_KEY')}`, 'Content-Type': 'application/json', 'Idempotency-Key': `id-${m.id}` },
      body: JSON.stringify({ from: REMITENTE, to: [d.correo], reply_to: RESPONDER_A, subject: asunto, html, text: `${texto}\n\n${boton}: ${url}`, tags: [{ name: 'plantilla', value: m.plantilla }] }),
      signal: AbortSignal.timeout(20_000),
    });
    const j = await r.json().catch(() => ({}));
    return r.ok ? { ok: true, id: j.id, texto: `${asunto}\n\n${texto}` } : { ok: false, error: `resend_${r.status}: ${JSON.stringify(j).slice(0, 200)}` };
  }
  if (!d.whatsapp) return { ok: false, omitido: true, error: 'sin_whatsapp' };
  const def = m.plantilla === 'bienvenida_miembro' ? MIEMBROS.bienvenida : MIEMBROS.sesion;
  const vars = [nombre, m.plantilla === 'bienvenida_miembro' ? acceso : sala];
  if (!vars[1]) return { ok: false, error: 'falta_enlace_en_ajustes' };
  const texto = llenar(def.texto, vars);
  const ventana = !!d.conversacion_id && !!d.ultimo_entrante && Date.now() - +new Date(d.ultimo_entrante) < 23 * 3600_000;
  const r = await fetch(ventana ? `${ZERNIO}/inbox/conversations/${encodeURIComponent(d.conversacion_id)}/messages` : `${ZERNIO}/inbox/conversations`, {
    method: 'POST', signal: AbortSignal.timeout(30_000),
    headers: { Authorization: `Bearer ${Deno.env.get('ZERNIO_API_KEY')}`, 'Content-Type': 'application/json', 'Idempotency-Key': `id-${m.id}` },
    body: JSON.stringify(ventana ? { accountId: Deno.env.get('ZERNIO_ACCOUNT_ID'), message: texto }
      : { accountId: Deno.env.get('ZERNIO_ACCOUNT_ID'), participantId: d.whatsapp.replace(/\D/g, ''), templateName: def.plantilla, templateLanguage: 'es_MX', templateParams: vars }),
  });
  const j = await r.json().catch(() => ({}));
  return r.ok ? { ok: true, id: j.data?.messageId ?? j.data?.id ?? j.messageId ?? j.id ?? null, texto, ventana } : { ok: false, error: `zernio_${r.status}: ${JSON.stringify(j).slice(0, 200)}` };
}

async function enviarPaso(m: any, p: Paso): Promise<{ ok: boolean; id?: string; error?: string; omitido?: boolean; texto?: string; ventana?: boolean }> {
  const [d] = await sql`
    select c.nombre, c.whatsapp, c.baja_en, c.token, s.titulo, s.inicio, s.adelanto, s.material, s.media, v.conversacion_id,
           (select max(recibido_en) from comunidad.entrantes e where e.whatsapp = c.whatsapp) as ultimo_entrante,
           exists (select 1 from comunidad.asistencias x where x.contacto_id = c.id and x.sesion_id = s.id and x.clic_en is not null) as entro,
           exists (select 1 from comunidad.miembros mi where mi.contacto_id = c.id and mi.estado = 'activo') as es_miembro
      from comunidad.contactos c join comunidad.sesiones s on s.id = ${m.sesion_id}
      left join comunidad.conversaciones v on v.whatsapp = c.whatsapp
     where c.id = ${m.contacto_id}`;
  if (!d?.whatsapp || d.baja_en) return { ok: false, omitido: true, error: 'sin_whatsapp_o_baja' };
  if (p.soloSinEntrar && d.entro) return { ok: false, omitido: true, error: 'ya_entro' };
  if (!POSTERIORES.has(p.paso) && Date.now() > +new Date(d.inicio) + 40 * 60_000) return { ok: false, omitido: true, error: 'clase_pasada' };
  if (p.paso === 'calentamiento_martes' && !d.adelanto) return { ok: false, omitido: true, error: 'sin_adelanto' };
  if (POSTERIORES.has(p.paso)) {
    if (d.es_miembro) return { ok: false, omitido: true, error: 'ya_es_miembro' };
    // Un envío atrasado no debe anunciar un precio o un bono que ya venció.
    const min = (Date.now() - +new Date(d.inicio)) / 60_000;
    if ((p.paso === 'cierre_bonos' && min >= 5 * 60) || (['cierre_duda', 'cierre_precio', 'cierre_ultimas'].includes(p.paso) && min >= VENCE_MIN)) return { ok: false, omitido: true, error: 'oferta_vencida' };
    if (p.paso === 'gracias' && await ajuste('cierre_activo') === 'si') p = graciasVigente(new Date(d.inicio));
  }
  const siguiente = p.usaSiguiente ? await siguienteClase() : null;
  if (p.usaSiguiente && !siguiente) return { ok: false, omitido: true, error: 'sin_siguiente_clase' };

  if (p.sinMaterial && !d.material) p = { ...p, ...p.sinMaterial };
  // Día de la clase en palabras ("martes 15 de diciembre"), para las plantillas que lo llevan como variable.
  const dia = new Intl.DateTimeFormat('es-MX', { timeZone: 'America/Mexico_City', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(d.inicio));
  const vars = p.vars({ nombre: String(d.nombre).split(/\s+/)[0], titulo: d.titulo ?? 'la clase', adelanto: d.adelanto ?? '', material: d.material ?? '', dia, Dia: dia.charAt(0).toUpperCase() + dia.slice(1), siguiente: siguiente ?? undefined });
  const enlace = `${SITIO}/clase?t=${d.token}`;
  // Foto o video que subió el equipo para ese paso; si no hay, sale la versión sin encabezado (`_texto`).
  const media = p.foto ? { url: p.foto, tipo: 'image' } : p.media && d.media?.[p.media]?.url ? d.media[p.media] : null;
  const ofertaUrl = `${SITIO}/oferta?t=${d.token}`;
  const cuerpo = llenar(p.texto, vars);
  const cab = { Authorization: `Bearer ${Deno.env.get('ZERNIO_API_KEY')}`, 'Content-Type': 'application/json', 'Idempotency-Key': `id-${m.id}` };
  const cuenta = Deno.env.get('ZERNIO_ACCOUNT_ID');
  // Ventana abierta (nos escribió hace menos de 23 h): mensaje normal, más barato y sin plantilla.
  const ventana = !!d.conversacion_id && !!d.ultimo_entrante && Date.now() - +new Date(d.ultimo_entrante) < 23 * 3600_000;
  let r: Response, texto: string;
  if (ventana) {
    texto = p.boton === 'url' ? `${cuerpo}\n${enlace}` : p.boton === 'oferta' ? `${cuerpo}\n${ofertaUrl}` : cuerpo;
    r = await fetch(`${ZERNIO}/inbox/conversations/${encodeURIComponent(d.conversacion_id)}/messages`, {
      method: 'POST', headers: cab, signal: AbortSignal.timeout(30_000),
      body: JSON.stringify({
        accountId: cuenta, message: texto,
        ...(media ? { attachmentUrl: media.url, attachmentType: media.tipo } : {}),
        ...(p.boton && RAPIDAS[p.boton] ? { buttons: [{ type: 'postback', title: RAPIDAS[p.boton], payload: p.boton }] } : {}),
      }),
    });
  } else {
    texto = cuerpo + (p.boton === 'url' ? '\n\n[Botón: Entrar a la clase]' : p.boton === 'oferta' ? '\n\n[Botón: Unirme a la comunidad]' : p.boton ? `\n\n[Botón: ${RAPIDAS[p.boton]}]` : '');
    r = await fetch(`${ZERNIO}/inbox/conversations`, {
      method: 'POST', headers: cab, signal: AbortSignal.timeout(30_000),
      body: JSON.stringify({
        accountId: cuenta, participantId: d.whatsapp.replace(/\D/g, ''),
        templateName: p.media ? `${p.plantilla}_${media ? (media.tipo === 'video' ? 'video' : 'foto') : 'texto'}` : p.plantilla,
        templateLanguage: 'es_MX',
        templateParams: [...vars, ...(p.boton === 'url' || p.boton === 'oferta' ? [d.token] : [])],
        ...(media ? { headerMedia: { type: media.tipo, link: media.url } } : {}),
      }),
    });
  }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) return { ok: false, error: `zernio_${r.status}: ${JSON.stringify(j).slice(0, 200)}` };

  // Contexto para el agente: si contesta, sabe qué le mandamos (se acumula hasta que escriba).
  const nota = `[Nota del sistema: el ${new Intl.DateTimeFormat('es-MX', { timeZone: 'America/Mexico_City', weekday: 'long', hour: 'numeric', minute: '2-digit' }).format(new Date())} se le envió este mensaje automático de WhatsApp:\n"${texto}"]`;
  await sql`insert into comunidad.conversaciones (whatsapp, conversacion_id, nota_pendiente)
            values (${d.whatsapp}, ${j.data?.conversationId ?? null}, ${nota})
            on conflict (whatsapp) do update set
              conversacion_id = coalesce(excluded.conversacion_id, comunidad.conversaciones.conversacion_id),
              nota_pendiente = coalesce(comunidad.conversaciones.nota_pendiente || E'\n\n', '') || excluded.nota_pendiente, actualizado_en = now()`;
  return { ok: true, id: j.data?.messageId ?? j.data?.id ?? j.messageId ?? j.id ?? null, texto, ventana };
}

Deno.serve(async (req) => {
  const [s] = await sql`select decrypted_secret as v from vault.decrypted_secrets where name = 'id_cron'`;
  if (!s?.v || req.headers.get('x-cron-secret') !== s.v) return new Response('no', { status: 401 });

  // Alta y estado de la plantilla en Meta vía Zernio: { "plantilla": "crear" | "estado" }.
  const cuerpo = await req.json().catch(() => ({}));
  if (cuerpo.plantilla === 'crear' || cuerpo.plantilla === 'estado') {
    const cab = { Authorization: `Bearer ${Deno.env.get('ZERNIO_API_KEY')}`, 'Content-Type': 'application/json' };
    const cuenta = Deno.env.get('ZERNIO_ACCOUNT_ID')!;
    const r = cuerpo.plantilla === 'crear'
      ? await fetch(`${ZERNIO}/whatsapp/templates`, { method: 'POST', headers: cab, body: JSON.stringify({ accountId: cuenta, ...PLANTILLA_CONFIRMACION }) })
      : await fetch(`${ZERNIO}/whatsapp/templates?accountId=${cuenta}&name=${PLANTILLA_CONFIRMACION.name}`, { headers: cab });
    return Response.json({ status: r.status, respuesta: await r.json().catch(() => null) });
  }

  // Alta y estado de las plantillas de la secuencia: { "secuencia": "crear" | "estado" }.
  if (cuerpo.secuencia === 'crear' || cuerpo.secuencia === 'estado') {
    const cab = { Authorization: `Bearer ${Deno.env.get('ZERNIO_API_KEY')}`, 'Content-Type': 'application/json' };
    const cuenta = Deno.env.get('ZERNIO_ACCOUNT_ID')!;
    const res: Record<string, unknown> = {};
    for (const def of plantillasSecuencia()) {
      if (cuerpo.solo && !cuerpo.solo.includes(def.name)) continue;
      const r = cuerpo.secuencia === 'crear'
        ? await fetch(`${ZERNIO}/whatsapp/templates`, { method: 'POST', headers: cab, body: JSON.stringify({ accountId: cuenta, ...def }) })
        : await fetch(`${ZERNIO}/whatsapp/templates?accountId=${cuenta}&name=${def.name}`, { headers: cab });
      const j = await r.json().catch(() => null);
      res[def.name] = cuerpo.secuencia === 'crear' ? { status: r.status, respuesta: j }
        : { status: r.status, estado: (j?.templates ?? j?.data ?? [])?.[0]?.status ?? j, categoria: (j?.templates ?? j?.data ?? [])?.[0]?.category };
    }
    return Response.json(res);
  }

  // Diagnóstico de solo lectura en Zernio (estado de mensajes y plantillas): { "consulta": "/inbox/conversations/…/messages" }.
  if (typeof cuerpo.consulta === 'string' && /^\/(inbox|whatsapp)\/[\w\/?=&.-]+$/.test(cuerpo.consulta)) {
    const sep = cuerpo.consulta.includes('?') ? '&' : '?';
    const r = await fetch(`${ZERNIO}${cuerpo.consulta}${sep}accountId=${Deno.env.get('ZERNIO_ACCOUNT_ID')}`, { headers: { Authorization: `Bearer ${Deno.env.get('ZERNIO_API_KEY')}` } });
    return Response.json({ status: r.status, respuesta: await r.json().catch(() => null) });
  }

  const programados = await programarSecuencia() + await programarCierre() + await programarMiembros();

  // Toma un lote y lo marca para que otra ejecución no lo repita.
  const lote = await sql`
    update comunidad.mensajes set estado = 'enviando', actualizado_en = now()
     where id in (select id from comunidad.mensajes
                   where estado = 'pendiente' and enviar_en <= now() and canal in ('email', 'whatsapp')
                   order by enviar_en limit 120 for update skip locked)
    returning *`;

  // De 8 en 8: los mensajes en vivo (7:00, 7:10, 7:25) tienen que salir en un par de minutos aunque haya cientos.
  let ok = 0, fallidos = 0;
  const cola = [...lote];
  await Promise.all(Array.from({ length: 8 }, async () => { for (let m = cola.shift(); m; m = cola.shift()) await procesar(m); }));
  async function procesar(m: any) {
    let r: { ok: boolean; id?: string; error?: string; omitido?: boolean; texto?: string; ventana?: boolean };
    const paso = PASOS.find((p) => p.paso === m.plantilla);
    try {
      r = /^(bienvenida_miembro|miembro_)/.test(m.plantilla ?? '') ? await enviarMiembro(m)
        : m.canal !== 'whatsapp' ? (paso?.correo ? await enviarCorreoPaso(m, paso) : await enviarCorreo(m))
        : paso ? await enviarPaso(m, paso) : await enviarPlantilla(m);
    } catch (e) { r = { ok: false, error: (e as Error).message }; }
    if (r.ok) ok++; else if (!r.omitido) fallidos++;
    const estado = r.ok ? 'enviado' : r.omitido ? 'omitido' : 'fallido';
    await sql`update comunidad.mensajes set estado = ${estado}, proveedor_id = ${r.id ?? null}, texto = coalesce(${r.texto ?? null}, texto),
              costo_supuesto_usd = ${r.omitido ? 0 : r.ventana ? 0.0085 : m.costo_supuesto_usd},
              categoria_supuesta = ${r.ventana ? 'service' : m.categoria_supuesta}, ventana_supuesta = ${r.ventana ? 'servicio' : m.ventana_supuesta},
              error = ${r.error ?? null}, enviado_en = ${r.ok ? new Date() : null}, actualizado_en = now() where id = ${m.id}`;
  }
  const revisados = await revisarEntregas();
  return Response.json({ programados, procesados: lote.length, ok, fallidos, revisados });
});

// Zernio acepta la plantilla aunque Meta la rechace después (p. ej. pago pendiente): revisa la entrega real de las
// plantillas enviadas en las últimas 2 h y actualiza estado y error (lo que ve el panel).
async function revisarEntregas() {
  const pend = await sql`
    select m.id, m.proveedor_id, v.conversacion_id from comunidad.mensajes m
      join comunidad.conversaciones v on v.whatsapp = m.whatsapp
     where m.canal = 'whatsapp' and m.plantilla is not null and m.estado in ('enviado', 'entregado')
       and m.enviado_en > now() - interval '2 hours' and m.proveedor_id is not null and v.conversacion_id is not null
     limit 20`;
  let n = 0;
  for (const m of pend) {
    const r = await fetch(`${ZERNIO}/inbox/conversations/${m.conversacion_id}/messages?accountId=${Deno.env.get('ZERNIO_ACCOUNT_ID')}`,
      { headers: { Authorization: `Bearer ${Deno.env.get('ZERNIO_API_KEY')}` }, signal: AbortSignal.timeout(15_000) }).catch(() => null);
    const j = await r?.json().catch(() => null);
    const msg = (j?.messages ?? []).find((x: any) => x.id === m.proveedor_id);
    if (!msg?.deliveryStatus) continue;
    const estado = ({ delivered: 'entregado', read: 'leido', failed: 'fallido' } as Record<string, string>)[msg.deliveryStatus];
    if (!estado) continue;
    const error = msg.deliveryError ? `${msg.deliveryError.code ?? ''} ${msg.deliveryError.title ?? msg.deliveryError.message ?? ''}`.trim() : null;
    await sql`update comunidad.mensajes set estado = ${estado}, error = ${error}, costo_supuesto_usd = ${estado === 'fallido' ? 0 : sql`costo_supuesto_usd`},
              actualizado_en = now() where id = ${m.id}`;
    n++;
  }
  return n;
}
