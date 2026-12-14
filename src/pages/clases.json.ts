// Lista de clases para el agente de WhatsApp (y cualquier integración): se regenera en cada deploy.
import type { APIRoute } from 'astro';
import { getClases } from '../lib/clases';
import { labels } from '../lib/clase';
import { CLASE } from '../data/site';

export const GET: APIRoute = async () => {
  const clases = await getClases();
  const data = {
    horario: `Todos los ${CLASE.dia} a las 7:00 pm (hora del centro de México)`,
    dia: CLASE.dia,
    plataforma: CLASE.plataforma,
    inicio: CLASE.inicio,
    sinClase: CLASE.sinClase,
    clases: clases.map((c) => {
      const l = labels(c.start);
      return {
        slug: c.slug,
        fecha: c.data.fecha,
        fechaTexto: l.fechaLarga,
        inicio: c.start.toISOString(),
        titulo: c.data.titulo,
        resumen: c.data.resumen,
        aprenderas: c.data.aprenderas,
        paraQuien: c.data.paraQuien,
        serie: c.data.serie?.nombre ?? null, // sin el número de clase: es interno
        ponente: c.data.ponente.nombre,
        url: `https://inmobiliariosdigitales.com/clases/${c.slug}`,
        pasada: c.pasada,
        grabacion: c.data.youtubeId ? `https://www.youtube.com/watch?v=${c.data.youtubeId}` : null,
      };
    }),
  };
  return new Response(JSON.stringify(data), { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*' } });
};
