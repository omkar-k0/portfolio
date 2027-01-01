import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

// FILM=on builds the site with the film as its home page. Off by default: the live site keeps today's look.
// The film replaces the home page's source while building, so a normal build has no trace of it.
const film = {
  name: 'film-home',
  enforce: 'pre',
  load(id) {
    if (id.replaceAll('\\', '/').endsWith('/src/pages/index.astro')) {
      return "---\nimport Film from '../film/Film.astro';\n---\n<Film />\n";
    }
  },
};

export default defineConfig({
  site: 'https://omkarkhadilkar.dev',
  trailingSlash: 'always',
  integrations: [sitemap()],
  vite: { plugins: process.env.FILM === 'on' ? [film] : [] },
});
