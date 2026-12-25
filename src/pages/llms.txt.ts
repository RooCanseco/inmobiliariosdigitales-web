// Resumen para asistentes de IA (llms.txt): qué es la comunidad, cuándo son las clases y dónde está cada una.
import type { APIRoute } from 'astro';
import { SITE, CLASE, COMUNIDAD, FAQ, PERFILES, TOPICOS } from '../data/site';
import { getClases } from '../lib/clases';
import { labels } from '../lib/clase';

export const GET: APIRoute = async () => {
  const clases = await getClases();
  const proximas = clases.filter((c) => !c.pasada);
  const pasadas = clases.filter((c) => c.pasada).reverse();
  const linea = (c: (typeof clases)[number]) =>
    `- [${c.data.titulo}](${SITE.url}/clases/${c.slug}): ${labels(c.start).fechaLarga}, 7:00 pm (CDMX). ${c.data.resumen}`;
  const texto = `# ${SITE.name}

> ${SITE.description}

${SITE.name} es una comunidad educativa del sector inmobiliario de México y Latinoamérica. Cada ${CLASE.dia} a las 7:00 pm (hora del centro de México) da una clase en vivo y gratuita por Google Meet sobre inteligencia artificial, publicidad digital y ventas inmobiliarias. El ponente titular es ${SITE.host.name} (${SITE.host.url}).

## Datos clave

- Frecuencia: una clase en vivo cada ${CLASE.dia}, ${CLASE.durationMin} minutos.
- Hora: 7:00 pm del centro de México (8:00 pm en Colombia, Perú, Ecuador y Panamá; 10:00 pm en Chile, Argentina, Uruguay y Paraguay).
- Plataforma: ${CLASE.plataforma}.
- Costo de la clase: gratis. Para entrar se reserva un lugar en ${SITE.url}/clase-en-vivo y se confirma por WhatsApp, donde se entrega el enlace personal.
- Comunidad privada: de pago. Método de 4 módulos y 12 pasos, del anuncio al cierre, para implementar en 12 semanas o al ritmo de cada quien, con sesión en vivo los ${COMUNIDAD.dia} a las ${COMUNIDAD.hora} (CDMX). La invitación se hace en la clase gratis.
- Para quién: ${PERFILES.map((p) => p.t.toLowerCase()).join(', ')} del sector inmobiliario.
- Temas: ${TOPICOS.join(', ')}.

## Próximas clases

${proximas.map(linea).join('\n') || '- Se publican cada semana en ' + SITE.url + '/clases'}
${pasadas.length ? `\n## Clases anteriores\n\n${pasadas.map(linea).join('\n')}\n` : ''}
## Preguntas frecuentes

${FAQ.map((f) => `### ${f.q}\n${f.a}`).join('\n\n')}

## Enlaces

- [Inicio](${SITE.url}/)
- [Próxima clase en vivo](${SITE.url}/clase-en-vivo)
- [Todas las clases](${SITE.url}/clases)
- [Aviso de privacidad](${SITE.url}/aviso-de-privacidad)
- Contacto: ${SITE.email}
`;
  return new Response(texto, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
