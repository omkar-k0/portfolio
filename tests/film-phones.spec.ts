import { test, expect, type CDPSession, type Page } from '@playwright/test';
import { caseStudies } from '../src/data/projects';
import { filmScenes } from '../src/data/film';
import { SITE } from '../src/config';

// The film by touch, on small screens and on weak devices (spec #28, ticket #35).
// Runs on the build made with FILM=on.

const TOTAL = caseStudies.length;
const PHONE = { width: 390, height: 844 };
const SMALL = [{ width: 375, height: 667 }, { width: 320, height: 568 }, { width: 844, height: 390 }];
const touch = { viewport: PHONE, hasTouch: true, isMobile: true, deviceScaleFactor: 3 };

const root = (page: Page) => page.locator('.film');
const onPoster = (page: Page) => expect(root(page)).toHaveAttribute('data-shot', 'poster', { timeout: 30_000 });
const time = async (page: Page) => Number(await root(page).getAttribute('data-time'));
const button = (page: Page, name: string) => page.getByRole('button', { name });

/** A finger, as the browser hears one. */
async function finger(page: Page) {
  const cdp: CDPSession = await page.context().newCDPSession(page);
  const at = (type: 'touchStart' | 'touchMove' | 'touchEnd', x = 0, y = 0) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  return { down: (x: number, y: number) => at('touchStart', x, y), move: (x: number, y: number) => at('touchMove', x, y), up: () => at('touchEnd') };
}

/** Rests a finger on one place after another above the words until the plate is found. */
async function search(page: Page) {
  const hand = await finger(page);
  const { width, height } = page.viewportSize()!;
  await hand.down(width / 2, height * 0.3);
  for (const y of [0.3, 0.22, 0.38, 0.15, 0.45]) {
    for (const x of [0.5, 0.32, 0.68, 0.2, 0.8]) {
      await hand.move(width * x, height * y);
      const found = await root(page).evaluate((el) => new Promise<boolean>((done) => {
        const until = performance.now() + 700;
        const look = () => (el as HTMLElement).dataset.shot !== 'dark' ? done(true) : performance.now() > until ? done(false) : requestAnimationFrame(look);
        look();
      }));
      if (found) return hand.up();
    }
  }
  throw new Error('the plate was not found');
}

const rows = (page: Page) => page.locator('.panels .row').evaluateAll((all) => all.map((row) => row.children.length));

test.describe('by touch, on an upright phone', () => {
  test.use(touch);

  test('a finger finds the plate, runs and rewinds the film, and gets to the ending', async ({ page }) => {
    test.setTimeout(240_000);
    await page.goto('/');
    await expect(page.getByText('Drag your finger and find it.')).toBeVisible();
    await expect(page.getByText('Your pointer is the torch.')).toBeHidden();
    await search(page);
    await onPoster(page);

    // The object is on top and the words are below it.
    const words = (await page.locator('.pan').boundingBox())!;
    expect(words.y).toBeGreaterThan(PHONE.height * 0.3);

    const hand = await finger(page);
    const frozen = await time(page);
    // A drag, slower than a hold takes to begin, runs the film forwards.
    await hand.down(40, 180);
    for (let i = 1; i <= 25; i++) {
      await hand.move(40 + i * 12, 180);
      await page.waitForTimeout(60);
    }
    await expect(root(page)).toHaveAttribute('data-frozen', 'false');
    const ran = await time(page);
    expect(ran, 'dragging runs the film').toBeGreaterThan(frozen + 0.5);
    // The finger rests, and the film goes back.
    await page.waitForTimeout(900);
    expect(await time(page), 'holding rewinds it').toBeLessThan(ran - 0.3);
    await hand.up();
    await expect(root(page)).toHaveAttribute('data-frozen', 'true');

    await button(page, 'Back to the line-up').tap();
    expect(await rows(page)).toEqual([4, 3, 4, 3]);
    for (let i = 2; i <= TOTAL; i++) {
      await button(page, 'Pick one for me').tap();
      // A tap on the picture skips the cuts.
      await expect(root(page)).toHaveAttribute('data-shot', /^cut/);
      await page.locator('.stage').tap({ position: { x: 100, y: 100 } });
      await onPoster(page);
      if (i < TOTAL) await button(page, 'Back to the line-up').tap();
    }
    await button(page, 'One more thing').tap();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(SITE.name);
    await expect(page.getByRole('link', { name: 'Email me' })).toBeVisible();
  });

  test('skipping while the picked panel still covers the screen gets a full-size poster', async ({ page }) => {
    await page.goto('/');
    await button(page, 'Turn the light on').tap();
    await page.keyboard.press('Space');
    await onPoster(page);
    await button(page, 'Back to the line-up').tap();
    await button(page, 'Pick one for me').tap();
    await page.keyboard.press('Space');
    await onPoster(page);
    const canvas = page.locator('.stage canvas');
    await expect(canvas).toBeVisible();
    await expect.poll(() => canvas.evaluate((c: HTMLCanvasElement) => c.width - c.clientWidth)).toBeGreaterThanOrEqual(0);
  });
});

