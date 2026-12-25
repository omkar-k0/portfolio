import { test, expect } from '@playwright/test';
import { work } from '../src/data/projects';

// The Wireless Trackpad section: the website presents the iPhone trackpad app and links its public repository.
// Run against the production build: npm run build && npm test

const REPO = 'https://github.com/omkar-k0/wireless-trackpad';
const PAGE = '/work/wireless-trackpad/';

test('the work index lists Wireless Trackpad and its row opens the case study', async ({ page }) => {
  await page.goto('/work/');
  const row = page.locator('a.row').filter({ hasText: 'Wireless Trackpad' });
  await expect(row).toHaveCount(1);
  await expect(row).toHaveAttribute('href', PAGE);
  await row.click();
  await expect(page).toHaveURL(new RegExp(`${PAGE}$`));
  await expect(page.locator('h1')).toHaveText('Wireless Trackpad');
});

test('the case study links the public repository from the top button, and the reproduce section clones it', async ({ page }) => {
  await page.goto(PAGE);
  await expect(page.locator('.cs-links a.btn')).toHaveAttribute('href', REPO);
  await expect(page.locator('#reproduce pre.repro')).toContainText(new RegExp(`git clone ${REPO.replaceAll('.', '\\.')}\\s`));
  // Every link into the repository stays inside it, so none points at a private or mistyped address.
  const repoLinks = await page.$$eval('a[href*="github.com/omkar-k0/"]', (as) => as.map((a) => a.getAttribute('href')!));
  expect(repoLinks.length).toBeGreaterThan(0);
  for (const h of repoLinks) expect(h.startsWith(REPO), h).toBe(true);
});

// The ask: show the app's Mac and iPhone screenshots on the website, as the repository's README does.
test('the case study shows the Mac and iPhone screenshots, each loaded and captioned', async ({ page }) => {
  await page.goto(PAGE);
  const expected = [
    '/shots/trackpad-mac-pairing.webp',
    '/shots/trackpad-iphone-scan.webp',
    '/shots/trackpad-iphone-pad.webp',
    '/shots/trackpad-iphone-customise.webp',
    '/shots/trackpad-iphone-midnight.webp',
  ];
  const imgs = page.locator('figure.shot img');
  await expect(imgs).toHaveCount(expected.length);
  for (const [i, src] of expected.entries()) {
    const img = imgs.nth(i);
    await expect(img).toHaveAttribute('src', src);
    await img.scrollIntoViewIfNeeded();
    // A wrong path or a file left out of public/ leaves the picture broken, with no natural width.
    await expect.poll(() => img.evaluate((e: HTMLImageElement) => (e.complete ? e.naturalWidth : 0))).toBeGreaterThan(0);
  }
  await expect(page.locator('#how figure.shot img')).toHaveCount(2);
  await expect(page.locator('#results figure.shot img')).toHaveCount(3);
  for (const cap of await page.locator('figure.shot figcaption').all()) await expect(cap).toContainText('Simulator');
  // The pad picture's round-trip line was read in the Simulator, so its caption keeps it apart from the measured figures.
  await expect(page.locator('#results figure.shot figcaption')).toContainText('not the measurement above');
  await expect(page.locator('.cs')).not.toContainText('not a screenshot');
});

// The numbers come from the repository README's "Measured so far"; the second figure is the missed target.
test('the headline numbers match the README and the missed target is stated', async ({ page }) => {
  const item = work.find((w) => w.href === PAGE)!;
  expect(item.metric.value).toBe('24 ms');
  expect(item.metric.evidence).toBe('measured');
  await page.goto(PAGE);
  const tiles = page.locator('.tiles li');
  await expect(tiles).toHaveCount(4);
  const text = await tiles.allInnerTexts();
  expect(text[0]).toMatch(/24 ms/);
  expect(text[0]).toMatch(/60 ms/);
  expect(text[1]).toMatch(/13 ms/);
  expect(text[1]).toMatch(/86 to 93 ms/);
  expect(text[2]).toMatch(/missed/i);
  expect(text[2]).toMatch(/40 ms/);
  expect(text[3]).toMatch(/pending/i);
  // Each tile names its evidence level and its source in the tag's tooltip.
  for (const t of await tiles.locator('.tag').all()) expect(await t.getAttribute('title')).toMatch(/^Source: .{10,}/);
  await expect(page.locator('#broke')).toContainText('no outside security review');
});
