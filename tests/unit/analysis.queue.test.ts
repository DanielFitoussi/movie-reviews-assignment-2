import { AnalysisQueue } from '../../src/analysis/analysis.queue';

// Lets every promise callback that is already due run.
const flush = () => new Promise((resolve) => setImmediate(resolve));

// A job that only ends when the test says so.
const manualJobs = () => {
  const started: string[] = [];
  const finish = new Map<string, () => void>();
  const run = (id: string) => {
    started.push(id);
    return new Promise<void>((resolve) => finish.set(id, resolve));
  };
  return { started, finish, run };
};

describe('AnalysisQueue', () => {
  it('processes jobs in the order they were added', async () => {
    const done: string[] = [];
    const queue = new AnalysisQueue(async (id) => {
      done.push(id);
    });

    ['a', 'b', 'c'].forEach((id) => queue.add(id));
    await queue.whenIdle();

    expect(done).toEqual(['a', 'b', 'c']);
  });

  it('runs only one job at a time', async () => {
    const { started, finish, run } = manualJobs();
    const queue = new AnalysisQueue(run);

    queue.add('a');
    queue.add('b');
    await flush();
    expect(started).toEqual(['a']);

    finish.get('a')!();
    await flush();
    expect(started).toEqual(['a', 'b']);

    finish.get('b')!();
    await queue.whenIdle();
  });

  it('keeps going after a job fails', async () => {
    const log = jest.spyOn(console, 'error').mockImplementation(() => {});
    const done: string[] = [];
    const queue = new AnalysisQueue(async (id) => {
      if (id === 'bad') throw new Error('boom');
      done.push(id);
    });

    queue.add('bad');
    queue.add('good');
    await queue.whenIdle();

    expect(done).toEqual(['good']);
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });

  it('is idle at once when nothing was added', async () => {
    const queue = new AnalysisQueue(async () => {});

    await expect(queue.whenIdle()).resolves.toBeUndefined();
  });

  it('also waits for jobs added while it is running', async () => {
    const done: string[] = [];
    const queue: AnalysisQueue = new AnalysisQueue(async (id) => {
      if (id === 'first') queue.add('second');
      done.push(id);
    });

    queue.add('first');
    await queue.whenIdle();

    expect(done).toEqual(['first', 'second']);
  });
});
