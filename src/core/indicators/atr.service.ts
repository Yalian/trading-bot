import { ATR } from 'technicalindicators';
import { Candle, ATRData } from '@/core/types';

export class ATRService {
  private period: number;

  constructor(period: number = 14) {
    this.period = period;
  }

  calculate(candles: Candle[]): ATRData[] {
    if (candles.length < this.period) {
      throw new Error(
        `Insufficient data for ATR calculation. Need at least ${this.period} candles, got ${candles.length}`
      );
    }

    const highs = candles.map((c) => c.high);
    const lows = candles.map((c) => c.low);
    const closes = candles.map((c) => c.close);

    const atrValues = ATR.calculate({
      high: highs,
      low: lows,
      close: closes,
      period: this.period,
    });

    return atrValues.map((value, index) => ({
      value,
      timestamp: candles[index + this.period - 1].timestamp,
    }));
  }

  calculatePercentile(atrData: ATRData[], percentile: number): number {
    if (atrData.length === 0) {
      throw new Error('Cannot calculate percentile on empty ATR data');
    }

    const sorted = [...atrData]
      .map((d) => d.value)
      .sort((a, b) => a - b);
    const index = Math.ceil((percentile / 100) * sorted.length) - 1;

    return sorted[Math.max(0, index)];
  }

  isAbovePercentile(
    currentATR: number,
    atrData: ATRData[],
    percentile: number
  ): boolean {
    const threshold = this.calculatePercentile(atrData, percentile);
    return currentATR >= threshold;
  }

  getLatest(data: ATRData[]): number | null {
    return data.length > 0 ? data[data.length - 1].value : null;
  }
}
