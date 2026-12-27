// Fuente única de datos del sitio. Edita aquí; el resto de páginas lo lee.

// La clase es todos los martes a las 7:00 pm (CDMX).
export const DIA = 'martes';
export const DIA_CAP = 'Martes';
const WEEKDAY = 2;

export const SITE = {
  name: 'Inmobiliarios Digitales',
  url: 'https://inmobiliariosdigitales.com',
  title: 'Inmobiliarios Digitales | Clases de IA para vender inmuebles',
  description:
    `Clases en vivo y gratis cada ${DIA} sobre IA, publicidad y ventas inmobiliarias para asesores, brokers, inmobiliarias y desarrolladores de México y LATAM.`,
  host: { name: 'Rodrigo Canseco', url: 'https://rodrigocanseco.com' },
  // Número de WhatsApp comercial con lada, sin + ni espacios (ej. 5217711234567). Vacío = se ocultan los botones de WhatsApp.
  whatsapp: '525594486140',
  email: 'contacto@canseco.mx',
  social: {
    instagram: '',
    youtube: '',
    linkedin: '',
  },
  // GTM opcional (vacío = no se carga).
  gtmId: '',
  gtmLoader: 'https://www.googletagmanager.com',
};

// Clase en vivo: todos los martes a las 7:00 pm, hora del centro de México.
export const CLASE = {
  weekday: WEEKDAY,
  dia: DIA,
  Dia: DIA_CAP,
  hour: 19,
  minute: 0,
  durationMin: 90,
  timeZone: 'America/Mexico_City',
  // Primera clase de la comunidad y semanas sin clase (cualquier fecha de esa semana, AAAA-MM-DD).
  inicio: '2026-10-15',
  sinClase: ['2026-12-29'] as string[],
  // Dónde se transmite (se muestra en el sitio). El enlace se envía al registrarse.
  plataforma: 'En vivo por Google Meet',
  temaPorDefecto: {
    titulo: 'IA y ventas inmobiliarias: lo que está funcionando esta semana',
    descripcion:
      'Casos reales de pauta, agentes de IA en WhatsApp y seguimiento comercial. Sales con algo que puedes aplicar al día siguiente.',
  },
};

// Temas por fecha (AAAA-MM-DD, hora de CDMX). Si una fecha no tiene tema, se usa el de por defecto.
export const TEMAS: Record<string, { titulo: string; descripcion: string }> = {
  // '2026-10-08': { titulo: '…', descripcion: '…' },
};

// Países para mostrar la hora de la clase (la clase es a las 7:00 pm del centro de México).
// Se agrupan solos por hora; las banderas están en /public/flags/<code>.png.
export const PAISES = [
  { code: 'mx', pais: 'México (centro)', tz: 'America/Mexico_City' },
  { code: 'gt', pais: 'Guatemala', tz: 'America/Guatemala' },
  { code: 'sv', pais: 'El Salvador', tz: 'America/El_Salvador' },
  { code: 'hn', pais: 'Honduras', tz: 'America/Tegucigalpa' },
  { code: 'ni', pais: 'Nicaragua', tz: 'America/Managua' },
  { code: 'cr', pais: 'Costa Rica', tz: 'America/Costa_Rica' },
  { code: 'co', pais: 'Colombia', tz: 'America/Bogota' },
  { code: 'pe', pais: 'Perú', tz: 'America/Lima' },
  { code: 'ec', pais: 'Ecuador', tz: 'America/Guayaquil' },
  { code: 'pa', pais: 'Panamá', tz: 'America/Panama' },
  { code: 've', pais: 'Venezuela', tz: 'America/Caracas' },
  { code: 'bo', pais: 'Bolivia', tz: 'America/La_Paz' },
  { code: 'do', pais: 'Rep. Dominicana', tz: 'America/Santo_Domingo' },
  { code: 'pr', pais: 'Puerto Rico', tz: 'America/Puerto_Rico' },
  { code: 'cl', pais: 'Chile', tz: 'America/Santiago' },
  { code: 'ar', pais: 'Argentina', tz: 'America/Argentina/Buenos_Aires' },
  { code: 'uy', pais: 'Uruguay', tz: 'America/Montevideo' },
  { code: 'py', pais: 'Paraguay', tz: 'America/Asuncion' },
  { code: 'us', pais: 'EE. UU. (Pacífico: Los Ángeles)', tz: 'America/Los_Angeles' },
  { code: 'us', pais: 'EE. UU. (Centro: Texas, Chicago)', tz: 'America/Chicago' },
  { code: 'us', pais: 'EE. UU. (Este: Nueva York, Miami)', tz: 'America/New_York' },
];

