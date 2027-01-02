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
  /** Where the numbers come from. One a visitor cannot open says "not public". */
  source?: string;
  headline: string;
  story: string;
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
    headline: 'Every order to the right workshop.',
    story: 'A furniture shop gets its orders as messages. Of 60 test orders, Werkbank decided 24 alone and got 23 right. When it is unsure, it asks a person.',
  },
  {
    slug: 'guidance-reconciliation-engine', object: 'lie-detector', tone: 'cream',
    facts: ['188 promises.', 'Official filings.', '184 right.'],
    source: 'data/processed/eval.json, 188 labels by hand',
    headline: 'Did the company keep its promise?',
    story: 'Companies tell investors what they expect to earn. My engine reads the official filings and checks. It got 184 of 188 promises right.',
  },
  {
    slug: 'fuelcycle', object: 'fuel-can', tone: 'green',
    facts: ['586 errors, hidden.', '584 caught.', '2 got away.'],
    source: 'results/dq_eval.json',
    headline: 'I hid 586 errors in fuel prices.',
    story: 'Fuel prices in France change thousands of times a day. fuelcycle checks every change, and it caught 584 of my 586.',
  },
  {
    slug: 'wireless-trackpad', object: 'phone', tone: 'mustard',
    facts: ['One iPhone.', 'One Mac.', '24 milliseconds.'],
    source: 'repository README, measured so far',
    headline: 'Your phone is now a trackpad.',
    story: 'Two apps let an iPhone move a Mac\u2019s pointer over home Wi-\u2060Fi. Touch to pointer takes 24 milliseconds, the median on my home network.',
  },
  {
    slug: 'covexa', object: 'metal-hall', tone: 'red',
    facts: ['Sizes in.', 'Sheets out.', 'Delivered.'],
    source: 'CovexA 1.0.0 installer (not public)',
    headline: 'Building sizes in, a metal order out.',
    story: 'Type in a building\u2019s dimensions and CovexA lists the metal sheets to ship. I managed the project, and a client got it in June 2025.',
  },
  {
    slug: 'finbert-fusion', object: 'dominoes', tone: 'cream',
    facts: ['6,791 sentences.', '790 doubts.', '11.6 percent.'],
    source: 'term paper, 790 of 6,791 sentences (not public)',
    headline: 'Ask the big model only when it matters.',
    story: 'A small model reads company reports. Only the sentences it is unsure about, 11.6 percent, go to the expensive model.',
  },
  {
    slug: 'sustainability', title: 'sustainability', object: 'plant', tone: 'green',
    facts: ['1,562 promises.', '120 with a figure and a year.', '1,442 without.'],
    source: 'repository README, corrected 21 Nov 2026',
    headline: '1,562 climate promises. Who means it?',
    story: 'Five German companies made them. Only 120 name both a figure and a year. Nobody can check the other 1,442 later.',
  },
  {
    slug: 'dax', title: 'DAX\u00a040', object: 'coins', tone: 'mustard',
    facts: ['32 firms.', 'Four of us.', 'Graded 1.3.'],
    source: 'FOM paper and transcript (not public)',
    headline: 'Do richer companies borrow more?',
    story: 'No. Among 32 large German firms, the more profitable ones tend to borrow less. A study in a team of four, graded 1.3.',
  },
  {
    slug: 'esg', object: 'scale', tone: 'red',
    facts: ['10 companies.', '3 models.', 'Nothing moved.'],
    source: 'sources/esg-regression.json',
    headline: 'Does a greener rating cut borrowing costs?',
    story: 'We tested the bonds of ten large German companies. In none of our three models did a change in rating move the cost.',
  },
  {
    slug: 'demfragen', object: 'hammer', tone: 'cream',
    facts: ['You ask.', 'It looks it up.', 'It names its sources.'],
    headline: 'What does Indian law say about that?',
    story: 'Ask in plain words, and Dem Fragen answers in plain words with its legal sources. It has not been tested on real cases yet.',
  },
  {
    slug: 'gradelens', object: 'magnifier', tone: 'green',
    facts: ['Your grades.', 'Your target.', 'What is missing.'],
    headline: 'What do I still need in that exam?',
    story: 'FOM students see their grades, but not what is still missing. GradeLens adds the answer to their portal, right in the browser.',
  },
  {
    slug: 'profile-hud', title: 'profile-\u2060hud', object: 'trophy', tone: 'mustard',
    facts: ['Real data.', '168 tests.', 'No bragging.'],
    source: 'python -m pytest, 26 Nov 2026',
    headline: 'A GitHub profile that cannot brag.',
    story: 'Its cards are drawn from real project data. 168 automated tests check them.',
  },
  {
    slug: 'portfolio', title: 'website', object: 'clapperboard', tone: 'red',
    facts: [`${caseStudies.length} jobs.`, 'One person.', 'You are here.'],
    source: 'the list of Case studies on this site',
    headline: 'You are looking at this one.',
    story: `One lamp, one table, ${caseStudies.length} jobs and one person. Every number here names the place it was measured.`,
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
