import { test, expect, type Page } from '@playwright/test';

// The film's first slice (spec #28, ticket #29). Runs on the build made with FILM=on.

const root = (page: Page) => page.locator('.film');
const onPoster = (page: Page) => expect(root(page)).toHaveAttribute('data-shot', 'poster', { timeout: 30_000 });

/**
 * Puts the page on a clock that moves only when the test steps it, so a slow machine cannot outrun the film.
 * Call before goto: pausing a page that is already drawing stalls its next frame by the length of the jump.
 */
async function holdClock(page: Page) {
  await page.clock.install({ time: 0 });
  await page.clock.pauseAt(1000);
}

/** Steps the held clock about a frame at a time until the film's root has this attribute value. */
const stepTo = (page: Page, attribute: string, value: RegExp) =>
  expect.poll(async () => {
    await page.clock.runFor(20);
    return (await root(page).getAttribute(attribute)) ?? '';
  }, { timeout: 30_000, intervals: [1] }).toMatch(value);

/** Notes every change of shot and every caption, with the moment it appeared. */
async function watch(page: Page) {
  await page.addInitScript(() => {
    const log = { shots: [] as [string, number][], captions: [] as string[] };
    (window as any).__film = log;
    addEventListener('DOMContentLoaded', () => {
      const film = document.querySelector<HTMLElement>('.film')!;
      const cap = film.querySelector('.cap')!;
      new MutationObserver(() => log.shots.push([film.dataset.shot!, performance.now()]))
        .observe(film, { attributeFilter: ['data-shot'], attributeOldValue: true });
      new MutationObserver(() => cap.textContent && log.captions.push(cap.textContent))
        .observe(cap, { childList: true });
    });
  });
}
const log = (page: Page) => page.evaluate(() => (window as any).__film as { shots: [string, number][]; captions: string[] });

/** Rests the pointer on one place after another, as someone searching the table would. */
async function search(page: Page) {
  const { width, height } = page.viewportSize()!;
  for (const y of [0.4, 0.55, 0.25]) {
    for (let x = 0.55; x <= 0.9; x += 0.08) {
      await page.mouse.move(width * x, height * y, { steps: 4 });
      const found = await root(page).evaluate((el) => new Promise<boolean>((done) => {
        const until = performance.now() + 900;
        const look = () => (el as HTMLElement).dataset.shot !== 'dark' ? done(true) : performance.now() > until ? done(false) : requestAnimationFrame(look);
        look();
      }));
      if (found) return;
    }
  }
  throw new Error('the plate was not found');
}

/** The picture may change at most twice in any second: the third change is always a second or more later. */
function expectCalm(shots: [string, number][]) {
  for (let i = 2; i < shots.length; i++) {
    expect(shots[i][1] - shots[i - 2][1], `${shots[i - 2][0]} to ${shots[i][0]}`).toBeGreaterThanOrEqual(1000);
  }
}

async function expectPosterThenCaseStudy(page: Page) {
  await onPoster(page);
  await expect(page.getByRole('heading', { level: 1, name: 'faultline' })).toBeVisible();
  // The approved poster sets the name on a slab, all of it.
  expect(await page.locator('.poster h1').evaluate((h) => h.scrollWidth - h.clientWidth), 'name wider than its slab').toBeLessThanOrEqual(1);
  await expect(page.getByText('I broke this data on purpose.', { exact: true })).toBeVisible();
  await expect(page.getByText('Source: eval/results/heldout/triage.md')).toBeVisible();
  await page.getByRole('link', { name: 'Case study' }).click();
  await expect(page).toHaveURL(/\/work\/faultline\/$/);
  await expect(page.locator('h1')).toContainText('faultline');
}

