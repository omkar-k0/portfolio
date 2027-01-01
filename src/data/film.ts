// The film's words, one entry per project. Name and address come from the Case study list in projects.ts.
import { caseStudies } from './projects';

interface Words {
  slug: string;
  headline: string;
  story: string;
  /** File the story's numbers come from. */
  source: string;
  /** One caption per cut. */
  facts: [string, string, string];
}

const words: Words[] = [
  {
    slug: 'faultline',
    headline: 'I broke this data on purpose.',
    story: 'Then I built faultline to find out what broke. On 48 breakdowns it had never seen, it named the exact cause for 35 and a wrong one for 3.',
    source: 'eval/results/heldout/triage.md',
    facts: ['48 breakdowns.', '35 named.', '3 wrong.'],
  },
];

export const filmScenes = words.map((w) => {
  const study = caseStudies.find((c) => c.href === `/work/${w.slug}/`);
  if (!study) throw new Error(`film: no Case study for ${w.slug}`);
  return { ...w, name: study.name, href: study.href };
});