// Ladas permitidas en el registro (Latinoamérica y Estados Unidos). tz = zonas que preseleccionan ese país.
export const LADAS = [
  { pais: 'México', lada: '52', flag: '🇲🇽', tz: ['America/Mexico_City', 'America/Monterrey', 'America/Cancun', 'America/Tijuana', 'America/Hermosillo', 'America/Mazatlan', 'America/Chihuahua', 'America/Merida', 'America/Matamoros', 'America/Bahia_Banderas'] },
  { pais: 'Argentina', lada: '54', flag: '🇦🇷', tz: ['America/Argentina/Buenos_Aires', 'America/Argentina/Cordoba', 'America/Argentina/Mendoza'] },
  { pais: 'Bolivia', lada: '591', flag: '🇧🇴', tz: ['America/La_Paz'] },
  { pais: 'Chile', lada: '56', flag: '🇨🇱', tz: ['America/Santiago'] },
  { pais: 'Colombia', lada: '57', flag: '🇨🇴', tz: ['America/Bogota'] },
  { pais: 'Costa Rica', lada: '506', flag: '🇨🇷', tz: ['America/Costa_Rica'] },
  { pais: 'Ecuador', lada: '593', flag: '🇪🇨', tz: ['America/Guayaquil'] },
  { pais: 'Estados Unidos', lada: '1', flag: '🇺🇸', tz: ['America/New_York', 'America/Chicago', 'America/Denver', 'America/Phoenix', 'America/Los_Angeles', 'America/Detroit', 'America/Indiana/Indianapolis', 'America/Anchorage', 'Pacific/Honolulu'] },
  { pais: 'El Salvador', lada: '503', flag: '🇸🇻', tz: ['America/El_Salvador'] },
  { pais: 'Guatemala', lada: '502', flag: '🇬🇹', tz: ['America/Guatemala'] },
  { pais: 'Honduras', lada: '504', flag: '🇭🇳', tz: ['America/Tegucigalpa'] },
  { pais: 'Nicaragua', lada: '505', flag: '🇳🇮', tz: ['America/Managua'] },
  { pais: 'Panamá', lada: '507', flag: '🇵🇦', tz: ['America/Panama'] },
  { pais: 'Paraguay', lada: '595', flag: '🇵🇾', tz: ['America/Asuncion'] },
  { pais: 'Perú', lada: '51', flag: '🇵🇪', tz: ['America/Lima'] },
  { pais: 'Rep. Dominicana', lada: '1', flag: '🇩🇴', tz: ['America/Santo_Domingo'] },
  { pais: 'Uruguay', lada: '598', flag: '🇺🇾', tz: ['America/Montevideo'] },
  { pais: 'Venezuela', lada: '58', flag: '🇻🇪', tz: ['America/Caracas'] },
];

export const RECIBES = [
  { t: `Una clase en vivo cada ${DIA}`, d: '90 minutos prácticos sobre IA, pauta y ventas inmobiliarias, con preguntas en vivo al final.' },
  { t: 'Historial de clases', d: 'Todas las clases quedan en el historial: de qué trató cada una y cuál sigue.' },
  { t: 'Casos y herramientas', d: 'Casos reales con números, prompts y flujos que puedes aplicar en tu inmobiliaria al día siguiente.' },
]

// Comunidad privada (de pago). En el sitio público no se escribe el precio: solo en /oferta.
export const COMUNIDAD = { dia: 'jueves', weekday: 4, hour: 19, minute: 0, hora: '7:00 pm' };

export const TOPICOS = ['Agentes de IA en WhatsApp', 'Pauta en Meta y TikTok', 'Seguimiento y CRM', 'Atribución de ventas', 'Contenido con IA', 'Mercado inmobiliario'];

