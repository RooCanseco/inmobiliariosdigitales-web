// Fuente única de datos del sitio. Edita aquí; el resto de páginas lo lee.

export const SITE = {
  name: 'Inmobiliarios Digitales',
  url: 'https://inmobiliariosdigitales.com',
  title: 'Inmobiliarios Digitales | Clases de IA para vender inmuebles',
  description:
    'Comunidad gratuita para asesores, inmobiliarias y desarrolladores. Cada jueves, una clase en vivo sobre inteligencia artificial, pauta y ventas inmobiliarias.',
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
  // Dónde se transmite (se muestra en el sitio). El enlace se envía al registrarse.
  plataforma: 'En vivo por Zoom',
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
  {
    t: 'Una clase en vivo cada jueves',
    d: 'Una hora práctica sobre IA, pauta y ventas. Con casos reales y preguntas al final.',
  },
  {
    t: 'Casos con datos, no teoría',
    d: 'Qué anuncio vendió, cuánto costó cada cita y qué cambió. Lo que vemos operando desarrollos e inmobiliarias.',
  },
  {
    t: 'Herramientas para mañana',
    d: 'Prompts, flujos y plantillas que puedes aplicar en tu inmobiliaria al día siguiente.',
  },
  {
    t: 'Una red del sector',
    d: 'Asesores, brokers, inmobiliarias y desarrolladores de México y Latinoamérica aprendiendo juntos.',
  },
];

export const TOPICOS = ['Agentes de IA en WhatsApp', 'Pauta en Meta y TikTok', 'Seguimiento y CRM', 'Atribución de ventas', 'Contenido con IA', 'Mercado inmobiliario'];

// GogoBot: lo que hace el agente.
export const GOGOBOT = {
  url: 'https://gogobot.mx',
  live: false,
  features: [
    { t: 'Atiende tu WhatsApp 24/7', d: 'Responde en segundos, de día y de noche, con el tono de tu inmobiliaria.' },
    { t: 'Conoce tu inventario', d: 'Lee tus propiedades desde Google Sheets o tu CRM inmobiliario y no inventa.' },
    { t: 'Envía fotos y opciones', d: 'Comparte las imágenes de cada propiedad y propone opciones parecidas.' },
    { t: 'Agenda citas', d: 'Propone horarios, confirma la visita y la deja en el calendario del asesor.' },
    { t: 'Escala con un asesor', d: 'Cuando el cliente quiere avanzar, pasa la conversación a una persona.' },
    { t: 'Asigna por rotación', d: 'Reparte los prospectos entre tus asesores de forma equitativa.' },
    { t: 'Entiende audios, imágenes y PDF', d: 'Escucha notas de voz, ve fotos y lee documentos que le envían.' },
    { t: 'Memoria conversacional', d: 'Recuerda lo que habló con cada contacto, aunque vuelva días después.' },
    { t: 'Agrupa los mensajes', d: 'Espera a que el cliente termine de escribir y contesta todo en una sola respuesta.' },
    { t: 'Notifica a tu equipo', d: 'Avisa al gerente, al jefe de equipo y al asesor cuando hay una oportunidad.' },
  ],
};

export const FAQ = [
  { q: '¿Cuánto cuesta?', a: 'Nada. Las clases en vivo de los jueves son gratuitas. Solo necesitas registrarte para recibir el enlace.' },
  { q: '¿A qué hora es?', a: 'Todos los jueves a las 7:00 pm, hora del centro de México. Al registrarte ves la hora de tu país.' },
  { q: '¿Cómo me llega el enlace?', a: 'Por WhatsApp y correo, con un recordatorio un día antes y otro minutos antes de empezar.' },
  { q: '¿Para quién es?', a: 'Para asesores, brokers, inmobiliarias y desarrolladores que quieren vender más usando inteligencia artificial y datos.' },
  { q: '¿Necesito saber de tecnología?', a: 'No. Todo se explica desde lo práctico: qué hacer, con qué herramienta y cómo medir si funcionó.' },
  { q: '¿Quién da las clases?', a: 'Rodrigo Canseco, con 10 años en marketing inmobiliario, y en algunas sesiones invitados del sector.' },
];

// GoHighLevel: formulario de registro a la clase. Completa formId y el mapeo de campos cuando el formulario exista en GHL.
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
