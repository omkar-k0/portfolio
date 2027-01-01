// Draws the film's share picture into src/film/public/og.png. The film build serves it in place of public/og.png.
// Usage: node --experimental-strip-types scripts/film-share-picture.mjs
import { chromium } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';
import { SITE } from '../src/config.ts';

const data = (path, type) => `data:${type};base64,${readFileSync(new URL(`../${path}`, import.meta.url)).toString('base64')}`;
const font = (family, path) => `@font-face{font-family:'${family}';src:url(${data(path, 'font/woff2')}) format('woff2')}`;
const panels = [['z-crack', '#eab01f'], ['z-gears', '#c23320'], ['trophy-poster', '#eab01f'], ['plant-poster', '#1d5441']]
  .map(([still, colour]) => `<i style="background-color:${colour};background-image:url(${data(`src/film/stills/${still}.webp`, 'image/webp')})"></i>`)
  .join('');

const html = `<!doctype html><meta charset="utf-8"><style>
${font('Shrikhand', 'src/film/fonts/shrikhand.woff2')}
${font('Barlow Condensed', 'src/film/fonts/barlow-condensed-600.woff2')}
${font('IBM Plex Sans', 'node_modules/@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-400-normal.woff2')}
body{margin:0;width:1200px;height:630px;overflow:hidden;background:#17110b;color:#fff3d6;font:400 24px/1.4 'IBM Plex Sans'}
.strip{display:flex;height:270px}
i{flex:1;margin:0 -22px;background:50% 47%/108% auto no-repeat;clip-path:polygon(48px 0,100% 0,calc(100% - 48px) 100%,0 100%)}
i:first-child{margin-left:-50px}i:last-child{margin-right:-50px}
main{padding:30px 64px 0}
p{margin:0;color:#d8c6a4}
h1{margin:14px 0 0;max-width:17em;font:400 62px/1.08 Shrikhand;letter-spacing:-.02em;text-wrap:balance}
footer{position:absolute;left:64px;right:64px;bottom:34px;display:flex;justify-content:space-between;align-items:center;font:600 30px/1 'Barlow Condensed'}
footer span:last-child{background:#eab01f;color:#17110b;border-radius:3px;padding:8px 16px}
</style>
<div class="strip">${panels}</div>
<main><p>${SITE.role} · ${SITE.location}</p><h1>${SITE.pitch}</h1></main>
<footer><span>omkarkhadilkar.dev</span><span>${SITE.availability}</span></footer>`;

const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? 'chrome' });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.setContent(html);
await page.evaluate(() => document.fonts.ready);
writeFileSync(new URL('../src/film/public/og.png', import.meta.url), await page.screenshot());
await browser.close();
