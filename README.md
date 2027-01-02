# Portfolio

Source of [omkarkhadilkar.dev](https://omkarkhadilkar.dev): an Applied AI Engineer portfolio built around one idea, confidence gating. Cheap rules handle routine cases, a language model judges only the ambiguous rest, and every answer carries a confidence score, a citation, or the word *unverifiable*.

## Principles

- **No number without a source.** Every figure on the site lives in `src/data/projects.ts` with its evidence level (`measured`, `backtested`, `synthetic`, `pending`) and the file it came from. Unmeasured results show as pending, never estimated.
- **Readable first.** Static HTML, content visible without JavaScript, `prefers-reduced-motion` respected, no WebGL. The film (below) changes this where it is turned on: its objects are drawn with WebGL ([why](docs/adr/0001-webgl-for-the-film.md)).
- **No third-party requests.** Fonts (IBM Plex Sans and Mono) are self-hosted via Fontsource, so visitors' IP addresses are not sent to Google.
- **Light by default**, dark on request (stored per browser).

## Stack

[Astro](https://astro.build) 5, plain CSS with design tokens in `src/styles/global.css`, deployed on Vercel.

## Structure

```
src/
  config.ts            name, pitch, email, social links
  data/projects.ts     every project, metric and pipeline stage
  styles/global.css    tokens (colour, type, grid), light and dark; Project kind → colour
  layouts/Base.astro   head, theme script, nav, footer
  components/          Nav, Footer, EvidenceTag, Pipeline
  lib/substack.ts      fetches Substack posts at build time (never fails the build)
  pages/               home, work index, case studies, hiring, about, notes, rss.xml, privacy
```

## Run locally

```bash
npm install
npm run dev      # http://localhost:4321
npm run build    # static output in dist/
npm test         # builds both sites and runs the Playwright checks on them (uses your installed Chrome)
```

`tests/visuals.spec.ts` checks scoring criterion 9 (first visual impression), the case-study reading-progress bar and the photo slot against the production build. `tests/case-studies.spec.ts` checks that every on-site project link opens a real page, that Previous / Next runs through every Case study in work-index order, and that each new Case study has the required sections and a captioned screenshot (CovexA, company software, shows a diagram instead). `tests/covexa.spec.ts` checks the CovexA role, credit, diagram and sources. `tests/about-agents.spec.ts` checks the About page's "How I build with agents" section and that the section numbers run in order. `tests/trackpad.spec.ts` also checks that the Wireless Trackpad Case study shows the app's Mac and iPhone screenshots, copied from that repository's `docs/screenshots`. Two shipping gates fail the build if any page contains `[CONFIRM]` or if a "How it works" link or work-index row leaves the site. Both suites take the list of Case studies from `src/data/projects.ts`. `scripts/capture-shot.mjs` turns part of a built page into a WebP screenshot for a home card.

`public/sources/esg-regression.json` (and the raw `.txt`) is the Source for the ESG and bond spreads Case study. `scripts/esg-results.py` makes it by running the ESG repository's own `scripts/regression.py`, unchanged, on its committed panel data. See the script for the commands.

## Film

The site is being rebuilt as a short film, in steps. It stays off until it launches: `FILM=on npm run build` (PowerShell: `$env:FILM='on'; npm run build`) swaps the home page for the film, and a normal build is unchanged. So far it has the dark opening, a line-up with one slanted panel per case study, each project's scene and poster (headline, story and Source), and the ending with the contact links, which are in no other part of the film. Keys alone do a whole visit (Tab, arrows, Enter, Escape). With less motion set, the film starts on the first still poster, with no dark opening, cuts or moving strips. Without scripts the home page is a list of links to all case studies. Lighthouse 12.8.2 scores the film's accessibility 100 on mobile and desktop (measured 2 January 2027). The opened projects and the start of the visit stay in the tab's session storage (`src/film/progress.ts`), so a visitor back from a case study lands on the line-up; the film build's privacy page says so. It works by touch: a finger is the torch, dragging runs the film and resting rewinds it. An upright phone shows the object above the words and the line-up in four rows. A device without WebGL 2 gets the finished pictures, with the same buttons and ending; a slow one first draws at a lower resolution and then switches to the pictures by itself. It has a bass and drum loop, a click at each freeze and a chord at the ending, made in the browser by `src/film/sound.ts` with no sound files: off until the visitor presses the button, and nothing about it is stored. The Case study pages and the other pages have the film's look: its colours, posters above each title and a red footer (`src/film/pages.css`). The Grade Lens privacy page keeps today's look. The Case study about this site gets one dated line saying it describes the first version. The film's share picture and browser icon are in `src/film/public/` and replace today's in the film build; `node --experimental-strip-types scripts/film-share-picture.mjs` redraws the picture. `src/data/film.ts` has one entry per case study, and a case study without a drawn object (`src/film/objects/`) fails `tests/film.spec.ts`, which names it. The pictures in the line-up are rendered from those objects: run `node scripts/film-stills.mjs` after changing one (needs Chrome). Its code is in `src/film/`, its words in `src/data/film.ts`, and its two typefaces (Shrikhand, Barlow Condensed) with their licences in `src/film/fonts/`.

`npm test` builds both sites itself and serves each on its own server (ports 4322 and 4323); it fails if either port is taken. It runs today's tests on the build in `dist/`, and on the film build in `dist-film/` it runs `tests/film.spec.ts`, `tests/film-phones.spec.ts` (touch, small screens, no WebGL, slow drawing, page weight), `tests/case-look.spec.ts` (Case studies) and `tests/page-look.spec.ts` (the other pages) for same words in both builds, contrast, header and footer, and the Case study and About tests again, leaving out those tagged `@old-home`.

## Photo

Put a square photo (at least 480 px) in `public/` and set `SITE.photo` in `src/config.ts`. It then appears in the hero, on `/hiring/` and on `/about/`. Left empty, nothing is shown.

## Milestones

1. **Live** — home page on omkarkhadilkar.dev via Vercel; no dead links; 404, sitemap, social preview image; legal pages.
2. **Case studies** — Guidance Reconciliation Engine (template), then faultline, Werkbank, FinBERT fusion; `/work/` index.
3. **Recruiter layer** — `/hiring/` (EN + DE, CV and Lebenslauf), `/about/`, German summaries on flagships.
4. **Polish** — `/notes/` linked to Substack with RSS, accessibility and performance pass, cookie-free analytics, the site's own colophon case study.

Design references and the reasoning behind them are documented separately.
