export class OcrQueueService {
  private active = 0;
  private queue: Array<() => Promise<void>> = [];

  constructor(private concurrency = 1) {}

  enqueue(task: () => Promise<void>): Promise<void> {
    return new Promise((resolve, reject) => {
      const run = async () => {
        this.active++;
        try {
          await task();
          resolve();
        } catch (error) {
          reject(error);
        } finally {
          this.active--;
          this.runNext();
        }
      };
      this.queue.push(run);
      this.runNext();
    });
  }

  private runNext(): void {
    if (this.active >= this.concurrency || !this.queue.length) return;
    const next = this.queue.shift();
    void next?.();
  }

  clear(): void {
    this.queue.length = 0;
  }
}
