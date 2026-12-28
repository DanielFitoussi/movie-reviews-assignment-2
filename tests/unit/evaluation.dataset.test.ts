import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { loadDataset } from '../../src/evaluation/dataset';
import { makeReview } from '../setup/evaluation';

// A temporary folder with made-up files, so the real data is never read.
let dir: string;

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'eval-data-'));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

const writeSet = (content: unknown): void => {
  const json = typeof content === 'string' ? content : JSON.stringify(content);
  writeFileSync(path.join(dir, 'dev.json'), json);
};

describe('loadDataset', () => {
  it('loads a valid file', () => {
    writeSet([makeReview()]);

    expect(loadDataset('dev', dir)).toEqual([makeReview()]);
  });

  it.each([
    ['a missing field', { ...makeReview(), text: undefined }, 'text'],
    ['a rating outside 1-10', makeReview({}, { rating: 11 }), 'rating'],
    [
      'a wrong sentiment value',
      makeReview({ aspects: { acting: 'great' as never } }),
      'expected.aspects.acting',
    ],
  ])('names the review and field for %s', (_name, broken, field) => {
    writeSet([makeReview(), broken]);

    expect(() => loadDataset('dev', dir)).toThrow(`review 2, field "${field}"`);
  });

  it("doesn't quote the file when the JSON is broken", () => {
    writeSet('[{"text": "SECRET" oops');

    expect(() => loadDataset('dev', dir)).toThrow('dev.json is not valid JSON.');
    expect(() => loadDataset('dev', dir)).not.toThrow(/SECRET/);
  });

  it('rejects an empty list', () => {
    writeSet([]);

    expect(() => loadDataset('dev', dir)).toThrow('dev.json');
  });
});
