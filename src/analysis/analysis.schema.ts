import { z } from 'zod';

const aspectSchema = z
  .object({
    sentiment: z.enum(['positive', 'negative', 'mixed', 'not_mentioned']),
    quote: z.string().min(1).nullable(), // copied from the review
  })
  .refine((aspect) => (aspect.sentiment === 'not_mentioned') === (aspect.quote === null), {
    message: 'quote must be null exactly when the aspect is not_mentioned',
  });

export const textAnalysisSchema = z.object({
  aspects: z.object({
    acting: aspectSchema,
    plot: aspectSchema,
    directing: aspectSchema,
    cinematography: aspectSchema,
    music: aspectSchema,
  }),
  spoiler: z.object({
    isSpoiler: z.boolean(),
    reason: z.string().min(1), // one sentence
  }),
  overallSentiment: z.enum(['positive', 'negative', 'mixed']),
});

// The type comes from the schema, so the two can't get out of sync.
export type TextAnalysis = z.infer<typeof textAnalysisSchema>;
export type Aspect = keyof TextAnalysis['aspects'];
export type AspectAnalysis = TextAnalysis['aspects'][Aspect];
export type OverallSentiment = TextAnalysis['overallSentiment'];