export const PERFILES = [
  { t: 'Asesores', d: 'Para atender más rápido, dar mejor seguimiento y cerrar más con las mismas horas.' },
  { t: 'Brokers e inmobiliarias', d: 'Para que tu equipo trabaje con un método y sepas qué genera cada venta.' },
  { t: 'Desarrolladores', d: 'Para comercializar tu proyecto con datos: pauta, atención y atribución hasta la venta.' },
  { t: 'Equipos comerciales', d: 'Para gerentes que quieren medir a su equipo por conversaciones calificadas, no por leads.' },
];

// "¿Te suena?": escenas concretas del día a día (modelo: webinars de Marblism, revisado 26-nov-2026).
export const ESCENAS = [
  { tag: '11:47 pm', d: 'Un prospecto pregunta el precio por WhatsApp. Le contestas a las 9 de la mañana y ya agendó en otro desarrollo.' },
  { tag: 'Le escribió a cinco', d: 'El mismo prospecto le preguntó a cinco asesores por propiedades parecidas. Se quedó con el que contestó primero.' },
  { tag: 'Se enfrió', d: '"Le doy seguimiento el lunes." Llegó el lunes, luego el viernes, y ya no contestó.' },
  { tag: 'Leads baratísimos', d: 'El reporte dice que cada lead te sale baratísimo. Las ventas no se mueven y nadie sabe por qué.' },
  { tag: '¿Qué anuncio vendió?', d: 'Pagaste la pauta del mes y no sabes qué anuncio trajo la venta. El mes siguiente repites a ciegas.' },
  { tag: '"Son leads basura"', d: 'Los asesores culpan a los prospectos, marketing culpa a los asesores y nadie mide en qué paso se pierden.' },
];

// Trayectoria del ponente en la página de registro (los mismos datos del inicio).
export const TRAYECTORIA = {
  cargo: 'Especialista en marketing inmobiliario e IA desde 2016.',
  datos: [
    { n: 'Top 3', t: 'en ventas de Mérida, dos años seguidos (Softec)' },
    { n: '9 de 10', t: 'casas de ~US$1 M vendidas desde preventa, en 13 meses' },
  ],
};

// "Si no vas / Si vas", en la página de registro de la clase.
export const SI_NO_VAS = [
  'Sigues pagando por leads sin saber en qué paso se pierden.',
  'El prospecto de las 11 de la noche se lo queda quien contesta primero.',
  'La IA se queda en algo que ves en redes, no en tu operación.',
  'Sigues preguntándote cómo le hacen los que sí venden con IA.',
];
export const SI_VAS = [
  'Ves un caso real, con números, del anuncio a la cita.',
  'Sabes qué atender primero: respuesta, seguimiento, calificación o medición.',
  'Te llevas algo que puedes aplicar al día siguiente en tu inmobiliaria.',
  'Haces tus preguntas en vivo, sobre tu caso.',
];

export const PASOS = [
  { t: 'Reserva tu lugar', d: 'Te registras en un minuto. Es gratis.' },
  { t: 'Confirma por WhatsApp', d: 'Ahí recibes tu enlace de acceso y los recordatorios.' },
  { t: `Conéctate el ${DIA}`, d: '90 minutos prácticos a las 7:00 pm (CDMX), con preguntas en vivo al final.' },
];

