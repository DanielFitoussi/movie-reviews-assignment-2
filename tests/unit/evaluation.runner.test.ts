import { TextAnalysis } from '../../src/analysis/analysis.schema';
import { runEvaluation } from '../../src/evaluation/runner';
import { makeAnalysis, makeReview } from '../setup/evaluation';

const reviews = [
  makeReview({}, { id: 'a', text: 'First text.' }),
  makeReview({}, { id: 'b', text: 'Second text.' }),
];

describe('runEvaluation', () => {
  it('gives the analyzer only the review text', async () => {
    const analyze = jest.fn().mockResolvedValue(makeAnalysis());

    await runEvaluation(reviews, { analyze }, 1);

    expect(analyze.mock.calls).toEqual([['First text.'], ['Second text.']]);
  });

  it('records a thrown error as a failure and goes on', async () => {
    const analyze = jest
      .fn()
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValue(makeAnalysis());

    const [run] = await runEvaluation(reviews, { analyze }, 1);

    expect(run[0]).toMatchObject({ analysis: null, error: 'boom' });
    expect(run[1].analysis).toEqual(makeAnalysis());
  });

  it("records a result that doesn't pass the schema as a failure", async () => {
    const analyze = jest.fn().mockResolvedValue({ aspects: {} } as unknown as TextAnalysis);

    const [run] = await runEvaluation(reviews, { analyze }, 1);

    expect(run[0]).toMatchObject({
      analysis: null,
      error: "The result didn't pass the schema.",
    });
  });

  it('measures the seconds of each review', async () => {
    const analyze = jest.fn().mockResolvedValue(makeAnalysis());
    const times = [1000, 1500, 2000, 4000]; // milliseconds: start and end of each review

    const [run] = await runEvaluation(reviews, { analyze }, 1, () => times.shift()!);

    expect(run.map((result) => result.seconds)).toEqual([0.5, 2]);
  });

  it('analyzes every review once per run', async () => {
    const analyze = jest.fn().mockResolvedValue(makeAnalysis());

    const runs = await runEvaluation(reviews, { analyze }, 3);

    expect(runs).toHaveLength(3);
    expect(analyze).toHaveBeenCalledTimes(6);
  });
});
