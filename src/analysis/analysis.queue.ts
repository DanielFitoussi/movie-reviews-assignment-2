// An in-memory queue of review ids, processed one at a time in the order they arrived.
// It lives only in this process: after a restart, the server start rule
// (queueUnfinishedAnalyses) queues the unfinished reviews again.
export class AnalysisQueue {
  private ids: string[] = [];
  private running = false;
  private idleWaiters: (() => void)[] = [];

  constructor(private readonly processJob: (id: string) => Promise<void>) {}

  add(id: string): void {
    this.ids.push(id);
    if (!this.running) void this.run();
  }

  // Resolves when nothing is waiting and nothing is running.
  whenIdle(): Promise<void> {
    if (!this.running) return Promise.resolve();
    return new Promise((resolve) => this.idleWaiters.push(resolve));
  }

  private async run(): Promise<void> {
    this.running = true;
    let id: string | undefined;

    while ((id = this.ids.shift()) !== undefined) {
      try {
        await this.processJob(id);
      } catch (error) {
        // One failed job must never stop the queue or crash the server.
        console.error(`Analysis job for review ${id} failed:`, error);
      }
    }

    this.running = false;
    this.idleWaiters.splice(0).forEach((resolve) => resolve());
  }
}