export const FAQ = [
  { q: '¿Qué es Inmobiliarios Digitales?', a: `Es una comunidad educativa del sector inmobiliario de México y Latinoamérica. Cada ${DIA} damos una clase en vivo y gratuita sobre inteligencia artificial, publicidad digital y ventas inmobiliarias. Además hay una comunidad privada, de pago, que se reúne en vivo los ${COMUNIDAD.dia}.` },
  { q: '¿Cuánto cuesta?', a: `La clase en vivo de los ${DIA} es gratis; solo necesitas registrarte para recibir el enlace. La comunidad privada, que se reúne los ${COMUNIDAD.dia}, tiene costo.` },
  { q: '¿Cómo entro a la comunidad privada?', a: `Primero toma la clase gratis del ${DIA}. Al final te explicamos cómo funciona la comunidad y cómo unirte.` },
  { q: '¿A qué hora es?', a: `Todos los ${DIA} a las 7:00 pm, hora del centro de México. En cada clase ves la hora de tu país: 8:00 pm en Colombia y Perú, 10:00 pm en Argentina y Chile, por ejemplo.` },
  { q: '¿Cómo me llega el enlace?', a: 'Al registrarte confirmas por WhatsApp y ahí te entregamos tu enlace. También te llega a tu correo.' },
  { q: '¿Para quién es?', a: 'Para asesores, brokers, inmobiliarias y desarrolladores que quieren vender más usando inteligencia artificial y datos.' },
  { q: '¿Necesito saber de tecnología?', a: 'No. Todo se explica desde lo práctico: qué hacer, con qué herramienta y cómo medir si funcionó.' },
  { q: '¿Quién da las clases?', a: 'El ponente titular es Rodrigo Canseco, especialista en marketing inmobiliario e inteligencia artificial. En algunas sesiones participan invitados del sector.' },
  { q: '¿Dónde se transmite?', a: 'En vivo por Google Meet. Entras desde el navegador o la app de Meet, con el enlace personal que recibes al confirmar tu registro.' },
  { q: '¿Desde qué países me puedo unir?', a: 'Desde cualquier país de Latinoamérica. La clase es a las 7:00 pm del centro de México; al registrarte ves la hora equivalente en tu país.' },
  { q: '¿Qué temas se ven?', a: 'Agentes de IA en WhatsApp, publicidad en Meta y TikTok, seguimiento y CRM, atribución de ventas, contenido con IA y mercado inmobiliario. Cada clase se enfoca en un tema y se puede aplicar al día siguiente.' },
];

