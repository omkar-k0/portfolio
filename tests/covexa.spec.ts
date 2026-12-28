import { test, expect } from '@playwright/test';

// CovexA was client work at a company. The site owner managed it and asked for a page that says so, credits the
// developers, names no client and shows a diagram instead of the program's screens.
// Run against the production build: npm run build && npm test

const PAGE = '/work/covexa/';

test('the summary says I managed CovexA and credits the developers with the code', async ({ page }) => {
  await page.goto(PAGE);
  const role = page.locator('.tldr dl > div').filter({ hasText: 'My role' });
  await expect(role).toContainText('I managed it');
  await expect(role).toContainText('two developers at the company wrote the code');
});

test('CovexA shows a diagram labelled as one, and no picture of the program', async ({ page }) => {
  await page.goto(PAGE);
  await expect(page.locator('#how figure li')).toHaveCount(4);
  await expect(page.locator('#how .caption')).toContainText('not a screenshot');
  await expect(page.locator('article.cs img')).toHaveCount(0);
});

// README rule: no number without a source, and a source visitors cannot open is marked not public.
test('each CovexA figure names its source, and the unrecorded saving is pending', async ({ page }) => {
  await page.goto(PAGE);
  const tags = page.locator('.tiles .tag');
  await expect(tags).toHaveText(['measured', 'measured', 'pending']);
  await expect(tags.nth(0)).toHaveAttribute('title', /^Source: .*not public/);
  await expect(tags.nth(1)).toHaveAttribute('title', /^Source: .*not public/);
  await expect(tags.nth(2)).toHaveAttribute('title', /^Source: none/);
  await page.goto('/work/');
  await expect(page.locator('a.row').filter({ hasText: 'CovexA' }).locator('.tag')).toHaveAttribute('title', /^Source: .*not public/);
});