/**
 * Every word and button on screen that is cut off or has something over it, at the size the page has now.
 * Measured with the entrance animations finished.
 */
const spoiled = (page: Page) => page.evaluate(async () => {
  await document.fonts.ready;
  await new Promise((done) => setTimeout(done, 120));
  document.getAnimations().forEach((a) => a.effect?.getComputedTiming().iterations === Infinity || a.finish());
  // So that elementFromPoint sees what is painted, not only what can be pressed.
  const style = document.head.appendChild(Object.assign(document.createElement('style'), { textContent: '.film * { pointer-events: auto !important; }' }));
  const faults: string[] = [];
  for (const element of document.querySelectorAll<HTMLElement>('.pan :is(h1, .line, .sub, .sub span, .src, .count, .try span, button, a), .panels button, .panels span')) {
    if (!element.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
    const name = `${element.tagName.toLowerCase()} "${(element.textContent || element.getAttribute('aria-label') || '').trim().slice(0, 30)}"`;
    const panel = element.closest<HTMLElement>('.panels button');
    const words = document.createRange();
    words.selectNodeContents(element);
    // A button must show whole; words are measured where their letters are.
    const boxes = element.matches('button, a') && !panel ? [element.getBoundingClientRect()] : [...words.getClientRects()];
    if (panel) {
      // The panels' outer edges run off the screen by design; only a name on one has to fit.
      if (element !== panel) {
        const [own, around] = [element.getBoundingClientRect(), panel.getBoundingClientRect()];
        if (own.left < Math.max(0, around.left) - 1 || own.right > Math.min(innerWidth, around.right) + 1) faults.push(`${name} is cut off`);
      }
      continue;
    }
    for (const box of boxes) {
      if (box.width < 1) continue;
      if (box.left < -1 || box.top < -1 || box.right > innerWidth + 1 || box.bottom > innerHeight + 1) {
        faults.push(`${name} runs off the screen`);
        break;
      }
      // A tilted or wrapped box: its middle and the middles of its sides.
      const y = box.top + box.height / 2;
      const over = [0.15, 0.5, 0.85].map((x) => document.elementFromPoint(box.left + box.width * x, y))
        .find((hit) => hit && !element.contains(hit) && !hit.contains(element));
      if (over) {
        faults.push(`${name} is under ${over.tagName.toLowerCase()}.${over.className}`);
        break;
      }
    }
    if (element.scrollWidth > element.clientWidth + 1 && element.clientWidth) faults.push(`${name} spills out of its box`);
  }
  style.remove();
  return faults;
});

async function expectWhole(page: Page, where: string) {
  const size = page.viewportSize()!;
  for (const small of SMALL) {
    await page.setViewportSize(small);
    expect.soft(await spoiled(page), `${where} at ${small.width} by ${small.height}`).toEqual([]);
  }
  await page.setViewportSize(size);
}

test.describe('on small screens', () => {
  test.use({ ...touch, viewport: SMALL[0] });

  test('no button or word is cut off or covered', async ({ page }) => {
    test.setTimeout(420_000);
    await page.goto('/');
    await expectWhole(page, 'the opening');
    await button(page, 'Turn the light on').tap();
    await page.keyboard.press('Space');
    await onPoster(page);
    await expectWhole(page, 'the first poster');
    for (let i = 2; i <= TOTAL; i++) {
      await button(page, 'Back to the line-up').tap();
      if (i === 2 || i === TOTAL) await expectWhole(page, `the line-up with ${i - 1} opened`);
      await button(page, 'Pick one for me').tap();
      await page.keyboard.press('Space');
      await onPoster(page);
      await expectWhole(page, `poster ${i}`);
    }
    await button(page, 'One more thing').tap();
    await expect(page.getByRole('link', { name: 'Email me' })).toBeVisible();
    await expectWhole(page, 'the ending');
    await page.reload();
    await expect(button(page, 'One more thing')).toBeVisible();
    await expectWhole(page, 'the line-up with all opened');
  });
});

const noWebGL = () => {
  const original = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
    return type === 'webgl2' ? null : original.call(this, type as any, ...(rest as []));
  } as typeof original;
};

