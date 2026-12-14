// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: 'https://inmobiliariosdigitales.com',
  trailingSlash: 'never',
  build: { format: 'file' },
  integrations: [
    sitemap({
      filter: (page) => !['gracias', 'aviso-de-privacidad', 'panel', 'clase', 'clase-en-vivo', 'agendar', 'oferta'].includes(new URL(page).pathname.replace(/^\/|\/$/g, '')),
      lastmod: new Date(),
    }),
  ],
});
