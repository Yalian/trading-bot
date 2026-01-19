export class ProgressBar {
  private lastUpdate = 0;
  private startTime = Date.now();

  constructor(
    private total: number,
    private width: number = 40
  ) {}

  update(current: number, extraInfo?: string): void {
    const now = Date.now();
    if (now - this.lastUpdate < 100 && current < this.total) {
      return;
    }
    this.lastUpdate = now;

    const percentage = (current / this.total) * 100;
    const filledWidth = Math.floor((this.width * current) / this.total);
    const emptyWidth = this.width - filledWidth;

    const filled = '█'.repeat(filledWidth);
    const empty = '░'.repeat(emptyWidth);

    const elapsed = (now - this.startTime) / 1000;
    const rate = current / elapsed;
    const remaining = this.total - current;
    const eta = rate > 0 ? remaining / rate : 0;

    const progressText = `\r[${filled}${empty}] ${percentage.toFixed(1)}% | ${current}/${this.total} | ETA: ${eta.toFixed(0)}s`;

    const infoText = extraInfo ? ` | ${extraInfo}` : '';

    process.stdout.write(progressText + infoText);

    if (current >= this.total) {
      process.stdout.write('\n');
    }
  }

  complete(): void {
    this.update(this.total);
  }
}
