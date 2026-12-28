import { TextAnalysis } from '../../src/analysis/analysis.schema';
import { TextAnalyzer } from '../../src/analysis/analyzer';
import { setAnalyzer } from '../../src/services/analysis.service';

const notMentioned = { sentiment: 'not_mentioned' as const, quote: null };

// A valid analyzer result. Pass only the parts a test cares about.
export const analysisResult = (
  overallSentiment: TextAnalysis['overallSentiment'] = 'positive',
  aspects: Partial<TextAnalysis['aspects']> = {},
): TextAnalysis => ({
  aspects: {
    acting: notMentioned,
    plot: notMentioned,
    directing: notMentioned,
    cinematography: notMentioned,
    music: notMentioned,
    ...aspects,
  },
  spoiler: { isSpoiler: false, reason: 'No spoiler.' },
  overallSentiment,
});

// One call to analyze() that is waiting for the test to finish it.
export interface PendingCall {
  text: string;
  succeed(result?: unknown): void; // unknown, so a test can return an invalid result
  fail(error: Error): void;
}

// An analyzer the test controls, so nothing depends on how long anything takes.
export class FakeAnalyzer implements TextAnalyzer {
  // A test sets these to act like a version that uses a model.
  llmModel?: string;
  promptVersion?: number;
  readonly texts: string[] = []; // every text it was asked to analyse
  private calls: PendingCall[] = [];
  private waiting: ((call: PendingCall) => void)[] = [];
  private finished = false;
  private releases: (() => void)[] = []; // one per call that was held

  analyze(text: string): Promise<TextAnalysis> {
    this.texts.push(text);
    if (this.finished) return Promise.resolve(analysisResult());

    return new Promise((resolve, reject) => {
      const call: PendingCall = {
        text,
        succeed: (result = analysisResult()) => resolve(result as TextAnalysis),
        fail: reject,
      };
      // Does nothing if the test already ended this call: a promise settles only once.
      this.releases.push(() => call.succeed());
      const waiter = this.waiting.shift();
      if (waiter) waiter(call);
      else this.calls.push(call);
    });
  }

  // Resolves when the queue calls the analyzer (or at once if it already did).
  nextCall(): Promise<PendingCall> {
    const call = this.calls.shift();
    return call ? Promise.resolve(call) : new Promise((resolve) => this.waiting.push(resolve));
  }

  // Lets every held and future call succeed, so the queue can empty.
  finish(): void {
    this.finished = true;
    this.releases.splice(0).forEach((release) => release());
  }
}

// Installs a new FakeAnalyzer for each test. Call it BEFORE useTestDatabase():
// its afterEach must release the analyzer before the database waits for the queue.
export const useFakeAnalyzer = (): (() => FakeAnalyzer) => {
  let fake: FakeAnalyzer;

  beforeEach(() => {
    fake = new FakeAnalyzer();
    setAnalyzer(fake);
  });

  afterEach(() => {
    fake.finish();
    setAnalyzer(); // back to the configured analyzer
  });

  return () => fake;
};
