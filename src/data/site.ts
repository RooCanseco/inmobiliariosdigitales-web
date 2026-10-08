// Fuente única de datos del sitio. Edita aquí; el resto de páginas lo lee.

export const SITE = {
  name: 'Inmobiliarios Digitales',
  url: 'https://inmobiliariosdigitales.com',
  title: 'Inmobiliarios Digitales | Clases de IA para vender inmuebles',
  description:
    'Comunidad educativa del sector inmobiliario. Clases en vivo y gratuitas cada jueves sobre inteligencia artificial, pauta y ventas para asesores, inmobiliarias y desarrolladores.',
  host: { name: 'Rodrigo Canseco', url: 'https://rodrigocanseco.com' },
  // Número de WhatsApp comercial con lada, sin + ni espacios (ej. 5217711234567). Vacío = se ocultan los botones de WhatsApp.
  whatsapp: '',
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

// Clase en vivo: todos los jueves a las 7:00 pm, hora del centro de México.
export const CLASE = {
  weekday: 4, // jueves
  hour: 19,
  minute: 0,
  durationMin: 75,
  timeZone: 'America/Mexico_City',
  // Primera clase de la comunidad y jueves sin clase (AAAA-MM-DD).
  inicio: '2026-10-15',
  sinClase: [] as string[],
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

// Horarios que se muestran "en tu país".
export const PAISES = [
  { pais: 'México', tz: 'America/Mexico_City' },
  { pais: 'Colombia · Perú · Ecuador', tz: 'America/Bogota' },
  { pais: 'Chile', tz: 'America/Santiago' },
  { pais: 'Argentina · Uruguay', tz: 'America/Argentina/Buenos_Aires' },
  { pais: 'España', tz: 'Europe/Madrid' },
];

export const RECIBES = [
  { t: 'Una clase en vivo cada jueves', d: 'Una hora práctica sobre IA, pauta y ventas inmobiliarias, con preguntas en vivo al final.' },
  { t: 'Clases grabadas', d: 'Cada clase queda en la biblioteca para que la veas o la repases cuando quieras.' },
  { t: 'Casos y herramientas', d: 'Casos reales con números, prompts y flujos que puedes aplicar en tu inmobiliaria al día siguiente.' },
  { t: 'Una red del sector', d: 'Asesores, brokers, inmobiliarias y desarrolladores de México y Latinoamérica aprendiendo juntos.' },
]

export const TOPICOS = ['Agentes de IA en WhatsApp', 'Pauta en Meta y TikTok', 'Seguimiento y CRM', 'Atribución de ventas', 'Contenido con IA', 'Mercado inmobiliario'];

export const PERFILES = [
  { t: 'Asesores', d: 'Para atender más rápido, dar mejor seguimiento y cerrar más con las mismas horas.' },
  { t: 'Brokers e inmobiliarias', d: 'Para que tu equipo trabaje con un método y sepas qué genera cada venta.' },
  { t: 'Desarrolladores', d: 'Para comercializar tu proyecto con datos: pauta, atención y atribución hasta la venta.' },
  { t: 'Equipos comerciales', d: 'Para gerentes que quieren medir a su equipo por conversaciones calificadas, no por leads.' },
];

export const PASOS = [
  { t: 'Reserva tu lugar', d: 'Te registras en un minuto. Es gratis.' },
  { t: 'Recibe el enlace', d: 'Te llega por WhatsApp y correo, con recordatorio un día antes y minutos antes de empezar.' },
  { t: 'Conéctate el jueves', d: 'Una hora práctica a las 7:00 pm (CDMX), con preguntas en vivo al final.' },
];

export const FAQ = [
  { q: '¿Cuánto cuesta?', a: 'Nada. Las clases en vivo de los jueves son gratuitas. Solo necesitas registrarte para recibir el enlace.' },
  { q: '¿A qué hora es?', a: 'Todos los jueves a las 7:00 pm, hora del centro de México. Al registrarte ves la hora de tu país.' },
  { q: '¿Cómo me llega el enlace?', a: 'Por WhatsApp y correo, con un recordatorio un día antes y otro minutos antes de empezar.' },
  { q: '¿Para quién es?', a: 'Para asesores, brokers, inmobiliarias y desarrolladores que quieren vender más usando inteligencia artificial y datos.' },
  { q: '¿Necesito saber de tecnología?', a: 'No. Todo se explica desde lo práctico: qué hacer, con qué herramienta y cómo medir si funcionó.' },
  { q: '¿Quién da las clases?', a: 'El ponente titular es Rodrigo Canseco, especialista en marketing inmobiliario e inteligencia artificial. En algunas sesiones participan invitados del sector.' },
];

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
