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

interface FilmLog {
  /** Each new shot, with the moment it appeared. */
  shots: [string, number][];
  /** Each change of the whole picture: a new shot, or the poster and its running film trading places. */
  changes: [string, number][];
  captions: string[];
  /** What was on screen as each shot began: the object's own clock, and whether the opening headline showed. */
  began: Record<string, { time: number; headline: string }>;
}

/** Notes every change of the picture and every caption, with the moment it appeared. */
async function watch(page: Page) {
  await page.addInitScript(() => {
    const log: FilmLog = { shots: [], changes: [], captions: [], began: {} };
    (window as any).__film = log;
    addEventListener('DOMContentLoaded', () => {
      const film = document.querySelector<HTMLElement>('.film')!;
      const cap = film.querySelector('.cap')!;
      const headline = film.querySelector('.opening h1')!;
      let shot = film.dataset.shot;
      let picture = shot;
      new MutationObserver(() => {
        const now = performance.now();
        const next = film.dataset.shot!;
        const state = next === 'poster' && film.dataset.frozen === 'false' ? 'running' : next;
        if (state !== picture) log.changes.push([(picture = state), now]);
        if (next === shot) return;
        shot = next;
        log.shots.push([next, now]);
        log.began[next] = { time: Number(film.dataset.time), headline: getComputedStyle(headline).visibility };
      }).observe(film, { attributeFilter: ['data-shot', 'data-frozen'] });
      new MutationObserver(() => cap.textContent && log.captions.push(cap.textContent))
        .observe(cap, { childList: true });
    });
  });
}
const log = (page: Page) => page.evaluate(() => (window as any).__film as FilmLog);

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
  // The approved poster sets the name on a slab, with the slab's margin on both sides.
  const spill = await page.locator('.poster h1').evaluate((h: HTMLElement) => {
    // Measured flat: the slab is tilted and slams in.
    h.style.animation = 'none';
    h.style.transform = 'none';
    const words = document.createRange();
    words.selectNodeContents(h);
    const text = words.getBoundingClientRect();
    const slab = h.getBoundingClientRect();
    const { paddingLeft, paddingRight } = getComputedStyle(h);
    return Math.max(slab.left + parseFloat(paddingLeft) - text.left, text.right - slab.right + parseFloat(paddingRight));
  });
  expect(spill, 'name runs into the margin of its slab').toBeLessThanOrEqual(1);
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
  const { shots, captions, began } = await log(page);
  expect(shots.map(([s]) => s)).toEqual(['found', 'cut1', 'cut2', 'cut3', 'poster']);
  expect(began.found.headline, '"Found it." is read on its own').toBe('hidden');
  // The plate's loop breaks it one second in, and the third cut starts with it whole.
  expect(began.cut3.time).toBeLessThan(1);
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

  for (let i = 0; i < 24; i++) {
    await page.mouse.move(800 + i * 15, 300);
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

test('the poster and its running film trade places at most twice a second', async ({ page }) => {
  await watch(page);
  await holdClock(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Turn the light on' }).click();
  let x = 800;
  const move = () => page.mouse.move((x = x === 800 ? 900 : 800), 300);
  // A hand that keeps moving while the cuts end and after.
  await expect.poll(async () => {
    await move();
    await page.clock.runFor(40);
    return root(page).getAttribute('data-shot');
  }, { timeout: 30_000, intervals: [1] }).toBe('poster');
  for (let i = 0; i < 40; i++) {
    await move();
    await page.clock.runFor(40);
  }
  // Then one that keeps stopping and starting.
  for (let i = 0; i < 6; i++) {
    await page.clock.runFor(500);
    await move();
  }
  await page.clock.runFor(2000);
  const { changes } = await log(page);
  expect(changes.filter(([c]) => c === 'running').length, 'the film ran').toBeGreaterThan(1);
  expectCalm(changes);
});

test('a key pressed before the picture is ready shows the poster on its flat ground', async ({ page }) => {
  // A driver that never finishes compiling holds the film in the moment before its first picture.
  await page.addInitScript(() => {
    const gl = WebGL2RenderingContext.prototype;
    const { getExtension, getProgramParameter } = gl;
    gl.getExtension = function (this: WebGL2RenderingContext, name: string) {
      return name === 'KHR_parallel_shader_compile' ? { COMPLETION_STATUS_KHR: 0x91b1 } : getExtension.call(this, name);
    } as typeof getExtension;
    gl.getProgramParameter = function (this: WebGL2RenderingContext, program: WebGLProgram, what: number) {
      return what === 0x91b1 ? false : getProgramParameter.call(this, program, what);
    };
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Turn the light on' }).click();
  await page.keyboard.press('Space');
  await onPoster(page);
  // An undrawn canvas is opaque black and would hide the ground under the poster's dark words.
  await expect(page.locator('canvas')).toBeHidden();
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
