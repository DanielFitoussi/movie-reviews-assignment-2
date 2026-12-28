import { TextAnalysis } from '../../src/analysis/analysis.schema';
import { Movie } from '../../src/models/movie.model';
import { IReviewAnalysis, Review } from '../../src/models/review.model';
import {
  getMovieAnalysisSummary,
  queueUnfinishedAnalyses,
  resetOutdatedAnalyses,
  waitForAnalyses,
} from '../../src/services/analysis.service';
import * as reviewService from '../../src/services/review.service';
import { analysisResult, useFakeAnalyzer } from '../setup/analyzer';
import { createUser } from '../setup/auth';
import { useTestDatabase } from '../setup/db';

const analyzer = useFakeAnalyzer(); // must come before useTestDatabase()
useTestDatabase();

const missingId = '64b7f0000000000000000000';

const createMovie = () =>
  Movie.create({
    title: 'Inception',
    releaseYear: 2010,
    genres: ['Sci-Fi'],
    director: 'Christopher Nolan',
    actors: ['Leonardo DiCaprio'],
    description: 'A thief who steals secrets through dreams.',
    createdBy: missingId,
  });

let movieId: string;
beforeEach(async () => {
  movieId = (await createMovie()).id;
});

// Creates a review through the service, so it is queued for analysis.
const addReview = async (text = 'Great', rating = 8) => {
  const user = await createUser();
  const review = await reviewService.createReview(movieId, user.id, { rating, text });
  return { review, author: { id: user.id, role: user.role } };
};

const analysisOf = async (reviewId: string) => (await Review.findById(reviewId))!.analysis;

describe('running an analysis', () => {
  it('saves a successful result as completed', async () => {
    const { review } = await addReview();

    (await analyzer().nextCall()).succeed(analysisResult('positive'));
    await waitForAnalyses();

    const analysis = await analysisOf(review.id);
    expect(analysis.status).toBe('completed');
    expect(analysis.textAnalysis).toEqual(analysisResult('positive'));
    expect(analysis.ratingMismatch).toBe(false);
    expect(analysis.analyzerVersion).toBe('rules');
    expect(analysis.analyzedAt).toBeInstanceOf(Date);
  });

  it('saves the model and prompt version of the analyzer', async () => {
    Object.assign(analyzer(), { llmModel: 'some-model', promptVersion: 3 });
    const { review } = await addReview();

    (await analyzer().nextCall()).succeed();
    await waitForAnalyses();

    expect(await analysisOf(review.id)).toMatchObject({
      llmModel: 'some-model',
      promptVersion: 3,
    });
  });

  it('saves no model or prompt version for an analyzer without a model', async () => {
    const { review } = await addReview();

    (await analyzer().nextCall()).succeed();
    await waitForAnalyses();

    const saved = (await Review.findById(review.id))!.toObject().analysis;
    expect(saved).not.toHaveProperty('llmModel');
    expect(saved).not.toHaveProperty('promptVersion');
  });

  it('drops an aspect whose quote is not in the review', async () => {
    const { review } = await addReview('Superb acting.');
    const aspects = {
      acting: { sentiment: 'positive' as const, quote: 'Superb acting' },
      music: { sentiment: 'positive' as const, quote: 'lovely music' },
    };

    (await analyzer().nextCall()).succeed(analysisResult('positive', aspects));
    await waitForAnalyses();

    const saved = (await analysisOf(review.id)).textAnalysis!;
    expect(saved.aspects.acting).toEqual(aspects.acting);
    expect(saved.aspects.music).toEqual({ sentiment: 'not_mentioned', quote: null });
  });

  it('marks negative text with a high rating as a mismatch', async () => {
    const { review } = await addReview('Awful', 9);

    (await analyzer().nextCall()).succeed(analysisResult('negative'));
    await waitForAnalyses();

    expect((await analysisOf(review.id)).ratingMismatch).toBe(true);
  });

  it("doesn't change updatedAt", async () => {
    const { review } = await addReview();

    (await analyzer().nextCall()).succeed();
    await waitForAnalyses();

    const saved = await Review.findById(review.id);
    expect(saved!.get('updatedAt')).toEqual(review.get('updatedAt'));
  });

  it.each([
    ['the analyzer throws', (call: { fail(e: Error): void }) => call.fail(new Error('no model'))],
    [
      'the result is invalid',
      (call: { succeed(r: unknown): void }) => call.succeed({ overallSentiment: 'great' }),
    ],
  ])('keeps the review and marks it failed when %s', async (_case, end) => {
    const log = jest.spyOn(console, 'error').mockImplementation(() => {});
    const { review } = await addReview();

    end((await analyzer().nextCall()) as never);
    await waitForAnalyses();

    const saved = await Review.findById(review.id);
    expect(saved!.text).toBe('Great');
    expect(saved!.toObject().analysis).toEqual({ status: 'failed' });
    expect(log).toHaveBeenCalledWith(expect.stringContaining(review.id), expect.anything());
    log.mockRestore();
  });

  it('still analyses the next review after a failure', async () => {
    const log = jest.spyOn(console, 'error').mockImplementation(() => {});
    await addReview('First');
    const { review } = await addReview('Second');

    (await analyzer().nextCall()).fail(new Error('no model'));
    (await analyzer().nextCall()).succeed();
    await waitForAnalyses();

    expect((await analysisOf(review.id)).status).toBe('completed');
    log.mockRestore();
  });
});

