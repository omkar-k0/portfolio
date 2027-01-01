// The film's words, one entry per project. Which projects there are, and their addresses, come from the
// Case study list in projects.ts; the order here is the order of the line-up.
import { caseStudies } from './projects';

export type Tone = 'mustard' | 'red' | 'cream' | 'green';

interface Words {
  slug: string;
  /** Poster name, where the Case study's name is too long for one. */
  title?: string;
  /** Id of the drawn object (src/film/objects). */
  object: string;
  /** Colour of the poster and of its opened panel. The stills are printed in it (scripts/film-stills.mjs). */
  tone: Tone;
  /** One caption per cut. */
  facts: [string, string, string];
  /** File the numbers come from. */
  source?: string;
  headline?: string;
  story?: string;
}

const words: Words[] = [
  {
    slug: 'faultline', object: 'plate', tone: 'mustard',
    facts: ['48 breakdowns.', '35 named.', '3 wrong.'],
    source: 'eval/results/heldout/triage.md',
    headline: 'I broke this data on purpose.',
    story: 'Then I built faultline to find out what broke. On 48 breakdowns it had never seen, it named the exact cause for 35 and a wrong one for 3.',
  },
  {
    slug: 'werkbank', object: 'gears', tone: 'red',
    facts: ['60 orders.', '24 decided alone.', '23 right.'],
    source: 'reports/eval.md, 60 orders written by hand',
  },
  {
    slug: 'guidance-reconciliation-engine', object: 'lie-detector', tone: 'cream',
    facts: ['188 promises.', 'Official filings.', '184 right.'],
    source: 'data/processed/eval.json, 188 labels by hand',
  },
  {
    slug: 'fuelcycle', object: 'fuel-can', tone: 'green',
    facts: ['586 errors, hidden.', '584 caught.', '2 got away.'],
    source: 'results/dq_eval.json',
  },
  {
    slug: 'wireless-trackpad', object: 'phone', tone: 'mustard',
    facts: ['One iPhone.', 'One Mac.', '24 milliseconds.'],
    source: 'repository README, measured so far',
  },
  {
    slug: 'covexa', object: 'metal-hall', tone: 'red',
    facts: ['Sizes in.', 'Sheets out.', 'Delivered.'],
  },
  {
    slug: 'finbert-fusion', object: 'dominoes', tone: 'cream',
    facts: ['6,791 sentences.', '790 doubts.', '11.6 percent.'],
    source: 'term paper, 790 of 6,791 sentences (not public)',
  },
  {
    slug: 'sustainability', title: 'sustainability', object: 'plant', tone: 'green',
    facts: ['1,562 promises.', '120 with a figure and a year.', '1,442 without.'],
    source: 'repository README, corrected 21 Nov 2026',
  },
  {
    slug: 'dax', title: 'DAX\u00a040', object: 'coins', tone: 'mustard',
    facts: ['32 firms.', 'Four of us.', 'Graded 1.3.'],
    source: 'FOM paper and transcript (not public)',
  },
  {
    slug: 'esg', object: 'scale', tone: 'red',
    facts: ['10 companies.', '3 models.', 'Nothing moved.'],
    source: 'sources/esg-regression.json',
  },
  {
    slug: 'demfragen', object: 'hammer', tone: 'cream',
    facts: ['You ask.', 'It looks it up.', 'It names its sources.'],
  },
  {
    slug: 'gradelens', object: 'magnifier', tone: 'green',
    facts: ['Your grades.', 'Your target.', 'What is missing.'],
  },
  {
    slug: 'profile-hud', title: 'profile-\u2060hud', object: 'trophy', tone: 'mustard',
    facts: ['Real data.', '168 tests.', 'No bragging.'],
    source: 'python -m pytest, 26 Nov 2026',
  },
  {
    slug: 'portfolio', title: 'website', object: 'clapperboard', tone: 'red',
    facts: [`${caseStudies.length} jobs.`, 'One person.', 'You are here.'],
  },
];

export interface FilmScene extends Partial<Omit<Words, 'slug' | 'title' | 'facts' | 'tone'>> {
  slug: string;
  name: string;
  href: string;
  tone: Tone;
  facts: string[];
}

const slugOf = (href: string) => href.split('/')[2];
const TONES: Tone[] = ['mustard', 'red', 'cream', 'green'];

const written = words.map(({ title, ...w }) => {
  const study = caseStudies.find((c) => slugOf(c.href) === w.slug);
  if (!study) throw new Error(`film: no Case study for ${w.slug}`);
  return { ...w, name: title ?? study.name, href: study.href };
});

// A Case study nobody has written film words for still gets its panel; the film test fails and names it.
const unwritten = caseStudies
  .filter((c) => !words.some((w) => w.slug === slugOf(c.href)))
  .map((c, i) => ({ slug: slugOf(c.href), name: c.name, href: c.href, tone: TONES[(words.length + i) % TONES.length], facts: [] }));

export const filmScenes: FilmScene[] = [...written, ...unwritten];
