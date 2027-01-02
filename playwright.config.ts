import { defineConfig, devices } from '@playwright/test';

const desktop = { ...devices['Desktop Chrome'], channel: process.env.PW_CHANNEL ?? 'chrome', viewport: { width: 1440, height: 900 } };
// Tests of the film build alone, and the tests both builds must pass.
const FILM_ONLY = /(film|film-phones|case-look|page-look)\.spec\.ts/;
const BOTH = /(about-agents|case-studies|covexa|trackpad|visuals)\.spec\.ts/;

// One seam: the production build, served locally, checked in a real browser.
// Until the film launches there are two builds: today's site (`npm run build`) and the film (FILM=on).
export default defineConfig({
  testDir: 'tests',
  fullyParallel: true,
  reporter: [['list']],
  projects: [
    { name: 'site', testIgnore: FILM_ONLY, use: { ...desktop, baseURL: 'http://localhost:4322' } },
    // One test of a film file at a time: they draw on the one graphics card, and side by side the tests that
    // step a stopped clock frame by frame run out of time.
    { name: 'film', testMatch: [FILM_ONLY, BOTH], grepInvert: /@old-home/, fullyParallel: false, use: { ...desktop, baseURL: 'http://localhost:4323' } },
  ],
  webServer: [
    {
      command: 'npx astro preview --port 4322',
      url: 'http://localhost:4322',
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
    {
      // Builds the film itself, and never reuses a server, so the tests cannot run on an older film.
      command: 'npx astro build --outDir dist-film && node scripts/glossary.mjs dist-film && npx astro preview --outDir dist-film --port 4323',
      env: { FILM: 'on' },
      url: 'http://localhost:4323',
      reuseExistingServer: false,
      // The build alone has taken over three minutes on a busy computer.
      timeout: 300_000,
    },
  ],
});
