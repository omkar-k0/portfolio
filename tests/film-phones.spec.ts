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

test('without WebGL a full visit shows every poster, the same buttons and the ending', async ({ page }) => {
  test.setTimeout(180_000);
  await page.addInitScript(noWebGL);
  await page.goto('/');
  await expectPicture(page, /plate\.[^/]*webp$/);
  await expect(page.getByText(`One project out of ${TOTAL}. Press to turn the light on.`)).toBeVisible();
  await button(page, 'Turn the light on').click();
  for (let i = 1; i <= TOTAL; i++) {
    await onPoster(page);
    const href = (await page.getByRole('link', { name: 'Case study' }).getAttribute('href'))!;
    await expectPicture(page, posterOf(href.split('/')[2]));
    await expect(page.getByText('to run the film')).toHaveCount(2);
    for (const hint of await page.getByText('to run the film').all()) await expect(hint).toBeHidden();
    if (i === TOTAL) break;
    await button(page, 'Back to the line-up').click();
    await expect(page.locator('.picture')).toBeHidden();
    await button(page, 'Pick one for me').click();
  }
  await button(page, 'One more thing').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(SITE.name);
  await expect(page.getByRole('link', { name: 'Email me' })).toBeVisible();
  await expect(page.locator('.lane i').first()).toHaveAttribute('style', /poster/);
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
  const sizes = new Map<string, Promise<number>>();
  page.on('response', (r) => sizes.set(r.url(), r.body().then((b) => b.length, () => 0)));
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
  const total = (await Promise.all(sizes.values())).reduce((a, b) => a + b, 0);
  console.log(`a full visit loads ${total} bytes in ${sizes.size} files`);
  expect(total).toBeGreaterThan(500_000);
  expect(total).toBeLessThanOrEqual(3_000_000);
});