describe('changes during an analysis', () => {
  it("doesn't save the old result over an edited review", async () => {
    const { review, author } = await addReview('Old text');
    const oldCall = await analyzer().nextCall();

    await reviewService.updateReview(review.id, author, { text: 'New text' });
    oldCall.succeed(analysisResult('negative'));
    const newCall = await analyzer().nextCall();

    expect(newCall.text).toBe('New text');
    expect((await analysisOf(review.id)).status).toBe('pending');

    newCall.succeed(analysisResult('positive'));
    await waitForAnalyses();
    expect((await analysisOf(review.id)).textAnalysis?.overallSentiment).toBe('positive');
  });

  it("doesn't mark an edited review as failed because the old analysis failed", async () => {
    const log = jest.spyOn(console, 'error').mockImplementation(() => {});
    const { review, author } = await addReview('Old text');
    const oldCall = await analyzer().nextCall();

    await reviewService.updateReview(review.id, author, { text: 'New text' });
    oldCall.fail(new Error('no model'));
    await analyzer().nextCall();

    expect((await analysisOf(review.id)).status).toBe('pending');
    log.mockRestore();
  });

  it('saves nothing for a deleted review, and the queue continues', async () => {
    const { review, author } = await addReview('Deleted');
    const call = await analyzer().nextCall();

    await reviewService.deleteReview(review.id, author);
    call.succeed();
    const { review: next } = await addReview('Next');
    (await analyzer().nextCall()).succeed();
    await waitForAnalyses();

    expect(await Review.findById(review.id)).toBeNull();
    expect((await analysisOf(next.id)).status).toBe('completed');
  });

  it('analyses a review only once after two quick edits', async () => {
    await addReview('Another review');
    const blocking = await analyzer().nextCall(); // keeps the queue busy
    const { review, author } = await addReview('First version');

    await reviewService.updateReview(review.id, author, { text: 'Second version' });
    await reviewService.updateReview(review.id, author, { text: 'Third version' });
    blocking.succeed();
    (await analyzer().nextCall()).succeed();
    analyzer().finish(); // an unwanted extra call would now succeed and be recorded
    await waitForAnalyses();

    expect(analyzer().texts).toEqual(['Another review', 'Third version']);
  });
});

describe('queueUnfinishedAnalyses (server start)', () => {
  // Saved directly, so nothing is queued when they are created.
  const save = async (text: string, status: IReviewAnalysis['status']) => {
    const user = await createUser();
    return Review.create({ movieId, userId: user.id, rating: 8, text, analysis: { status } });
  };

  it('queues pending, failed and missing analyses, and skips completed ones', async () => {
    await save('Pending', 'pending');
    await save('Failed', 'failed');
    await save('Completed', 'completed');
    // Data from before this feature: the document has no analysis field at all.
    await Review.collection.insertOne({
      movieId: (await createMovie())._id,
      userId: (await createUser())._id,
      rating: 8,
      text: 'Old',
      createdAt: new Date(),
    });

    analyzer().finish();
    await queueUnfinishedAnalyses();
    await waitForAnalyses();

    expect([...analyzer().texts].sort()).toEqual(['Failed', 'Old', 'Pending']);
    expect(await Review.countDocuments({ 'analysis.status': 'completed' })).toBe(4);
  });
});

