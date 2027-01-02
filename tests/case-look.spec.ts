import { test, expect, type Page } from '@playwright/test';
import { caseStudies } from '../src/data/projects';
import { lowContrast } from './contrast';

// The case study pages in the film look (spec #28, the case-pages ticket). Runs on the build made with FILM=on.

// Most tests here load many pages, some of them 28, which passes Playwright's 30 s on a busy machine.
test.describe.configure({ timeout: 90_000 });

// Today's build, served beside the film build: the address of the other project in playwright.config.ts.
const today = () => test.info().config.projects.find((p) => p.name === 'site')!.use.baseURL!;
const PHONE = { width: 390, height: 844 };

/** Everything a reader gets from a case study, header, footer, the links to the work list and the film's dated line aside. */
async function read(page: Page, url: string) {
  await page.goto(url);
  return page.evaluate(() => {
    const article = document.querySelector<HTMLElement>('article.cs')!;
    const workLinks = [...article.querySelectorAll<HTMLElement>('.crumb a, .pn .all')];
    // page-look.spec.ts owns the dated line.
    article.querySelector('.dated')?.remove();
    // innerText is what is on screen, so it also catches words a stylesheet hides.
    workLinks.forEach((a) => (a.style.display = 'none'));
    const seen = article.innerText.replace(/\s+/g, ' ').trim().toLowerCase();
    workLinks.forEach((a) => a.remove());
    return {
      title: document.title,
      description: document.querySelector('meta[name="description"]')!.getAttribute('content'),
      seen,
      text: article.textContent!.replace(/\s+/g, ' ').trim(),
      sources: [...article.querySelectorAll('[href], [src], [title], [alt]')].map((e) =>
        ['href', 'src', 'title', 'alt'].map((a) => e.getAttribute(a)).join(' | '),
      ),
    };
  });
}

for (const c of caseStudies) {
  test(`${c.name} reads the same in both builds`, async ({ page, baseURL }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const before = await read(page, `${today()}${c.href}`);
    expect(await read(page, `${baseURL}${c.href}`)).toEqual(before);
  });
}

for (const theme of ['light', 'dark']) {
  for (const [size, viewport] of Object.entries({ desktop: { width: 1440, height: 900 }, phone: PHONE })) {
    test(`all text on every case study reaches 4.5 to 1 (${theme}, ${size})`, async ({ page }) => {
      await page.addInitScript((t) => localStorage.setItem('theme', t), theme);
      await page.setViewportSize(viewport);
      for (const c of caseStudies) {
        await page.goto(c.href);
        expect(await lowContrast(page, undefined, 4.5), c.href).toEqual([]);
      }
    });
  }
}

test('a case study has four posters, both typefaces, Email and CV above and Back to the film below', async ({ page }) => {
  await page.goto('/work/faultline/');
  const panels = page.locator('.strip i');
  await expect(panels).toHaveCount(4);
  for (const panel of await panels.all()) {
    const url = await panel.evaluate((el) => getComputedStyle(el).backgroundImage.slice(5, -2));
    expect((await page.request.get(url)).headers()['content-type'], url).toBe('image/webp');
  }
  const strip = (await panels.first().boundingBox())!;
  expect(strip.y + strip.height).toBeLessThanOrEqual((await page.locator('.cs-head h1').boundingBox())!.y);
  for (const face of ['400 40px Shrikhand', '600 40px "Barlow Condensed"']) {
    expect(await page.evaluate(async (f) => (await document.fonts.load(f)).length, face), face).toBe(1);
  }
  await expect(page.locator('h1')).toHaveCSS('font-family', /Shrikhand/);
  await expect(page.locator('.prose h2').first()).toHaveCSS('font-family', /Barlow Condensed/);
  const header = page.locator('header.nav');
  await expect(header.getByRole('link', { name: 'Email me' })).toBeVisible();
  await expect(header.getByRole('link', { name: 'CV' })).toBeVisible();
  await expect(page.locator('.stripes')).toBeVisible();
  await page.getByRole('link', { name: 'Back to the film' }).click();
  await expect(page.locator('main.film')).toBeVisible();
});

test('the links to the work list open it', async ({ page }) => {
  for (const c of caseStudies) {
    await page.goto(c.href);
    await expect(page.locator('.crumb a'), c.href).toHaveAttribute('href', '/work/');
    await expect(page.locator('.pn a.all'), c.href).toHaveAttribute('href', '/work/');
    await expect(page.locator('a[href^="/#"]'), c.href).toHaveCount(0);
  }
});

for (const width of [390, 320]) {
  // Some tables already run past a phone's edge in today's build, so today's width is the limit there.
  test(`no case study is wider than today's at ${width} wide, and the menu holds Email and CV`, async ({ page, baseURL }) => {
    await page.setViewportSize({ width, height: 700 });
    const widthOf = async (url: string) => {
      await page.goto(url);
      await page.evaluate(() => document.fonts.ready);
      return page.evaluate(() => document.documentElement.scrollWidth);
    };
    for (const c of caseStudies) {
      const before = await widthOf(`${today()}${c.href}`);
      expect(await widthOf(`${baseURL}${c.href}`), c.href).toBeLessThanOrEqual(Math.max(width, before));
    }
    await page.getByRole('button', { name: 'Menu' }).click();
    await expect(page.getByRole('link', { name: 'Email me' }).first()).toBeVisible();
    await expect(page.locator('header.nav').getByRole('link', { name: 'CV' })).toBeVisible();
  });
}

test('the phone menu gives every link its own 44 px row', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await page.goto(caseStudies[0].href);
  await page.getByRole('button', { name: 'Menu' }).click();
  const boxes = await page.locator('#menu a').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()));
  expect(boxes).toHaveLength(6);
  boxes.forEach((box, i) => {
    expect(box.height).toBeGreaterThanOrEqual(44);
    if (i) expect(box.top).toBeGreaterThanOrEqual(boxes[i - 1].bottom);
  });
});
