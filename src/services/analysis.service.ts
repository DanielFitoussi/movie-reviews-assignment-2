import { AnalysisQueue } from '../analysis/analysis.queue';
import { Aspect, textAnalysisSchema } from '../analysis/analysis.schema';
import { TextAnalyzer } from '../analysis/analyzer';
import { createAnalyzer } from '../analysis/analyzer.factory';
import { computeRatingMismatch } from '../analysis/ratingMismatch';
import { env } from '../config/env';
import { IReviewAnalysis, Review } from '../models/review.model';

let analyzer: TextAnalyzer | undefined;

// Tests pass a fake analyzer. Calling it with nothing goes back to the configured one.
export const setAnalyzer = (replacement?: TextAnalyzer): void => {
  analyzer = replacement;
};

const getAnalyzer = (): TextAnalyzer => (analyzer ??= createAnalyzer(env.analyzerVersion));

const runAnalysis = async (reviewId: string): Promise<void> => {
  const review = await Review.findById(reviewId);
  // Deleted, or already analysed by an earlier job for the same review.
  if (!review || review.analysis.status === 'completed') return;

  const { text, rating } = review;
  let analysis: IReviewAnalysis;
  try {
    // parse() throws if the result doesn't match the schema.
    const textAnalysis = textAnalysisSchema.parse(await getAnalyzer().analyze(text));
    analysis = {
      status: 'completed',
      textAnalysis,
      ratingMismatch: computeRatingMismatch(rating, textAnalysis.overallSentiment),
      analyzerVersion: env.analyzerVersion,
      analyzedAt: new Date(),
    };
  } catch (error) {
    console.error(
      `Analysis of review ${reviewId} failed:`,
      error instanceof Error ? error.message : error,
    );
    analysis = { status: 'failed' };
  }

  // The filter includes the text and rating that were analysed. If the review was
  // edited or deleted meanwhile, nothing matches and this old result is dropped.
  // timestamps: false, so updatedAt keeps meaning "the user's last edit".
  await Review.updateOne({ _id: reviewId, text, rating }, { analysis }, { timestamps: false });
};

const queue = new AnalysisQueue(runAnalysis);

export const queueAnalysis = (reviewId: string): void => queue.add(reviewId);

export const waitForAnalyses = (): Promise<void> => queue.whenIdle();

// Run at server start. $ne also matches old reviews that have no analysis field.
export const queueUnfinishedAnalyses = async (): Promise<void> => {
  const reviews = await Review.find({ 'analysis.status': { $ne: 'completed' } })
    .sort({ createdAt: 1, _id: 1 })
    .select('_id');
  reviews.forEach((review) => queueAnalysis(review.id));
};

// Counted on every request, so edits and deletes can't leave it wrong.
export const getMovieAnalysisSummary = async (movieId: string) => {
  const [totalReviews, analyzed] = await Promise.all([
    Review.countDocuments({ movieId }),
    Review.find({ movieId, 'analysis.status': 'completed' }).select(
      'analysis.textAnalysis.aspects',
    ),
  ]);

  const noCounts = () => ({ positive: 0, negative: 0, mixed: 0 });
  const aspects: Record<Aspect, ReturnType<typeof noCounts>> = {
    acting: noCounts(),
    plot: noCounts(),
    directing: noCounts(),
    cinematography: noCounts(),
    music: noCounts(),
  };

  for (const review of analyzed) {
    for (const aspect of Object.keys(aspects) as Aspect[]) {
      const sentiment = review.analysis.textAnalysis!.aspects[aspect].sentiment;
      if (sentiment !== 'not_mentioned') aspects[aspect][sentiment]++;
    }
  }

  return { analyzedReviews: analyzed.length, totalReviews, aspects };
};
