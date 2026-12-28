import { test, expect } from '@playwright/test';
import { SUBSTACK } from '../src/config';

// Intent (the site owner's request): a "How I build with agents" section on the About page after "How I work", reusing the "How I build" flow.
// Run against the production build: npm run build && npm test

const STEPS = [
  ['Research first', 'Agents read competitors, papers and prior art'],
  ['Agents interview me', 'Every answer written down: a glossary and decision records'],
  ['Spec, then thin slices', 'Each ticket works end to end on its own'],
  ['A crew builds in parallel', 'One copy of the code each, tests first, a second agent reviews'],
  ['I decide', 'Merge, change or drop. Nothing ships without my click'],
];

test('the About page numbers its sections in order, with the new one after How I work', async ({ page }) => {
  await page.goto('/about/');
  const heads = await page.locator('main section h2.label').allTextContents();
  expect(heads.map((h) => h.replace(/\s+/g, ' ').trim())).toEqual([
    '01 Short version',
    '02 How I build',
    '03 How I work',
    '04 How I build with agents',
    '05 Background',
    '06 Tools, and what I used them for',
    '07 Elsewhere',
  ]);
});

test('the new section shows five steps, three reasons, the numbers with their source, the Substack link and the credit', async ({ page }) => {
  await page.goto('/about/');
  const section = page.locator('section', { has: page.locator('h2#agents-h') });
  await expect(section.locator('.section-head p.label')).toHaveText('One conversation, a crew of agents, my decisions');

  const steps = section.locator('ol.flow > li');
  await expect(steps).toHaveCount(5);
  for (const [i, [title, desc]] of STEPS.entries()) {
    await expect(steps.nth(i).locator('.st')).toHaveText(title);
    await expect(steps.nth(i).locator('.sd')).toHaveText(desc);
  }

  const why = section.locator('ul.why > li');
  await expect(why).toHaveText([
    'Interview before code, because a misunderstanding is the most expensive bug.',
    'Small slices, fresh context, because agents lose focus in long sessions.',
    'I keep the decisions, because agents write the code but I answer for it.',
  ]);

  await expect(section.locator('.agents-numbers')).toHaveText(
    '473 tasks · 64 shipped changes · 18 projects · one app went from idea to 14 merged pull requests in 39 hours',
  );
  // The site's rule: no number without a source, a non-public one marked as such.
  await expect(section.locator('.agents-source')).toContainText('(not public)');
  await expect(section.locator('.agents-credit')).toHaveText(
    "Workflow built on Matt Pocock's skills, run in Infinitary (from Kun Chen, creator of firstmate).",
  );
  // The results carousel belongs to the first How I build section only.
  await expect(section.locator('.rc')).toHaveCount(0);
});

test('the Substack link line opens the configured Substack address', async ({ page }) => {
  await page.goto('/about/');
  const link = page.locator('.agents-facts a');
  await expect(link).toHaveText('Read the full write-up on Substack ↗');
  await expect(link).toHaveAttribute('href', SUBSTACK.profile);
  await expect(link).toHaveAttribute('rel', 'noopener');
});

test('reusing the flow leaves the first How I build section as it was', async ({ page }) => {
  await page.goto('/about/');
  const section = page.locator('section', { has: page.locator('h2#how-h') });
  await expect(section.locator('.section-head p.label')).toHaveText('The same design in every project');
  await expect(section.locator('ol.flow .st')).toHaveText([
    'A question comes in',
    'Simple rules try first',
    'Sure of the answer?',
    'AI looks at the hard ones',
    'Answer with its source',
  ]);
  await expect(section.locator('ol.flow li.fork .sd')).toHaveText('Yes: answer now. No: pass it on');
  // The Yes and No keep the section's medium weight, not the browser's bold.
  for (const b of await section.locator('ol.flow li.fork .sd b').all()) await expect(b).toHaveCSS('font-weight', '500');
  await expect(section.locator('ol.flow li').last().locator('.sd')).toHaveText('Or a plain “I can\'t tell”, never a guess');
  await expect(section.locator('.rc')).toHaveCount(1);
  await expect(section.locator('ul.why > li')).toHaveCount(3);
});

for (const [name, size] of [['a phone', { width: 390, height: 844 }], ['a narrow window', { width: 800, height: 900 }], ['a desktop', { width: 1440, height: 900 }]] as const) {
  test(`on ${name} the section stays inside the page, its steps readable`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.goto('/about/');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const section = page.locator('section', { has: page.locator('h2#agents-h') });
    const wrap = (await section.locator('.wrap').boundingBox())!;
    for (const el of await section.locator('.step, .why li, .agents-facts p, .section-head h2, .section-head p').all()) {
      const box = (await el.boundingBox())!;
      expect(box.x + box.width, await el.innerText()).toBeLessThanOrEqual(size.width + 0.5);
      expect(box.x, await el.innerText()).toBeGreaterThanOrEqual(wrap.x - 0.5);
    }
  });
}
