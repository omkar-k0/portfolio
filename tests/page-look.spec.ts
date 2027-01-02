import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { lowContrast } from './contrast';

// Intent (spec #28, ticket #34): About, Hiring, Notes, the list of all work, the privacy page and the error page
// take the film look with the same words and addresses, the share picture and icon match, and the case study
// about this site says it describes the first version. Ticket #31 adds one section and two typeface names to the
// privacy page of the film build alone. Runs on the build made with FILM=on.

// Today's build, served beside the film build: the address of the other project in playwright.config.ts.
const today = () => test.info().config.projects.find((p) => p.name === 'site')!.use.baseURL!;
const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };

const PAGES = ['/about/', '/hiring/', '/notes/', '/work/', '/datenschutz/', '/404.html'];

/** Everything a reader gets from a page between its header and footer. */
async function read(page: Page, url: string) {
  await page.goto(url);
  return page.evaluate(() => {
    const main = document.querySelector<HTMLElement>('main')!;
    // What only the film's privacy page says is taken out, and the numbers of the headings with it, since the
    // section moves the later ones up. tests/film.spec.ts owns those words.
    if (location.pathname === '/datenschutz/') {
      for (const h of main.querySelectorAll('h2')) {
        if (h.textContent!.includes('Fortschritt im Film')) {
          h.nextElementSibling!.remove();
          h.remove();
        } else h.textContent = h.textContent!.replace(/^\d+\. /, '');
      }
      for (const para of main.querySelectorAll('p')) {
        if (para.textContent!.includes('Shrikhand')) para.textContent = para.textContent!.replace(', Shrikhand und Barlow Condensed', '');
      }
    }
    return {
      title: document.title,
      description: document.querySelector('meta[name="description"]')!.getAttribute('content'),
      // innerText is what is on screen, so it also catches words a stylesheet hides.
      seen: main.innerText.replace(/\s+/g, ' ').trim().toLowerCase(),
      text: main.textContent!.replace(/\s+/g, ' ').trim(),
      links: [...main.querySelectorAll('a')].map((a) => a.getAttribute('href')),
    };
  });
}

for (const path of PAGES) {
  test(`${path} reads the same in both builds`, async ({ page, baseURL }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const before = await read(page, `${today()}${path}`);
    expect(await read(page, `${baseURL}${path}`)).toEqual(before);
  });

  test(`${path} has four posters above its title, both typefaces and the red footer`, async ({ page }) => {
    await page.goto(path);
    const panels = page.locator('.strip i');
    await expect(panels).toHaveCount(4);
    for (const panel of await panels.all()) {
      const url = await panel.evaluate((el) => getComputedStyle(el).backgroundImage.slice(5, -2));
      expect((await page.request.get(url)).headers()['content-type'], url).toBe('image/webp');
    }
    const strip = (await panels.first().boundingBox())!;
    const title = page.locator('h1');
    expect(strip.y + strip.height).toBeLessThanOrEqual((await title.boundingBox())!.y);
    await expect(title).toHaveCSS('font-family', /Shrikhand/);
    await expect(page.locator('header.nav .btn')).toHaveCSS('font-family', /Barlow Condensed/);
    await expect(page.getByRole('link', { name: 'Back to the film' })).toBeVisible();
    await expect(page.locator('.stripes')).toBeVisible();
  });
}

for (const theme of ['light', 'dark']) {
  for (const [size, viewport] of Object.entries({ desktop: DESKTOP, phone: PHONE })) {
    test(`all text on the restyled pages reaches 4.5 to 1 (${theme}, ${size})`, async ({ page }) => {
      await page.addInitScript((t) => localStorage.setItem('theme', t), theme);
      await page.setViewportSize(viewport);
      // The list of all work fades its rows' colours in; a reading mid-fade would be of neither colour.
      await page.emulateMedia({ reducedMotion: 'reduce' });
      for (const path of PAGES) {
        await page.goto(path);
        expect(await lowContrast(page, undefined, 4.5), path).toEqual([]);
      }
    });
  }
}

for (const width of [390, 320]) {
  test(`no restyled page is wider than today's at ${width} wide`, async ({ page, baseURL }) => {
    await page.setViewportSize({ width, height: 700 });
    const widthOf = async (url: string) => {
      await page.goto(url);
      await page.evaluate(() => document.fonts.ready);
      return page.evaluate(() => document.documentElement.scrollWidth);
    };
    for (const path of PAGES) {
      const before = await widthOf(`${today()}${path}`);
      expect(await widthOf(`${baseURL}${path}`), path).toBeLessThanOrEqual(Math.max(width, before));
    }
  });
}

test("the Grade Lens privacy page keeps today's look", async ({ page }) => {
  await page.goto('/gradelens/privacy/');
  await expect(page.locator('.strip')).toHaveCount(0);
  await expect(page.locator('.stripes')).toHaveCount(0);
  await expect(page.locator('html')).not.toHaveAttribute('data-look', 'film');
});

test('the RSS feed and the sitemap are the same in both builds', async ({ request }) => {
  for (const path of ['/rss.xml', '/sitemap-index.xml', '/sitemap-0.xml']) {
    const before = await request.get(`${today()}${path}`);
    expect(before.ok(), path).toBe(true);
    expect(await (await request.get(path)).text(), path).toBe(await before.text());
  }
});

test('the film build serves its own share picture and browser icon', async ({ page, request }) => {
  await page.goto('/about/');
  const picture = await page.locator('meta[property="og:image"]').getAttribute('content');
  const icon = await page.locator('link[rel="icon"]').getAttribute('href');
  for (const [address, file] of [[new URL(picture!).pathname, 'og.png'], [icon!, 'favicon.svg']]) {
    const served = await (await request.get(address)).body();
    expect(served.equals(readFileSync(`src/film/public/${file}`)), file).toBe(true);
    expect(await (await request.get(`${today()}${address}`)).body()).not.toEqual(served);
  }
  // Both draw: the picture at the size the page declares, the icon at all.
  for (const [address, size] of [[new URL(picture!).pathname, [1200, 630]], [icon!, null]] as const) {
    const drawn = await page.evaluate(async (src) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      return [img.naturalWidth, img.naturalHeight];
    }, address);
    if (size) expect(drawn).toEqual(size);
    else expect(drawn[0]).toBeGreaterThan(0);
  }
});

test('only the film build dates the case study about this website, and changes nothing else on it', async ({ page, baseURL }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`${today()}/work/portfolio/`);
  await expect(page.locator('.dated')).toHaveCount(0);
  await page.goto(`${baseURL}/work/portfolio/`);
  const line = page.locator('.cs-head .dated');
  await expect(line).toHaveText('Note, January 2027: this page describes the first version of this website.');
  expect((await line.boundingBox())!.y).toBeLessThan((await page.locator('.cs-head .crumb').boundingBox())!.y);
  expect(await lowContrast(page, undefined, 4.5)).toEqual([]);
});
