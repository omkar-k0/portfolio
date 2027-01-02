import { defineConfig, devices } from '@playwright/test';

const desktop = { ...devices['Desktop Chrome'], channel: process.env.PW_CHANNEL ?? 'chrome', viewport: { width: 1440, height: 900 } };
// Tests of the film build alone, and the tests both builds must pass.
const FILM_ONLY = /(film|film-phones|case-look|page-look)\.spec\.ts/;
const BOTH = /(about-agents|case-studies|covexa|trackpad|visuals)\.spec\.ts/;

// One server per build and run, never a reused one: the run builds the site it tests, and fails if the port is taken.
const server = (port: number, outDir: string, FILM: string) => ({
  command: `node scripts/test-server.mjs ${port} ${outDir}`,
  env: { FILM },
  url: `http://127.0.0.1:${port}`,
  reuseExistingServer: false,
  // The build alone has taken over three minutes on a busy computer.
  timeout: 300_000,
});

// One seam: the production build, served locally, checked in a real browser.
// Until the film launches there are two builds: today's site (`npm run build`) and the film (FILM=on).
export default defineConfig({
  testDir: 'tests',
  fullyParallel: true,
  reporter: [['list']],
  projects: [
    { name: 'site', testIgnore: FILM_ONLY, use: { ...desktop, baseURL: 'http://127.0.0.1:4322' } },
    // One test of a film file at a time: they draw on the one graphics card, and side by side the tests that
    // step a stopped clock frame by frame run out of time.
    { name: 'film', testMatch: [FILM_ONLY, BOTH], grepInvert: /@old-home/, fullyParallel: false, use: { ...desktop, baseURL: 'http://127.0.0.1:4323' } },
  ],
  webServer: [server(4322, 'dist', ''), server(4323, 'dist-film', 'on')],
});