test('the pointer finds the plate, three cuts run and the poster leads to the Case study', async ({ page }) => {
  await watch(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Something is hiding in the dark.');
  await search(page);
  await onPoster(page);
  const { shots, captions } = await log(page);
  expect(shots.map(([s]) => s)).toEqual(['found', 'cut1', 'cut2', 'cut3', 'poster']);
  expect(captions).toEqual(['Found it.', '48 breakdowns.', '35 named.', '3 wrong.']);
  expectCalm(shots);
  await expectPosterThenCaseStudy(page);
});

test('a torch resting away from the plate finds nothing', async ({ page }) => {
  await holdClock(page);
  await page.goto('/');
  // data-time appears with the first picture, so the torch is really looking before it is judged.
  await stepTo(page, 'data-time', /./);
  await page.mouse.move(120, 120, { steps: 4 });
  await page.clock.runFor(1500);
  await expect(root(page)).toHaveAttribute('data-shot', 'dark');
});

test('Turn the light on runs the same cuts and reaches the Case study', async ({ page }) => {
  await watch(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Turn the light on' }).click();
  await onPoster(page);
  const { shots, captions } = await log(page);
  expect(shots.map(([s]) => s)).toEqual(['cut1', 'cut2', 'cut3', 'poster']);
  expect(captions).toEqual(['48 breakdowns.', '35 named.', '3 wrong.']);
  expectCalm(shots);
  await expectPosterThenCaseStudy(page);
});

for (const [name, skip] of [
  ['a key', (page: Page) => page.keyboard.press('Space')],
  ['a press', (page: Page) => page.mouse.click(700, 200)],
] as const) {
  test(`${name} skips the cuts`, async ({ page }) => {
    await watch(page);
    await holdClock(page);
    await page.goto('/');
    await page.getByRole('button', { name: 'Turn the light on' }).click();
    await stepTo(page, 'data-shot', /^cut1$/);
    await skip(page);
    await onPoster(page);
    expect((await log(page)).shots.map(([s]) => s)).toEqual(['cut1', 'poster']);
  });
}

test('moving runs the film, holding rewinds it and resting freezes it', async ({ page }) => {
  await holdClock(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Turn the light on' }).click();
  await stepTo(page, 'data-shot', /^poster$/);
  const time = async () => Number(await root(page).getAttribute('data-time'));
  await expect(root(page)).toHaveAttribute('data-frozen', 'true');
  const frozen = await time();

  for (let i = 0; i < 12; i++) {
    await page.mouse.move(800 + i * 30, 300);
    await page.clock.runFor(60);
  }
  await expect(root(page)).toHaveAttribute('data-frozen', 'false');
  const ran = await time();
  expect(ran).toBeGreaterThan(frozen);

  await page.mouse.down();
  await page.clock.runFor(1000);
  expect(await time()).toBeLessThan(ran);
  await page.mouse.up();
  await page.clock.runFor(1000);

  await expect(root(page)).toHaveAttribute('data-frozen', 'true');
});

test('no contact link on the opening or the poster', async ({ page }) => {
  await page.goto('/');
  const links = () => page.$$eval('a[href]', (as) => as.map((a) => a.getAttribute('href')));
  // The whole page, hidden parts included: the poster's link and the privacy page, nothing that reaches Omkar.
  expect(await links()).toEqual(['/work/faultline/', '/datenschutz/']);
  await page.getByRole('button', { name: 'Turn the light on' }).click();
  await onPoster(page);
  expect(await links()).toEqual(['/work/faultline/', '/datenschutz/']);
});

test('no request leaves the site', async ({ page, baseURL }) => {
  const requested: string[] = [];
  page.on('request', (r) => requested.push(r.url()));
  await page.goto('/');
  await page.getByRole('button', { name: 'Turn the light on' }).click();
  await expectPosterThenCaseStudy(page);
  await page.waitForLoadState('networkidle');
  expect(requested.some((u) => u.endsWith('.woff2'))).toBe(true);
  expect(requested.filter((u) => !u.startsWith('data:') && new URL(u).origin !== new URL(baseURL!).origin)).toEqual([]);
});

test('without WebGL the button still reaches the poster', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      return type === 'webgl2' ? null : original.call(this, type as any, ...(rest as []));
    } as typeof original;
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Turn the light on' }).click();
  await expectPosterThenCaseStudy(page);
});