// Oferta de la comunidad privada (página /oferta, sin indexar). El precio de clase se muestra desde que empieza la
// clase del martes hasta el jueves a las 7:00 pm (inicio de la sesión privada); los bonos, el martes hasta las 11:59 pm.
// Pega aquí los enlaces de pago; vacío = el botón dice "Muy pronto".
export const OFERTA = {
  mensual: { precio: 49, url: '' },
  anual: { precio: 499, url: '' },
  anualClase: { precio: 299, url: '' },
  // Cada módulo dice lo que la persona deja listo; `temas` son las lecciones.
  modulos: [
    { t: 'Sabes a quién venderle', d: 'Tu cliente ideal, tu mensaje y tu imagen, definidos.', temas: ['Investigación de mercado', 'Cliente ideal', 'Identidad visual'] },
    { t: 'Atraes a quien sí puede comprar', d: 'Tus anuncios y tu página, publicados.', temas: ['Anuncios', 'Página de venta', 'Reimpacto'] },
    { t: 'Nadie se queda sin respuesta', d: 'Tu WhatsApp contesta, da seguimiento y califica.', temas: ['Contacto', 'Conversación', 'Calificación'] },
    { t: 'Llegas preparado a cada cita', d: 'Tu agenda, tu guion y tu seguimiento hasta el cierre.', temas: ['Agendamiento', 'Cita', 'Cierre'] },
  ],
  incluye: [
    { t: 'Para saber qué hacer', x: [['El método completo en video', '4 módulos y 12 lecciones, abiertos desde hoy.'], ['Un orden claro', 'Una lección por semana, o más rápido si quieres.']] },
    { t: 'Para ponerlo a trabajar', x: [['Tu propio CRM', 'Cada prospecto, su conversación y su etapa en un solo lugar. Por tu cuenta cuesta desde US$97 al mes.'], ['Tu embudo de ventas', 'Con las etapas del método ya cargadas.'], ['Páginas y agenda', 'Preparadas para que pongas tu propiedad y tus horarios.']] },
    { t: 'Para no hacerlo solo', x: [['Sesión en vivo cada jueves', '7:00 pm (CDMX). Implementamos y resolvemos tus dudas.'], ['Todas las grabaciones', 'Si un jueves no puedes, la ves cuando quieras.'], ['Comunidad privada', 'Para preguntar entre sesiones, con gente del sector.']] },
  ],
  bonos: [
    { t: 'Biblioteca de prompts', d: 'Ordenados por los 4 módulos: anuncios, página, WhatsApp, seguimiento y citas.', l: 'Escribes tu anuncio o tu respuesta en minutos, sin empezar con la hoja en blanco.' },
    { t: 'Plantillas', d: 'Anuncios, mensajes y guion de cita, listos para adaptar.', l: 'Cambias los datos de tu propiedad y los usas el mismo día.' },
    { t: 'Plan de implementación', d: 'Ruta rápida de 2 semanas o ruta completa de 12, con tareas para cada una.', l: 'Sabes qué sigue cada semana y no dejas tu sistema a medias.' },
  ],
  faq: [
    { q: '¿Tengo que tardarme 12 semanas?', a: 'No. Es el ritmo sugerido: una lección por semana. Con el plan anual tienes todo abierto y puedes avanzar más rápido o con más calma.' },
    { q: '¿Qué hacemos los jueves?', a: 'Implementamos en vivo una parte del método y resolvemos las dudas que te salieron al hacerlo en tu negocio inmobiliario.' },
    { q: '¿Y si no puedo un jueves?', a: 'La sesión se graba y se agrega a la comunidad para que la veas cuando quieras.' },
    { q: '¿Me va a subir el precio cuando renueve?', a: 'No. Mientras sigas activo, renuevas al mismo precio con el que entraste, aunque la comunidad suba.' },
    { q: '¿Qué CRM es?', a: 'GoHighLevel. Con el plan anual tienes tu propia cuenta, con el embudo, las páginas y la agenda del método ya cargados.' },
    { q: '¿Qué diferencia hay con la clase del martes?', a: 'La clase del martes es gratis y te muestra cómo funciona el método. En la comunidad tienes cada lección en video, tu CRM con el plan anual y acompañamiento para implementarlo.' },
    { q: '¿Cómo funciona el plan mensual?', a: 'Se abre un módulo por mes. Incluye la sesión de los jueves y la comunidad. El CRM y los bonos son del plan anual.' },
    { q: '¿Necesito saber de tecnología?', a: 'No. Cada video va paso a paso y con ejemplos del sector inmobiliario.' },
    { q: '¿Y si entro y no es para mí?', a: 'Con el plan anual tienes 7 días desde tu pago para pedir el reembolso completo por correo. El plan mensual no tiene reembolso, pero lo cancelas cuando quieras y conservas tu acceso hasta que termine el mes que pagaste.' },
    { q: '¿Me garantizan una venta?', a: 'No. Una venta depende también de tu propiedad, tu precio y tu atención. Lo que sí te llevas es el sistema funcionando, si haces la implementación.' },
    { q: '¿Hasta cuándo puedo entrar con el precio de la clase?', a: 'Hasta el jueves a las 7:00 pm (CDMX), cuando empieza la sesión de la comunidad. Después, el anual cuesta US$499.' },
  ],
};

// Supabase (proyecto expo-bienes-raices, esquema `comunidad`). La clave es PUBLICABLE: solo puede llamar
// las funciones id_registrar e id_entrar; las tablas no son accesibles desde el navegador.
export const DB = {
  url: 'https://rkuveeimojmhdkajzpca.supabase.co',
  key: 'sb_publishable_nDpdeU1_TPRJvkCJsDbfTg_bYLY89RT',
};

// GoHighLevel: se usará para /aplicar (solicitudes), no para el registro a la clase. Completa formId y el mapeo de campos cuando el formulario exista en GHL.
export const GHL = {
  formId: '',
  locationId: '1mzrPsESeGx0HRsGg9vz',
  recaptchaKey: '6LeDBFwpAAAAAJe8ux9-imrqZ2ueRsEtdiWoDDpX',
  // campo del sitio → clave del campo en GHL
  fields: {
    nombre: 'full_name',
    whatsapp: 'phone',
    correo: 'email',
    perfil: '',
    equipo: '',
  } as Record<string, string>,
};

export const PRIVACY = {
  legalName: 'CANSECO PUBLICIDAD ESTRATEGICA, S.A. DE C.V.',
  address: 'Av. Magisterio 1001, La Colonia, Mineral de la Reforma, Hidalgo, C.P. 42185',
  email: 'contacto@canseco.mx',
  updated: '7 de octubre de 2026',
};
