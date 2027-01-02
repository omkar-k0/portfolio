import { cpSync, readFileSync } from 'node:fs';
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

// FILM=on builds the site with the film as its home page. Off by default: the live site keeps today's look.
// The film replaces the home page's source while building, and adds its page look to the global styles,
// so a normal build has no trace of either.
const film = {
  name: 'film-home',
  enforce: 'pre',
  load(id) {
    const path = id.replaceAll('\\', '/');
    if (path.endsWith('/src/pages/index.astro')) {
      return "---\nimport Film from '../film/Film.astro';\n---\n<Film />\n";
    }
    if (path.endsWith('/src/styles/global.css')) {
      const look = ['fonts.css', 'pages.css'].map((f) => readFileSync(new URL(`./src/film/${f}`, import.meta.url), 'utf8'));
      return [readFileSync(path, 'utf8'), ...look].join('\n');
    }
  },
};

// The film's share picture and browser icon take the place of today's under the same addresses.
const filmFiles = {
  name: 'film-files',
  hooks: {
    'astro:build:done': ({ dir }) => cpSync(new URL('./src/film/public/', import.meta.url), dir, { recursive: true }),
  },
};

export default defineConfig({
  site: 'https://omkarkhadilkar.dev',
  trailingSlash: 'always',
  integrations: process.env.FILM === 'on' ? [sitemap(), filmFiles] : [sitemap()],
  vite: { plugins: process.env.FILM === 'on' ? [film] : [] },
});
