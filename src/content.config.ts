import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

// Una clase = un archivo en src/content/clases/AAAA-MM-DD-slug.md
// Antes de la fecha la página sirve para registrarse; después muestra la grabación (youtubeId).
const clases = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/clases' }),
  schema: z.object({
    titulo: z.string(),
    fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), // día de la clase (hora CDMX según CLASE)
    resumen: z.string().max(220),
    tema: z.enum(['Agentes de IA', 'Pauta digital', 'Seguimiento y CRM', 'Atribución', 'Contenido con IA', 'Mercado', 'Ventas']),
    nivel: z.enum(['Básico', 'Intermedio', 'Avanzado']).default('Básico'),
    aprenderas: z.array(z.string()).min(1),
    paraQuien: z.string(),
    ponente: z.object({ nombre: z.string(), cargo: z.string(), foto: z.string().optional() }).default({
      nombre: 'Rodrigo Canseco',
      cargo: 'Especialista en marketing inmobiliario e IA',
      foto: '/rodrigo.jpg',
    }),
    serie: z.object({ nombre: z.string(), parte: z.number() }).optional(),
    youtubeId: z.string().optional(), // grabación (después de la clase)
    // Escenas "¿Te suena?" propias de la clase; si no hay, se usan las generales (ESCENAS en data/site.ts).
    escenas: z.array(z.object({ tag: z.string(), d: z.string() })).optional(),
    // Textos propios de la página de registro. No cambian el inicio, las tarjetas, los correos ni el agente (usan resumen y aprenderas).
    registro: z.object({
      resumen: z.string().optional(),
      aprenderas: z.array(z.string()).optional(),
      siVas: z.array(z.string()).optional(),
      caso: z.object({ pasos: z.array(z.object({ n: z.string(), t: z.string() })), nota: z.string() }).optional(),
    }).default({}),
    materiales: z.array(z.object({ t: z.string(), url: z.string() })).default([]),
    borrador: z.boolean().default(false),
  }),
});

export const collections = { clases };
