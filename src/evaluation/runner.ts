import { TextAnalysis, textAnalysisSchema } from '../analysis/analysis.schema';
import { TextAnalyzer } from '../analysis/analyzer';
import { EvalReview } from './dataset';

export interface ReviewResult {
  review: EvalReview;
  analysis: TextAnalysis | null; // null when the analysis failed
  error?: string;
  seconds: number;
}

const analyzeReview = async (
  review: EvalReview,
  analyzer: TextAnalyzer,
  now: () => number,
): Promise<ReviewResult> => {
  const start = now();
  let analysis: TextAnalysis | null = null;
  let error: string | undefined;

  try {
    // Only the text: the analyzer must not see the rating or the expected answers.
    const parsed = textAnalysisSchema.safeParse(await analyzer.analyze(review.text));
    if (parsed.success) analysis = parsed.data;
    else error = "The result didn't pass the schema.";
  } catch (thrown) {
    error = thrown instanceof Error ? thrown.message : String(thrown);
  }

  return { review, analysis, error, seconds: (now() - start) / 1000 };
};

// Returns one list of results per run. Reviews are analyzed one at a time, so
// the measured times don't affect each other. "now" is in milliseconds.
export const runEvaluation = async (
  reviews: EvalReview[],
  analyzer: TextAnalyzer,
  runs: number,
  now: () => number = () => performance.now(),
): Promise<ReviewResult[][]> => {
  const all: ReviewResult[][] = [];
  for (let run = 0; run < runs; run++) {
    const results: ReviewResult[] = [];
    for (const review of reviews) {
      results.push(await analyzeReview(review, analyzer, now));
    }
    all.push(results);
  }
  return all;
};
