import { readFileSync } from 'node:fs';
import path from 'node:path';

import { textAnalysisSchema } from '../../src/analysis/analysis.schema';
import { basicPrompt } from '../../src/analysis/llm/prompts/basic.prompt';
import { examples } from '../../src/analysis/llm/prompts/fewShot.examples';
import { fewShotPrompt } from '../../src/analysis/llm/prompts/fewShot.prompt';

// Only dev.json: the test reviews are never read.
const devReviews: { text: string }[] = JSON.parse(
  readFileSync(path.join(__dirname, '../../evals/data/dev.json'), 'utf8'),
);

// So that a change of case or spacing doesn't hide a copied review.
const normalize = (text: string) => text.toLowerCase().replace(/\s+/g, ' ').trim();

describe('few-shot examples', () => {
  it('has 3 to 5 examples', () => {
    expect(examples.length).toBeGreaterThanOrEqual(3);
    expect(examples.length).toBeLessThanOrEqual(5);
  });

  it.each(examples)('has a valid answer: $review', ({ answer }) => {
    expect(textAnalysisSchema.parse(answer)).toEqual(answer);
  });

  it.each(examples)('copies every quote exactly: $review', ({ review, answer }) => {
    for (const { quote } of Object.values(answer.aspects)) {
      if (quote !== null) {
        expect(review).toContain(quote);
      }
    }
  });

  it('uses no review from dev.json', () => {
    const used = new Set(devReviews.map(({ text }) => normalize(text)));

    for (const { review } of examples) {
      expect(used.has(normalize(review))).toBe(false);
    }
  });
});

describe('fewShotPrompt', () => {
  it('is version 2', () => {
    expect(fewShotPrompt.version).toBe(2);
  });

  it('starts with the basic prompt, followed by the examples', () => {
    expect(fewShotPrompt.system.startsWith(`${basicPrompt.system}\n\n# Examples\n`)).toBe(true);
  });

  it.each(examples)('contains the example and its answer: $review', ({ review, answer }) => {
    expect(fewShotPrompt.system).toContain(`<review>\n${review}\n</review>`);
    expect(fewShotPrompt.system).toContain(JSON.stringify(answer, null, 2));
  });
});
