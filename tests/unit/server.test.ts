// server.ts starts the server as soon as it is imported, so everything it
// touches is replaced: no port is opened and there is no database.
const listen = jest.fn();
const queueUnfinished = jest.fn();
const resetOutdated = jest.fn(async () => {});

jest.mock('../../src/app', () => ({ __esModule: true, default: { listen } }));
jest.mock('../../src/config/db', () => ({ connectDB: jest.fn(async () => {}) }));
jest.mock('../../src/services/analysis.service', () => ({
  queueUnfinishedAnalyses: queueUnfinished,
  resetOutdatedAnalyses: resetOutdated,
}));

const startServer = async () => {
  jest.isolateModules(() => {
    require('../../src/server');
  });
  await new Promise((resolve) => setImmediate(resolve));
};

describe('server start', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('listens even if queueing the unfinished reviews never ends', async () => {
    queueUnfinished.mockReturnValue(new Promise(() => {}));

    await startServer();

    expect(listen).toHaveBeenCalled();
    expect(queueUnfinished).toHaveBeenCalled();
  });

  it('resets the outdated analyses before it listens', async () => {
    queueUnfinished.mockResolvedValue(undefined);

    await startServer();

    expect(resetOutdated.mock.invocationCallOrder[0]).toBeLessThan(
      listen.mock.invocationCallOrder[0],
    );
  });

  it('logs an error from the queueing and keeps running', async () => {
    const log = jest.spyOn(console, 'error').mockImplementation(() => {});
    const exit = jest.spyOn(process, 'exit').mockImplementation(() => undefined as never);
    queueUnfinished.mockRejectedValue(new Error('database gone'));

    await startServer();

    expect(log).toHaveBeenCalled();
    expect(exit).not.toHaveBeenCalled();
    log.mockRestore();
    exit.mockRestore();
  });
});
