import { SMA, EMA } from 'technicalindicators';
import { Candle, MAData } from '@/core/types';

export class MAService {
  private period: number;
  private type: 'SMA' | 'EMA';

  constructor(period: number = 50, type: 'SMA' | 'EMA' = 'EMA') {
    this.period = period;
    this.type = type;
  }

  calculate(candles: Candle[]): MAData[] {
    if (candles.length < this.period) {
      throw new Error(
        `Insufficient data for ${this.type} calculation. Need at least ${this.period} candles, got ${candles.length}`
      );
    }

    const closes = candles.map((c) => c.close);
    let maValues: number[];

    if (this.type === 'SMA') {
      maValues = SMA.calculate({
        values: closes,
        period: this.period,
      });
    } else {
      maValues = EMA.calculate({
        values: closes,
        period: this.period,
      });
    }

    return maValues.map((value, index) => ({
      value,
      timestamp: candles[index + this.period - 1].timestamp,
    }));
  }

  validatePricePosition(
    price: number,
    maValue: number,
    direction: 'long' | 'short'
  ): boolean {
    if (direction === 'long') {
      return price > maValue;
    } else {
      return price < maValue;
    }
  }

  getLatest(data: MAData[]): number | null {
    return data.length > 0 ? data[data.length - 1].value : null;
  }
}
