// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: 'https://inmobiliariosdigitales.com',
  trailingSlash: 'never',
  build: { format: 'file' },
  integrations: [
    sitemap({
      filter: (page) => !page.includes('/gracias') && !page.includes('/aviso-de-privacidad'),
      lastmod: new Date(),
    }),
  ],
});