/** The finished picture on screen: shown, loaded, and the one this address names. */
async function expectPicture(page: Page, name: RegExp) {
  const picture = page.locator('.picture');
  await expect(picture).toBeVisible();
  await expect(picture).toHaveAttribute('src', name);
  await expect.poll(() => picture.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth)).toBeGreaterThan(0);
}

const posterOf = (slug: string) => new RegExp(`${filmScenes.find((s) => s.slug === slug)!.object}-poster\\.[^/]*webp$`);

test.describe('without WebGL, on a phone', () => {
  test.use(touch);

  test('without WebGL a full visit shows every poster, the same buttons and the ending', async ({ page }) => {
    test.setTimeout(420_000);
    await page.addInitScript(noWebGL);
    await page.goto('/');
    await expectPicture(page, /plate\.[^/]*webp$/);
    await expect(page.getByText(`One project out of ${TOTAL}. Press to turn the light on.`)).toBeVisible();
    await expectWhole(page, 'the opening');
    await button(page, 'Turn the light on').tap();
    for (let i = 1; i <= TOTAL; i++) {
      await onPoster(page);
      const href = (await page.getByRole('link', { name: 'Case study' }).getAttribute('href'))!;
      await expectPicture(page, posterOf(href.split('/')[2]));
      await expect(page.getByText('to run the film')).toHaveCount(2);
      for (const hint of await page.getByText('to run the film').all()) await expect(hint).toBeHidden();
      // The first, and the longest name.
      if (i === 1 || i === 3) await expectWhole(page, `poster ${i}`);
      if (i === TOTAL) break;
      await button(page, 'Back to the line-up').tap();
      await expect(page.locator('.picture')).toBeHidden();
      await button(page, 'Pick one for me').tap();
    }
    await button(page, 'One more thing').tap();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(SITE.name);
    await expect(page.getByRole('link', { name: 'Email me' })).toBeVisible();
    await expect(page.locator('.lane i').first()).toHaveAttribute('style', /poster/);
    await expectWhole(page, 'the ending');
  });
});

test('a graphics context lost in mid-visit gives way to the pictures', async ({ page }) => {
  await page.goto('/');
  await button(page, 'Turn the light on').click();
  await page.keyboard.press('Space');
  await onPoster(page);
  await page.locator('canvas').evaluate((c: HTMLCanvasElement) => c.getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext());
  await expectPicture(page, posterOf('faultline'));
  await expect(page.locator('canvas')).toBeHidden();
});

/** Takes the graphics context away, as a phone short of memory does. */
const lose = (page: Page) => page.locator('canvas').evaluate((c: HTMLCanvasElement) => c.getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext());

test('a context lost on "Found it." still opens the first project', async ({ page }) => {
  await page.addInitScript(() => addEventListener('DOMContentLoaded', () => {
    const film = document.querySelector<HTMLElement>('.film')!;
    new MutationObserver((_, watching) => {
      if (film.dataset.shot !== 'found') return;
      watching.disconnect();
      film.querySelector('canvas')!.getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext();
    }).observe(film, { attributeFilter: ['data-shot'] });
  }));
  await page.setViewportSize(PHONE);
  await page.goto('/');
  await expect(root(page)).toHaveAttribute('data-time', /./);
  // Rest the pointer on place after place above the words.
  search: for (const y of [0.3, 0.22, 0.38, 0.15, 0.45]) {
    for (const x of [0.5, 0.32, 0.68, 0.2, 0.8]) {
      await page.mouse.move(PHONE.width * x, PHONE.height * y);
      await page.waitForTimeout(700);
      if ((await root(page).getAttribute('data-shot')) !== 'dark') break search;
    }
  }
  await onPoster(page);
  await expectPicture(page, posterOf('faultline'));
});

test('a context lost during a cut keeps the poster for its turn', async ({ page }) => {
  // A clock the test steps, so that the two cuts are less than a second apart however slow the computer is.
  await page.clock.install({ time: 0 });
  await page.clock.pauseAt(1000);
  await page.goto('/');
  await button(page, 'Turn the light on').click();
  const stepTo = (shot: string) => expect.poll(async () => {
    await page.clock.runFor(20);
    return root(page).getAttribute('data-shot');
  }, { timeout: 30_000, intervals: [1] }).toBe(shot);
  await stepTo('cut2');
  await lose(page);
  await expect(root(page)).toHaveAttribute('data-pictures', 'true');
  expect(await root(page).getAttribute('data-shot'), 'the next change of the picture waits').toBe('cut2');
  await expect(page.locator('.picture')).toBeHidden();
  await stepTo('poster');
  await expectPicture(page, posterOf('faultline'));
});

