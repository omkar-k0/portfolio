// Draws the line-up's two stills of every object with the film's own renderer, into src/film/stills/.
// Run after adding or changing an object or a project's tone: node scripts/film-stills.mjs
// Needs the installed Chrome and its graphics card.
import { mkdirSync, writeFileSync } from 'node:fs';
import { build } from 'esbuild';
import { chromium } from '@playwright/test';

const OUT = 'src/film/stills';
// The renderer draws a moving picture at 0.8 of the screen's ratio and a frozen one at all of it,
// so at 1.25 the lit still comes out at exactly its CSS size and the poster at 1.25 times it.
const SCALE = 1.25;

const { outputFiles } = await build({
  stdin: {
    resolveDir: '.',
    loader: 'ts',
    contents: `
      import { filmScenes } from './src/data/film';
      import { OBJECTS } from './src/film/objects';
      import { INKS } from './src/film/inks';
      import { createRenderer } from './src/film/renderer';

      const canvas = document.querySelector('canvas');
      const renderer = createRenderer(canvas);
      async function picture(object, tone, freeze, width, height, zoom) {
        canvas.style.width = width + 'px';
        canvas.style.height = height + 'px';
        let state;
        while ((state = renderer.prepare(object)) === 'compiling') await new Promise((done) => setTimeout(done, 20));
        if (state === 'failed') throw new Error(object.id + ' did not compile');
        renderer.draw(object, { time: object.stop, camera: object.wide, zoom, offset: [0, 0], freeze, inks: INKS[tone] });
        // Read in the same task as the draw, before the browser clears the canvas.
        return canvas.toDataURL('image/webp', 0.82);
      }
      window.stills = async () => {
        const all = [];
        for (const { object: id, tone } of filmScenes) {
          const object = OBJECTS.get(id);
          if (!object) continue;
          all.push([id, await picture(object, tone, 0, 600, 460, 1)]);
          all.push([id + '-poster', await picture(object, tone, 1, 608, 608, 0.95)]);
        }
        return all;
      };
    `,
  },
  bundle: true,
  format: 'iife',
  write: false,
});

const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? 'chrome', args: ['--use-angle=d3d11'] });
try {
  const page = await browser.newPage({ deviceScaleFactor: SCALE });
  await page.setContent('<canvas></canvas>');
  await page.addScriptTag({ content: outputFiles[0].text });
  mkdirSync(OUT, { recursive: true });
  for (const [name, url] of await page.evaluate(() => window.stills())) {
    const bytes = Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
    writeFileSync(`${OUT}/${name}.webp`, bytes);
    console.log(name, bytes.length);
  }
} finally {
  await browser.close();
}