describe('a change of version, model or prompt (server start)', () => {
  const current = { llmModel: 'some-model', promptVersion: 2 };
  beforeEach(() => {
    Object.assign(analyzer(), current);
  });

  // What server.ts does at start.
  const restart = async () => {
    await resetOutdatedAnalyses();
    await queueUnfinishedAnalyses();
  };

  const completedReview = async () => {
    const { review } = await addReview();
    (await analyzer().nextCall()).succeed();
    await waitForAnalyses();
    return (await Review.findById(review.id))!;
  };

  it.each([
    ['with a model', current],
    ['without a model', { llmModel: undefined, promptVersion: undefined }],
  ])("doesn't analyse completed reviews again on a normal restart, %s", async (_case, info) => {
    Object.assign(analyzer(), info);
    const review = await completedReview();

    analyzer().finish(); // an unwanted extra call would now succeed and be recorded
    await restart();
    await waitForAnalyses();

    expect(analyzer().texts).toHaveLength(1);
    expect((await analysisOf(review.id)).analyzedAt).toEqual(review.analysis.analyzedAt);
  });

  it.each([
    ['version', { analyzerVersion: 'other' }],
    ['model', { llmModel: 'old-model' }],
    ['prompt version', { promptVersion: 1 }],
  ])('sets a review to pending and analyses it again for another %s', async (_case, old) => {
    const review = await completedReview();
    const changes = Object.fromEntries(
      Object.entries(old).map(([key, value]) => [`analysis.${key}`, value]),
    );
    await Review.updateOne({ _id: review._id }, changes, { timestamps: false });

    await resetOutdatedAnalyses();

    const reset = (await Review.findById(review.id))!;
    expect(reset.toObject().analysis).toEqual({ status: 'pending' });
    expect(reset.get('updatedAt')).toEqual(review.get('updatedAt'));

    await queueUnfinishedAnalyses();
    (await analyzer().nextCall()).succeed();
    await waitForAnalyses();
    expect(await analysisOf(review.id)).toMatchObject({
      status: 'completed',
      analyzerVersion: 'rules',
      ...current,
    });
  });
});

describe('getMovieAnalysisSummary', () => {
  const quoted = (sentiment: 'positive' | 'negative' | 'mixed') => ({ sentiment, quote: 'q' });
  const none = { positive: 0, negative: 0, mixed: 0 };

  const save = async (
    status: IReviewAnalysis['status'],
    textAnalysis?: TextAnalysis,
    movie = movieId,
  ) => {
    const user = await createUser();
    await Review.create({
      movieId: movie,
      userId: user.id,
      rating: 8,
      text: 'Text',
      analysis: { status, textAnalysis },
    });
  };

  it("counts each aspect over the movie's completed analyses", async () => {
    await save('completed', analysisResult('positive', { acting: quoted('positive') }));
    await save(
      'completed',
      analysisResult('mixed', { acting: quoted('negative'), music: quoted('mixed') }),
    );
    await save('completed', analysisResult('positive', { acting: quoted('positive') }));
    await save('pending');
    await save('failed');
    const other = (await createMovie()).id;
    await save('completed', analysisResult('negative', { plot: quoted('negative') }), other);

    expect(await getMovieAnalysisSummary(movieId)).toEqual({
      analyzedReviews: 3,
      totalReviews: 5,
      aspects: {
        acting: { positive: 2, negative: 1, mixed: 0 },
        plot: none,
        directing: none,
        cinematography: none,
        music: { positive: 0, negative: 0, mixed: 1 },
      },
    });
  });

  it('is all zeros for a movie without reviews', async () => {
    expect(await getMovieAnalysisSummary(movieId)).toEqual({
      analyzedReviews: 0,
      totalReviews: 0,
      aspects: { acting: none, plot: none, directing: none, cinematography: none, music: none },
    });
  });
});
