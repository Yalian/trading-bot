import { Candle } from '@/core/types';
import { createLogger } from '@/utils/logger';

export class RollingBuffer {
  private logger = createLogger('RollingBuffer');
  private buffer: Candle[] = [];
  private maxSize: number;

  constructor(bufferSizeMinutes: number, timeframeMinutes: number) {
    this.maxSize = Math.ceil(bufferSizeMinutes / timeframeMinutes);
    this.logger.info('RollingBuffer initialized', {
      bufferSizeMinutes,
      timeframeMinutes,
      maxCandles: this.maxSize,
    });
  }

  push(candle: Candle): void {
    this.buffer.push(candle);

    if (this.buffer.length > this.maxSize) {
      const removed = this.buffer.shift();
      this.logger.debug('Candle removed from buffer (overflow)', {
        removedTimestamp: removed?.timestamp,
        bufferSize: this.buffer.length,
      });
    }

    this.logger.debug('Candle added to buffer', {
      timestamp: candle.timestamp,
      close: candle.close.toFixed(2),
      bufferSize: this.buffer.length,
    });
  }

  update(candle: Candle): void {
    if (this.buffer.length === 0) {
      this.push(candle);
      return;
    }

    const lastCandle = this.buffer[this.buffer.length - 1];

    if (candle.timestamp === lastCandle.timestamp) {
      this.buffer[this.buffer.length - 1] = candle;
      this.logger.debug('Updated current candle', {
        timestamp: candle.timestamp,
        close: candle.close.toFixed(2),
      });
    } else if (candle.timestamp > lastCandle.timestamp) {
      this.push(candle);
    } else {
      this.logger.warn('Received out-of-order candle', {
        receivedTimestamp: candle.timestamp,
        lastTimestamp: lastCandle.timestamp,
      });
    }
  }

  getBuffer(): Candle[] {
    return [...this.buffer];
  }

  getLatest(): Candle | null {
    return this.buffer.length > 0
      ? this.buffer[this.buffer.length - 1]
      : null;
  }

  getSize(): number {
    return this.buffer.length;
  }

  getMaxSize(): number {
    return this.maxSize;
  }

  isFull(): boolean {
    return this.buffer.length >= this.maxSize;
  }

  hasMinimumData(minCandles: number): boolean {
    return this.buffer.length >= minCandles;
  }

  clear(): void {
    this.buffer = [];
    this.logger.info('Buffer cleared');
  }

  initialize(historicalCandles: Candle[]): void {
    const candlesToKeep = historicalCandles.slice(-this.maxSize);
    this.buffer = [...candlesToKeep];

    this.logger.info('Buffer initialized with historical data', {
      totalHistoricalCandles: historicalCandles.length,
      bufferedCandles: this.buffer.length,
      oldestTimestamp: this.buffer[0]?.timestamp,
      latestTimestamp: this.buffer[this.buffer.length - 1]?.timestamp,
    });
  }

  getTimeRange(): { start: number; end: number } | null {
    if (this.buffer.length === 0) {
      return null;
    }

    return {
      start: this.buffer[0].timestamp,
      end: this.buffer[this.buffer.length - 1].timestamp,
    };
  }

  validate(): boolean {
    if (this.buffer.length === 0) {
      return true;
    }

    for (let i = 1; i < this.buffer.length; i++) {
      if (this.buffer[i].timestamp <= this.buffer[i - 1].timestamp) {
        this.logger.error('Buffer validation failed: timestamps not in order', {
          index: i,
          currentTimestamp: this.buffer[i].timestamp,
          previousTimestamp: this.buffer[i - 1].timestamp,
        });
        return false;
      }
    }

    return true;
  }
}
