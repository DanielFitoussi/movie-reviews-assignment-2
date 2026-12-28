import { readFileSync } from 'node:fs';
import path from 'node:path';
import { z } from 'zod';

import { EvalSet } from './args';

const DATA_DIR = path.join(__dirname, '..', '..', 'evals', 'data');

const sentiment = z.enum(['positive', 'negative', 'mixed', 'not_mentioned']);

const reviewSchema = z.object({
  id: z.string().min(1),
  rating: z.number().int().min(1).max(10),
  text: z.string().min(1),
  expected: z.object({
    aspects: z.object({
      acting: sentiment,
      plot: sentiment,
      directing: sentiment,
      cinematography: sentiment,
      music: sentiment,
    }),
    isSpoiler: z.boolean(),
    overallSentiment: z.enum(['positive', 'negative', 'mixed']),
    ratingMismatch: z.boolean(),
  }),
});

const datasetSchema = z.array(reviewSchema).min(1);

export type EvalReview = z.infer<typeof reviewSchema>;

// Error messages never include the file's contents, because the test reviews
// must stay unseen.
export const loadDataset = (set: EvalSet, dir: string = DATA_DIR): EvalReview[] => {
  const file = `${set}.json`;
  const content = readFileSync(path.join(dir, file), 'utf8');

  let json: unknown;
  try {
    json = JSON.parse(content);
  } catch {
    // The original message quotes the text around the mistake.
    throw new Error(`${file} is not valid JSON.`);
  }

  const result = datasetSchema.safeParse(json);
  if (!result.success) {
    const problems = result.error.issues.map((issue) => {
      const [index, ...field] = issue.path;
      return typeof index === 'number'
        ? `review ${index + 1}, field "${field.join('.')}": ${issue.code}`
        : `the file must be a list with at least one review`;
    });
    throw new Error(`${file} is not valid:\n${problems.join('\n')}`);
  }
  return result.data;
};
