import { test, expect, type Locator, type Page } from '@playwright/test';
import { caseStudies } from '../src/data/projects';
import { filmScenes } from '../src/data/film';
import { LINKS, SITE } from '../src/config';

// The film's dark opening (spec #28, ticket #29), its line-up and scenes (ticket #30), and its stories, saved
// progress and ending (ticket #31), and its sound (ticket #32).
// Runs on the build made with FILM=on.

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

/** A driver that never finishes compiling holds the film in the moment before its first picture. */
const neverCompiles = (page: Page) =>
  page.addInitScript(() => {
    const gl = WebGL2RenderingContext.prototype;
    const { getExtension, getProgramParameter } = gl;
    gl.getExtension = function (this: WebGL2RenderingContext, name: string) {
      return name === 'KHR_parallel_shader_compile' ? { COMPLETION_STATUS_KHR: 0x91b1 } : getExtension.call(this, name);
    } as typeof getExtension;
    gl.getProgramParameter = function (this: WebGL2RenderingContext, program: WebGLProgram, what: number) {
      return what === 0x91b1 ? false : getProgramParameter.call(this, program, what);
    };
  });

test('a key pressed before the picture is ready shows the poster on its flat ground', async ({ page }) => {
  await neverCompiles(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Turn the light on' }).click();
  await page.keyboard.press('Space');
  await onPoster(page);
  // An undrawn canvas is opaque black and would hide the ground under the poster's dark words.
  await expect(page.locator('canvas')).toBeHidden();
});

test('no contact link on the opening or the poster', async ({ page }) => {
  await page.goto('/');
  const links = () => page.$$eval('.film a[href]', (as) => as.map((a) => a.getAttribute('href')));
  // The list for visitors without scripts is out of sight, and holds no way to reach Omkar either.
  await expect(page.locator('.plain')).toBeHidden();
  expect(await contacts(page)).toEqual([]);
  // The whole film, hidden parts included: the poster's link and the privacy page, nothing that reaches Omkar.
  expect(await links()).toEqual(['/datenschutz/']);
  await page.getByRole('button', { name: 'Turn the light on' }).click();
  await onPoster(page);
  expect(await links()).toEqual(['/work/faultline/', '/datenschutz/']);
  await page.getByRole('button', { name: 'Back to the line-up' }).click();
  await expect(page.getByRole('button', { name: 'Pick one for me' })).toBeVisible();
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
  await onPoster(page);
  await page.getByRole('button', { name: 'Back to the line-up' }).click();
  await page.getByRole('button', { name: 'Pick one for me' }).click();
  await onPoster(page);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Werkbank');
  await page.getByRole('button', { name: 'Back to the line-up' }).click();
  await panel(page, 'faultline').click();
  await expectPosterThenCaseStudy(page);
});

const panel = (page: Page, slug: string) => page.locator(`.panels button[data-slug="${slug}"]`);
const slugOf = (href: string) => href.split('/')[2];

/** Projects whose Source visitors cannot open: CovexA's installer and two university papers. */
const NOT_PUBLIC = ['covexa', 'finbert-fusion', 'dax'];

/** Links that reach Omkar, anywhere in the page, hidden parts included. */
const contacts = (page: Page) =>
  page.$$eval('a[href]', (as) => as.map((a) => a.getAttribute('href')!).filter((h) => /^(mailto:|tel:)|\.pdf$|github\.com|linkedin|substack/.test(h)));

const opened = (page: Page, count: number) => expect(page.getByText(`${count} of ${caseStudies.length} opened`, { exact: true })).toBeVisible();

/** Opens the next unopened project from the line-up, skipping its cuts. */
async function openNext(page: Page) {
  await page.getByRole('button', { name: 'Pick one for me' }).click();
  await page.keyboard.press('Space');
  await onPoster(page);
}

async function openFirst(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Turn the light on' }).click();
  await page.keyboard.press('Space');
  await onPoster(page);
}
const toLineup = (page: Page) => page.getByRole('button', { name: 'Back to the line-up' }).click();

/** The numbers each scene's captions must show, typed as read from the Source named beside them. */
const NUMBERS: Record<string, string[]> = {
  faultline: ['48', '35', '3'], // faultline eval/results/heldout/triage.md: 35 of 48 exact, 3 wrong
  werkbank: ['60', '24', '23'], // werkbank reports/eval.md: n = 60, 40.0% routed alone (24), 95.8% of those right (23)
  'guidance-reconciliation-engine': ['188', '184'], // data/processed/eval.json: 188 labelled, accuracy 0.979
  fuelcycle: ['586', '584', '2'], // results/dq_eval.json: 586 injected, 584 caught
  'wireless-trackpad': ['24'], // repository README: touch to cursor p50 24 ms
  'finbert-fusion': ['6,791', '790', '11.6'], // term paper (not public), as on its Case study
  sustainability: ['1,562', '120', '1,442'], // repository README: 120 of 1,562 quantified
  dax: ['32', '1.3'], // FOM paper and transcript (not public), as on its Case study
  esg: ['10', '3'], // public/sources/esg-regression.json: ten companies, three models
  'profile-hud': ['168'], // python -m pytest, as on its Case study
  portfolio: [String(caseStudies.length)], // the Case study list itself
};

test('every project opens from the line-up with its name, facts and a Case study that answers', async ({ page }) => {
  test.setTimeout(240_000);
  await watch(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Turn the light on' }).click();
  await onPoster(page);

  for (const study of caseStudies) {
    const slug = slugOf(study.href);
    const scene = filmScenes.find((s) => s.slug === slug)!;
    await page.getByRole('button', { name: 'Back to the line-up' }).click();
    await expect(page.locator('.panels button')).toHaveCount(caseStudies.length);
    expect.soft(scene.object, `${study.name}: no drawn object`).toBeTruthy();
    if (!scene.object) {
      await panel(page, slug).click();
      await onPoster(page);
      continue;
    }
    await expect
      .poll(() => panel(page, slug).locator('img').evaluate((i: HTMLImageElement) => i.naturalWidth), { message: `${study.name}: no panel picture` })
      .toBeGreaterThan(0);
    const before = (await log(page)).captions.length;
    await panel(page, slug).click();
    await onPoster(page);

    const captions = (await log(page)).captions.slice(before);
    expect(captions, `${study.name}: facts`).toEqual(scene.facts);
    expect(captions, `${study.name}: three facts`).toHaveLength(3);
    expect(captions.join(' ').match(/\d[\d,.]*\d|\d/g) ?? [], `${study.name}: numbers against the Source`).toEqual(NUMBERS[slug] ?? []);
    await expect(root(page), `${study.name}: object not drawn`).toHaveAttribute('data-object', scene.object);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(scene.name);
    // The approved posters: a name on two lines at most, and the one very long name on three.
    const lines = await page.locator('.poster h1').evaluate((h: HTMLElement) => {
      const words = document.createRange();
      words.selectNodeContents(h);
      // Measured flat: the slab is tilted and slams in.
      h.style.animation = h.style.transform = 'none';
      const tops = new Set([...words.getClientRects()].map((r) => Math.round(r.top)));
      h.style.animation = h.style.transform = '';
      return tops.size;
    });
    expect(lines, `${study.name}: lines of the name`).toBeLessThanOrEqual(slug === 'guidance-reconciliation-engine' ? 3 : 2);
    await expect(page.getByRole('link', { name: 'Case study' })).toHaveAttribute('href', study.href);
    // Ticket #31: headline, story and Source line on every poster, and no way to reach Omkar from it.
    await expect(page.locator('.poster .line')).toHaveText(scene.headline!);
    await expect(page.locator('.poster .sub')).toHaveText(scene.story!);
    if (/\d/.test(`${scene.headline} ${scene.story}`)) expect(scene.source, `${study.name}: a number without a Source`).toBeTruthy();
    if (scene.source) await expect(page.locator('.poster .src'), study.name).toHaveText(`Source: ${scene.source}`);
    else await expect(page.locator('.poster .src'), study.name).toBeHidden();
    await expect(page.locator('.poster .src'), `${study.name}: says not public when visitors cannot open the Source`)
      .toHaveText(NOT_PUBLIC.includes(slug) ? /\(not public\)/ : /^(?!.*not public)/);
    expect(await contacts(page), `${study.name}: contact link on a poster`).toEqual([]);
    // The browser's own fetch: a second client reusing a connection the server just closed gets a reset.
    expect(await page.evaluate(async (href) => (await fetch(href)).status, study.href), `${study.name}: Case study address`).toBe(200);
  }

  // Into the line-up and out of it, the picture still changes at most twice a second.
  expectCalm((await log(page)).changes);
});

test('opened panels turn to colour and show the name, and Pick one for me opens the next', async ({ page }) => {
  const total = caseStudies.length;
  await watch(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Turn the light on' }).click();
  await page.keyboard.press('Space');
  await onPoster(page);
  await expect(page.getByText(`1 of ${total} opened`, { exact: true })).toBeVisible();

  // The hand runs the film, rests, and goes for the button as soon as the poster is back.
  let x = 900;
  await expect
    .poll(async () => {
      await page.mouse.move((x = x === 900 ? 960 : 900), 500);
      return root(page).getAttribute('data-frozen');
    }, { intervals: [100] })
    .toBe('false');
  await expect(root(page)).toHaveAttribute('data-frozen', 'true');
  await page.getByRole('button', { name: 'Back to the line-up' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('The line-up.');
  await expect(page.getByText(`One down, ${total - 1} to go. Pick the next one.`, { exact: true })).toBeVisible();
  await expect(panel(page, 'faultline')).toHaveText('faultline');
  await expect(panel(page, 'faultline')).toHaveAccessibleName('faultline, opened');
  await expect(panel(page, 'werkbank')).toHaveText('');
  await expect(panel(page, 'werkbank')).toHaveAccessibleName(`Project 2 of ${total}, not opened yet`);
  const look = (slug: string) => panel(page, slug).locator('img').evaluate((i) => getComputedStyle(i).filter);
  expect(await look('faultline')).toBe('none');
  expect(await look('werkbank')).not.toBe('none');

  // Out of order: the third panel, then the site's pick goes back to the second.
  await panel(page, 'guidance-reconciliation-engine').click();
  await page.keyboard.press('Space');
  await onPoster(page);
  await page.getByRole('button', { name: 'Back to the line-up' }).click();
  await page.getByRole('button', { name: 'Pick one for me' }).click();
  await page.keyboard.press('Space');
  await onPoster(page);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Werkbank');
  await expect(page.getByText(`3 of ${total} opened`, { exact: true })).toBeVisible();
  // The skips above came right after their picks.
  expectCalm((await log(page)).changes);
});

test('a visit left for a Case study carries on, reaches the ending and starts again', async ({ page, request }) => {
  test.setTimeout(240_000);
  const total = caseStudies.length;
  const from = Date.now();
  await openFirst(page);
  for (let i = 2; i <= total / 2; i++) {
    await toLineup(page);
    expect(await contacts(page), 'contact link on the line-up').toEqual([]);
    await openNext(page);
  }

  // Away to a Case study and back by the browser's button.
  await page.getByRole('link', { name: 'Case study' }).click();
  await expect(page).toHaveURL(/\/work\/.+\/$/);
  await page.goBack();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('The line-up.');
  await opened(page, total / 2);
  await expect(page.locator('.panels button.seen')).toHaveCount(total / 2);

  // And once more by the Case study's own link back.
  await openNext(page);
  await page.getByRole('link', { name: 'Case study' }).click();
  await page.getByRole('link', { name: 'Back to the film' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('The line-up.');
  await opened(page, total / 2 + 1);

  for (let i = total / 2 + 2; i <= total; i++) {
    await openNext(page);
    if (i < total) await toLineup(page);
  }
  await expect(page.getByRole('button', { name: 'Back to the line-up' })).toBeHidden();
  expect(await contacts(page), 'contact link on the last poster').toEqual([]);
  await page.getByRole('button', { name: 'One more thing' }).click();

  await expect(page.getByRole('heading', { level: 1 })).toHaveText(SITE.name);
  await expect(page.getByText('I find what is hiding.', { exact: true })).toBeVisible();
  const words = await page.locator('.finale .sub').innerText();
  expect(words).toContain('I build AI systems that know when they are unsure');
  expect(words).toContain(`opened all\u00a0${total}`);
  // The clock started with the visit, not with the return from a Case study.
  const [, amount, unit] = words.match(/You stayed (\d+) (seconds|minutes)/)!;
  const passed = (Date.now() - from) / 1000;
  const stayed = Number(amount) * (unit === 'minutes' ? 60 : 1);
  expect(Math.abs(stayed - passed), `stayed ${amount} ${unit}, ${passed} seconds passed`).toBeLessThan(unit === 'minutes' ? 35 : 8);

  const email = page.getByRole('link', { name: 'Email me' });
  await expect(email).toHaveAttribute('href', new RegExp(`^mailto:${SITE.email}\\?`));
  const cv = (await page.getByRole('link', { name: 'CV', exact: true }).getAttribute('href'))!;
  expect((await request.get(cv)).status(), 'CV').toBe(200);
  await expect(page.getByRole('link', { name: 'GitHub' })).toHaveAttribute('href', LINKS.github);
  expect(await contacts(page)).toHaveLength(3);
  for (const [name, href] of [['About', '/about/'], ['Hiring', '/hiring/'], ['Notes', '/notes/']]) {
    await expect(page.getByRole('link', { name })).toHaveAttribute('href', href);
  }
  await expect(page.getByRole('link', { name: 'Privacy' })).toBeVisible();

  // The line-up still leads to the ending after another look around.
  await page.getByRole('link', { name: 'About' }).click();
  await page.goBack();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(`All ${total}. Nobody talked.`);
  await page.getByRole('button', { name: 'One more thing' }).click();

  await page.getByRole('button', { name: 'Start again' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Something is hiding in the dark.');
  expect(await page.evaluate(() => sessionStorage.length)).toBe(0);
  expect(await contacts(page)).toEqual([]);
  await page.getByRole('button', { name: 'Turn the light on' }).click();
  await page.keyboard.press('Space');
  await onPoster(page);
  await opened(page, 1);
});

test('a new tab starts fresh, and this one keeps its progress over a reload', async ({ page, context }) => {
  await openFirst(page);
  const other = await context.newPage();
  await other.goto('/');
  await expect(other.getByRole('heading', { level: 1 })).toHaveText('Something is hiding in the dark.');
  await page.reload();
  await opened(page, 1);
});

test('a page the browser kept whole comes back with what was opened since', async ({ playwright, baseURL }) => {
  test.setTimeout(120_000);
  // Playwright turns the browser's back-forward cache off, so this visit runs in a browser that has it on.
  const browser = await playwright.chromium.launch({ channel: process.env.PW_CHANNEL ?? 'chrome', ignoreDefaultArgs: ['--disable-back-forward-cache'] });
  const page = await browser.newPage({ baseURL });
  // Noted ahead of the film's own handler: without a kept page this visit would prove nothing.
  await page.addInitScript(() => addEventListener('pageshow', (e) => e.persisted && sessionStorage.setItem('kept', 'true')));
  await openFirst(page);
  await page.getByRole('link', { name: 'Case study' }).click();
  await page.getByRole('link', { name: 'Back to the film' }).click();
  await openNext(page);

  // Back twice: past the Case study, to the page left with one project opened.
  // A page brought back whole fires no second load.
  await page.goBack({ waitUntil: 'commit' });
  await expect(page).toHaveURL(/\/work\/faultline\/$/);
  await page.goBack({ waitUntil: 'commit' });
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('The line-up.');
  const reasons = await page.evaluate(() => JSON.stringify((performance.getEntriesByType('navigation')[0] as any).notRestoredReasons));
  expect(await page.evaluate(() => sessionStorage.getItem('kept')), `the browser loaded the film anew: ${reasons}`).toBe('true');
  await opened(page, 2);
  await openNext(page);
  await opened(page, 3);
  await browser.close();
});

test('the privacy page says what the tab keeps and names the typefaces', async ({ page }) => {
  await openFirst(page);
  const keys = await page.evaluate(() => Object.keys(sessionStorage));
  await page.goto('/datenschutz/');
  const section = page.getByRole('heading', { name: 'Fortschritt im Film' });
  await expect(section).toBeVisible();
  // The key the page names is the one the film writes.
  expect(keys).toEqual(['film']);
  await expect(page.locator('.legal')).toContainText('sessionStorage, Schlüssel „film“');
  await expect(page.locator('.legal')).toContainText('IBM Plex, Shrikhand und Barlow Condensed');
});

/**
 * Listens to what the page sends to the speakers, and counts the audio it makes. `level()` is the loudest sample
 * of the next 0.4 seconds, 0 when nothing plays.
 */
async function listen(page: Page) {
  await page.addInitScript(() => {
    const heard = { contexts: 0, peak: 0, level: async () => ((heard.peak = 0), await new Promise((done) => setTimeout(done, 400)), heard.peak), now: () => 0 };
    (window as any).__heard = heard;
    const taps = new WeakMap<BaseAudioContext, AudioNode>();
    const connect = AudioNode.prototype.connect as (this: AudioNode, to: any) => any;
    window.AudioContext = class extends AudioContext {
      constructor() {
        super();
        heard.contexts++;
      }
    };
    AudioNode.prototype.connect = function (this: AudioNode, to: any) {
      // What the film's volume control feeds, for a test to put its own steady tone through that control.
      if (to instanceof DynamicsCompressorNode) (window as any).__volume = this;
      if (to !== this.context.destination) return connect.call(this, to);
      let tap = taps.get(this.context);
      if (!tap) {
        const meter = this.context.createScriptProcessor(1024, 1, 1);
        meter.onaudioprocess = (e) => {
          for (const v of e.inputBuffer.getChannelData(0)) heard.peak = Math.max(heard.peak, Math.abs(v));
        };
        connect.call(meter, to);
        // Holds the latest 21 ms, for a look at one moment.
        const scope = this.context.createAnalyser();
        scope.fftSize = 1024;
        connect.call(this, scope);
        const latest = new Float32Array(scope.fftSize);
        heard.now = () => (scope.getFloatTimeDomainData(latest), Math.max(...latest.map(Math.abs)));
        taps.set(this.context, (tap = meter));
      }
      connect.call(this, to);
      return connect.call(this, tap);
    } as typeof AudioNode.prototype.connect;
  });
}
const level = (page: Page) => page.evaluate(() => (window as any).__heard.level() as Promise<number>);
const contexts = (page: Page) => page.evaluate(() => (window as any).__heard.contexts as number);
const hide = (page: Page, hidden: boolean) =>
  page.evaluate((hidden) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);
const soundButton = (page: Page) => page.getByRole('button', { name: /^Sound is/ });

test('no audio starts before the press, and the button says and announces its state', async ({ page }) => {
  await listen(page);
  await openFirst(page);
  await expect(soundButton(page)).toHaveText('Sound is off');
  expect(await contexts(page)).toBe(0);
  await soundButton(page).click();
  await expect(soundButton(page)).toHaveText('Sound is on');
  await expect(page.locator('[aria-live]')).toHaveText('Sound is on');
  await expect.poll(() => level(page)).toBeGreaterThan(0.01);
  await soundButton(page).press('Enter');
  await expect(soundButton(page)).toHaveText('Sound is off');
  await expect(page.locator('[aria-live]')).toHaveText('Sound is off');
  await page.waitForTimeout(500);
  expect(await level(page)).toBe(0);
});

test('a hidden tab is silent, and the sound returns with the tab', async ({ page }) => {
  await listen(page);
  await page.goto('/');
  await soundButton(page).click();
  await expect.poll(() => level(page)).toBeGreaterThan(0.01);
  await hide(page, true);
  await page.waitForTimeout(500);
  expect(await level(page)).toBe(0);
  await hide(page, false);
  await expect.poll(() => level(page)).toBeGreaterThan(0.01);
});

test('leaving for another page fades the sound out, and the next visit starts with it off', async ({ page }) => {
  await listen(page);
  await openFirst(page);
  await soundButton(page).click();
  await expect.poll(() => level(page)).toBeGreaterThan(0.01);
  // A steady tone beside the beat, whose gaps would pass for a fade.
  await page.evaluate(() => {
    const volume = (window as any).__volume as AudioNode;
    const tone = volume.context.createOscillator();
    tone.connect(volume);
    tone.start();
  });
  // A slow next page keeps this one alive past the fade.
  await page.route('**/work/faultline/', (route) => setTimeout(() => void route.continue(), 1000));
  // Noted in the page, which is gone too soon to ask from here, and read on the next one.
  await page.evaluate(() => {
    let clicked = 0;
    let label = '';
    let loudest = 0;
    addEventListener('click', () => {
      clicked = performance.now();
      label = document.querySelector('#sound')!.textContent!;
      // After the fade has ended and before the audio is suspended.
      for (const ms of [250, 265, 280]) setTimeout(() => (loudest = Math.max(loudest, (window as any).__heard.now())), ms);
    });
    addEventListener('pagehide', () => localStorage.setItem('left', JSON.stringify({ label, loudest, ms: performance.now() - clicked })));
  });
  await page.getByRole('link', { name: 'Case study' }).click();
  await expect(page).toHaveURL(/\/work\/faultline\/$/);
  const left = JSON.parse(await page.evaluate(() => localStorage.getItem('left')!));
  await page.evaluate(() => localStorage.removeItem('left'));
  expect(left.label).toBe('Sound is off');
  expect(left.loudest, 'the sound was still playing as the page left').toBeLessThan(0.001);
  expect(left.ms, 'the page left before the fade could end').toBeGreaterThanOrEqual(180);
  await page.goBack();
  await expect(soundButton(page)).toHaveText('Sound is off');
  expect(await page.evaluate(() => [localStorage.length, Object.keys(sessionStorage)])).toEqual([0, ['film']]);
});

// Keyboard, screen reader, less motion and no scripts.

/** The picture is drawn at the screen's size, not stretched from a canvas that was still hidden when sized. */
const drawnFull = (page: Page) => expect.poll(() => page.locator('canvas').evaluate((c: HTMLCanvasElement) => c.width)).toBeGreaterThan(1000);

const press = async (page: Page, key: string, times: number) => {
  for (let i = 0; i < times; i++) await page.keyboard.press(key);
};

/** True when the focused control shows it: an outline, or the bar under a line-up panel. */
const focusShows = (page: Page) =>
  page.evaluate(() => {
    const at = document.activeElement!;
    return at.matches('.panels button') ? getComputedStyle(at, '::after').content !== 'none' : getComputedStyle(at).outlineStyle !== 'none';
  });

/** Presses Tab until the control has the focus, and checks the focus shows. */
async function tabTo(page: Page, control: Locator) {
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press('Tab');
    if (await control.evaluate((el) => el === document.activeElement)) {
      expect(await focusShows(page), 'focus does not show').toBe(true);
      return;
    }
  }
  throw new Error(`Tab never reached ${control}`);
}

async function tabReachesAll(page: Page) {
  const controls = await page.locator('.film :is(a[href], button):visible').all();
  expect(controls.length).toBeGreaterThan(0);
  for (const control of controls) await tabTo(page, control);
}

test('a full visit with keys alone: Tab, arrows, Enter and Escape, with the focus in sight and each scene read out', async ({ page }) => {
  test.setTimeout(240_000);
  const total = caseStudies.length;
  const perRow = Math.ceil(total / 2);
  const panels = page.locator('.panels button');
  const heading = page.getByRole('heading', { level: 1 });
  const said = page.locator('.sr');
  const readOut = async (index: number) => {
    const { name, headline, story } = filmScenes[index];
    for (const words of [name, headline!, story!, `${index + 1} of ${total} opened`]) await expect(said).toContainText(words);
  };
  const onLineup = () => expect(root(page)).toHaveAttribute('data-shot', 'lineup');

  await watch(page);
  await page.goto('/');
  await tabReachesAll(page);
  // The torch into a corner, then across to where the plate lies.
  await press(page, 'ArrowLeft', 25);
  await press(page, 'ArrowUp', 25);
  await press(page, 'ArrowRight', 18);
  await press(page, 'ArrowDown', 11);
  await onPoster(page);
  expect((await log(page)).shots.map(([s]) => s)).toEqual(['found', 'cut1', 'cut2', 'cut3', 'poster']);
  await expect(heading).toBeFocused();
  expect(await focusShows(page), 'focus on the name').toBe(true);
  await readOut(0);
  await tabReachesAll(page);

  // The arrows run the poster's film, and the left one, held, rewinds it.
  const time = async () => Number(await root(page).getAttribute('data-time'));
  const frozen = await time();
  await expect.poll(async () => {
    await page.keyboard.press('ArrowRight');
    return time();
  }, { intervals: [100] }).toBeGreaterThan(frozen + 0.5);
  const ran = await time();
  await page.keyboard.down('ArrowLeft');
  await expect.poll(time).toBeLessThan(ran - 0.5);
  await page.keyboard.up('ArrowLeft');
  await expect(root(page)).toHaveAttribute('data-frozen', 'true');

  // Alt and an arrow stay the browser's own shortcut for back and forward: the film neither takes nor acts on them.
  await page.evaluate(() => {
    (window as any).__taken = [];
    // Added after the film's own listener, so it sees what that one did.
    addEventListener('keydown', (e) => e.altKey && e.key.startsWith('Arrow') && (window as any).__taken.push(e.defaultPrevented));
  });
  const rested = await time();
  await page.keyboard.press('Alt+ArrowLeft');
  await page.keyboard.press('Alt+ArrowRight');
  await page.waitForTimeout(700);
  await expect(root(page)).toHaveAttribute('data-frozen', 'true');
  expect(await time()).toBe(rested);

  await page.keyboard.press('Escape');
  await onLineup();
  await expect(said).toContainText(`1 of ${total} opened`);
  // The arrows walk the line-up, along a row and between the two.
  await expect(panels.nth(1)).toBeFocused();
  for (const [key, index] of [['ArrowRight', 2], ['ArrowDown', 2 + perRow], ['ArrowUp', 2], ['ArrowLeft', 1]] as const) {
    await page.keyboard.press(key);
    await expect(panels.nth(index)).toBeFocused();
    expect(await focusShows(page), 'focus on a panel').toBe(true);
  }
  await tabReachesAll(page);
  await panels.nth(1).focus();
  await page.keyboard.press('Alt+ArrowRight');
  await expect(panels.nth(1)).toBeFocused();
  expect(await page.evaluate(() => (window as any).__taken), 'Alt and an arrow were taken').toEqual([false, false, false]);
  // Off the panels, an arrow leads back to the first unopened one.
  await tabTo(page, page.getByRole('button', { name: 'Pick one for me' }));
  await page.keyboard.press('ArrowRight');

  for (let i = 1; i < total; i++) {
    await expect(panels.nth(i)).toBeFocused();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Space');
    await onPoster(page);
    await readOut(i);
    await drawnFull(page);
    if (i < total - 1) {
      await page.keyboard.press('Escape');
      await onLineup();
    }
  }

  await tabTo(page, page.getByRole('button', { name: 'One more thing' }));
  await page.keyboard.press('Enter');
  await expect(heading).toHaveText(SITE.name);
  await expect(said).toContainText(`opened all\u00a0${total}`);
  await tabReachesAll(page);

  // Escape goes back from the ending, and the contact links leave with it.
  await page.keyboard.press('Escape');
  await onLineup();
  await expect(heading).toHaveText(`All ${total}. Nobody talked.`);
  expect(await contacts(page)).toEqual([]);
  await tabTo(page, page.getByRole('button', { name: 'One more thing' }));
  await page.keyboard.press('Enter');
  await tabTo(page, page.getByRole('button', { name: 'Start again' }));
  await page.keyboard.press('Enter');
  await expect(heading).toHaveText('Something is hiding in the dark.');
});

test('on an upright screen Up and Down walk the four rows, and a shorter row ends where it does', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openFirst(page);
  await page.keyboard.press('Escape');
  const panels = page.locator('.panels button');
  await expect(panels.nth(1)).toBeFocused();
  // Rows of 4, 3, 4 and 3.
  for (const [key, index] of [['ArrowDown', 5], ['ArrowDown', 8], ['ArrowUp', 5], ['ArrowUp', 1], ['ArrowRight', 2], ['ArrowRight', 3], ['ArrowDown', 6]] as const) {
    await page.keyboard.press(key);
    await expect(panels.nth(index)).toBeFocused();
  }
});

test('with less motion, a picture that never compiles gives way to the finished one', async ({ page }) => {
  await neverCompiles(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await onPoster(page);
  await expect(page.locator('.picture')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('.picture')).toHaveAttribute('src', new RegExp(`${filmScenes[0].object}-poster\\.[^/]*webp$`));
});

test('with less motion the visit goes straight to still posters, and nothing moves', async ({ page }) => {
  test.setTimeout(240_000);
  const total = caseStudies.length;
  const heading = page.getByRole('heading', { level: 1 });
  const nothingMoves = async (where: string) => {
    expect(await page.evaluate(() => document.getAnimations().length), `animation on ${where}`).toBe(0);
  };
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await watch(page);
  await page.goto('/');

  await onPoster(page);
  await expect(heading).toHaveText('faultline');
  await expect(page.getByText('Move to run the film.')).toBeHidden();
  await expect(root(page)).toHaveAttribute('data-time', /./);
  const time = await root(page).getAttribute('data-time');
  for (let i = 0; i < 10; i++) await page.mouse.move(800 + i * 30, 300);
  await press(page, 'ArrowRight', 5);
  await page.waitForTimeout(700);
  await expect(root(page)).toHaveAttribute('data-frozen', 'true');
  expect(await root(page).getAttribute('data-time')).toBe(time);
  await drawnFull(page);
  await nothingMoves('the first poster');

  for (let i = 2; i <= total; i++) {
    await page.getByRole('button', { name: 'Back to the line-up' }).click();
    await expect(root(page)).toHaveAttribute('data-shot', 'lineup');
    await nothingMoves('the line-up');
    await page.getByRole('button', { name: 'Pick one for me' }).click();
    await opened(page, i);
    await onPoster(page);
    await drawnFull(page);
    await nothingMoves(`poster ${i}`);
  }
  await page.getByRole('button', { name: 'One more thing' }).click();
  await expect(heading).toHaveText(SITE.name);
  await nothingMoves('the ending');

  const { shots, changes, captions } = await log(page);
  expect(new Set([...shots, ...changes].map(([s]) => s))).toEqual(new Set(['poster', 'lineup', 'end']));
  expect(captions).toEqual([]);
});

test.describe('without scripts', () => {
  test.use({ javaScriptEnabled: false });

  test('without scripts the home page links to every Case study and to no contact', async ({ page, request }) => {
    await page.goto('/');
    await expect(page.locator('.film')).toBeHidden();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(SITE.name);
    for (const { name, href } of caseStudies) {
      await expect(page.getByRole('link', { name, exact: true })).toHaveAttribute('href', href);
      expect((await request.get(href)).status(), name).toBe(200);
    }
    expect(await contacts(page)).toEqual([]);
    // The list is longer than a short screen, so the page must scroll to its end.
    await page.setViewportSize({ width: 390, height: 500 });
    const last = caseStudies[caseStudies.length - 1];
    await page.getByRole('link', { name: last.name, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${last.href}$`));
  });
});
