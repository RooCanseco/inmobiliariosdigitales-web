// Utilidades del lado del servidor (build) para la colección de clases.
import { getCollection, type CollectionEntry } from 'astro:content';
import { CLASE, alDiaDeClase } from '../data/site';
import { classStart, nextClass, type Tema } from './clase';

export type Clase = CollectionEntry<'clases'> & { slug: string; start: Date; end: Date; pasada: boolean };

export async function getClases(): Promise<Clase[]> {
  const all = await getCollection('clases', (c) => !c.data.borrador);
  const now = Date.now();
  return all
    .map((c) => {
      // La fecha se acomoda al día de la clase que marca el switch (martes o jueves de esa semana).
      const data = { ...c.data, fecha: alDiaDeClase(c.data.fecha) };
      const start = classStart(data.fecha);
      const end = new Date(start.getTime() + CLASE.durationMin * 60000);
      const slug = c.id.replace(/^\d{4}-\d{2}-\d{2}-/, '');
      return { ...c, data, slug, start, end, pasada: end.getTime() < now };
    })
    .sort((a, b) => a.start.getTime() - b.start.getTime());
}

// Mapa fecha → tema, para que el navegador sepa qué clase sigue sin reconstruir el sitio.
export function temasMap(clases: Clase[]): Record<string, Tema> {
  return Object.fromEntries(clases.map((c) => [c.data.fecha, { titulo: c.data.titulo, descripcion: c.data.resumen, slug: c.slug }]));
}

export async function proximaClase() {
  const clases = await getClases();
  const temas = temasMap(clases);
  const n = nextClass(new Date(), temas);
  const clase = clases.find((c) => c.data.fecha === n.key) ?? null;
  return { n, clase, clases, temas };
}