test('a context lost while the film runs settles on the finished poster', async ({ page }) => {
  await page.goto('/');
  await button(page, 'Turn the light on').click();
  await page.keyboard.press('Space');
  await onPoster(page);
  let x = 900;
  await expect.poll(async () => {
    await page.mouse.move((x = x === 900 ? 960 : 900), 500);
    return root(page).getAttribute('data-frozen');
  }, { intervals: [100] }).toBe('false');
  await lose(page);
  await expect(root(page)).toHaveAttribute('data-frozen', 'true');
  await expectPicture(page, posterOf('faultline'));
});

test('a low wide window keeps both lanes of the ending above the words', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 580 });
  const opened = JSON.stringify({ opened: caseStudies.map((c) => c.href.split('/')[2]), started: Date.now() });
  await page.addInitScript((progress) => sessionStorage.setItem('film', progress), opened);
  await page.goto('/');
  await button(page, 'One more thing').click();
  await expect(page.locator('.lane')).toHaveCount(2);
  for (const lane of await page.locator('.lane').all()) await expect(lane).toBeVisible();
  // Measured on the second lane's pictures that stand over the name, slant and all.
  const below = await page.evaluate(() => {
    const name = document.querySelector('.finale h1')!.getBoundingClientRect();
    const over = [...document.querySelectorAll('.lane + .lane i')]
      .map((i) => i.getBoundingClientRect())
      .filter((i) => i.right > name.left && i.left < name.right);
    // How much of its height a picture has below the top of the name, at worst.
    return over.length ? Math.max(...over.map((i) => (i.bottom - name.top) / i.height)) : NaN;
  });
  // Its foot fades into the words' field, behind the name.
  expect(below, 'more than a third of every picture in the second lane stands clear above the name').toBeLessThan(2 / 3);
});

test('a slow device lowers the picture quality first, then switches to pictures', async ({ page }) => {
  // A drawing that holds the page for as long as the test says.
  await page.addInitScript(() => {
    const gl = WebGL2RenderingContext.prototype;
    const draw = gl.drawArrays;
    (window as any).__delay = 0;
    gl.drawArrays = function (this: WebGL2RenderingContext, ...args) {
      const until = performance.now() + (window as any).__delay;
      while (performance.now() < until);
      draw.apply(this, args);
    };
  });
  const delay = (ms: number) => page.evaluate((to) => ((window as any).__delay = to), ms);
  const width = () => page.locator('canvas').evaluate((c: HTMLCanvasElement) => c.width);
  await page.goto('/');
  await expect(root(page)).toHaveAttribute('data-time', /./);
  const full = await width();

  // About thirty frames a second: less resolution is enough to stay with the film.
  await delay(28);
  await expect.poll(width, { timeout: 30_000 }).toBeLessThan(full * 0.7);
  await expect(root(page)).not.toHaveAttribute('data-pictures', 'true');

  await delay(90);
  await expect(root(page)).toHaveAttribute('data-pictures', 'true', { timeout: 60_000 });
  await expectPicture(page, /plate\.[^/]*webp$/);
  await button(page, 'Turn the light on').click();
  await onPoster(page);
  await expectPicture(page, posterOf('faultline'));
});

test('everything a full visit loads is at most 3 MB', async ({ page }) => {
  test.setTimeout(240_000);
  const sizes = new Map<string, Promise<number | Error>>();
  // A file that cannot be read fails the test: counting it as nothing would undercount the visit.
  // The host adds its own scripts under /_vercel/; a local build answers 404 for them, and Chrome may keep no body.
  page.on('response', (r) => r.url().includes('/_vercel/') || sizes.set(r.url(), r.body().then((b) => b.length, (error) => new Error(`${r.url()}: ${error}`))));
  await page.goto('/');
  await button(page, 'Turn the light on').click();
  await page.keyboard.press('Space');
  await onPoster(page);
  for (let i = 2; i <= TOTAL; i++) {
    await button(page, 'Back to the line-up').click();
    await button(page, 'Pick one for me').click();
    await page.keyboard.press('Space');
    await onPoster(page);
  }
  await button(page, 'One more thing').click();
  await page.waitForLoadState('networkidle');
  const read = await Promise.all(sizes.values());
  expect(read.filter((size) => size instanceof Error).map(String), 'files that could not be read').toEqual([]);
  const total = (read as number[]).reduce((a, b) => a + b, 0);
  console.log(`a full visit loads ${total} bytes in ${sizes.size} files`);
  expect(total).toBeGreaterThan(500_000);
  expect(total).toBeLessThanOrEqual(3_000_000);
});
