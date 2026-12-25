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

test('the case study has the required sections and the diagram with its caption', async ({ page }) => {
  await page.goto(PAGE);
  const h2 = (await page.locator('.cs h2').allInnerTexts()).join('\n');
  expect(h2).toMatch(/why the obvious/i);
  expect(h2).toMatch(/decisions/i);
  expect(h2).toMatch(/what broke/i);
  expect(h2).toMatch(/reproduce it/i);
  expect(await page.locator('#decisions .decision').count()).toBeGreaterThanOrEqual(2);
  const fig = page.locator('figure:has(svg.flow)');
  await expect(fig).toHaveCount(1);
  await expect(fig.locator('svg')).toHaveAccessibleName(/data path/i);
  // The caption says it is a diagram, so the page never passes it off as a screenshot of the app.
  await expect(fig.locator('figcaption')).toContainText('not a screenshot');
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
