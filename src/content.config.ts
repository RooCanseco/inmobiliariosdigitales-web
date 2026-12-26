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
      teSuena: z.string().optional(), // frase debajo de "¿Te suena?"
      siNoVas: z.array(z.string()).optional(),
      siVas: z.array(z.string()).optional(),
      paraQuien: z.array(z.object({ t: z.string(), d: z.string() })).optional(),
      caso: z.object({ pasos: z.array(z.object({ n: z.string(), t: z.string() })), nota: z.string() }).optional(),
    }).default({}),
    materiales: z.array(z.object({ t: z.string(), url: z.string() })).default([]),
    borrador: z.boolean().default(false),
  }).superRefine((c, ctx) => {
    // Plantilla (docs/plantilla-clase.md): desde el 5-ene-2027 cada clase trae su estructura completa; si falta algo, el sitio no se construye.
    if (c.borrador || c.fecha < '2027-01-05') return;
    const falta = (path: string[], que: string) => ctx.addIssue({ code: 'custom', path, message: `Falta en la clase del ${c.fecha}: ${que}. Revisa docs/plantilla-clase.md` });
    const r = c.registro;
    if (c.aprenderas.length !== 4) falta(['aprenderas'], '4 puntos en aprenderas');
    if (c.escenas?.length !== 4) falta(['escenas'], '4 escenas de "¿Te suena?"');
    if (!r.resumen) falta(['registro', 'resumen'], 'el resumen de la página');
    if (r.aprenderas?.length !== 4) falta(['registro', 'aprenderas'], '4 puntos de "Qué vas a aprender"');
    if (!r.teSuena) falta(['registro', 'teSuena'], 'la frase de "¿Te suena?"');
    if (r.siNoVas?.length !== 4) falta(['registro', 'siNoVas'], '4 puntos de "Si no vas"');
    if (r.siVas?.length !== 4) falta(['registro', 'siVas'], '4 puntos de "Si vas"');
    if (!r.paraQuien?.length) falta(['registro', 'paraQuien'], 'la lista de "Para quién es"');
    if (r.caso?.pasos.length !== 4) falta(['registro', 'caso'], 'el caso real con 4 números y su nota');
  }),
});

export const collections = { clases };
