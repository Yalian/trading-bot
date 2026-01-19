import { MACD } from 'technicalindicators';
import { Candle, MACDData } from '@/core/types';

export class MACDService {
  private fastLength: number;
  private slowLength: number;
  private signalLength: number;

  constructor(
    fastLength: number = 12,
    slowLength: number = 26,
    signalLength: number = 9
  ) {
    this.fastLength = fastLength;
    this.slowLength = slowLength;
    this.signalLength = signalLength;
  }

  calculate(candles: Candle[]): MACDData[] {
    const minRequired = this.slowLength + this.signalLength - 1;
    if (candles.length < minRequired) {
      throw new Error(
        `Insufficient data for MACD calculation. Need at least ${minRequired} candles, got ${candles.length}`
      );
    }

    const closes = candles.map((c) => c.close);
    const macdValues = MACD.calculate({
      values: closes,
      fastPeriod: this.fastLength,
      slowPeriod: this.slowLength,
      signalPeriod: this.signalLength,
      SimpleMAOscillator: false,
      SimpleMASignal: false,
    });

    return macdValues.map((value, index) => {
      const candleIndex = index + (candles.length - macdValues.length);
      return {
        macd: value.MACD || 0,
        signal: value.signal || 0,
        histogram: value.histogram || 0,
        timestamp: candles[candleIndex].timestamp,
      };
    });
  }

  validateDirection(
    macdData: MACDData[],
    direction: 'long' | 'short'
  ): boolean {
    if (macdData.length === 0) {
      return false;
    }

    const latest = macdData[macdData.length - 1];

    if (direction === 'long') {
      return latest.macd > latest.signal;
    } else {
      return latest.macd < latest.signal;
    }
  }

  validateHistogramGrowth(
    macdData: MACDData[],
    direction: 'long' | 'short',
    minGrowth: number = 0.1
  ): boolean {
    if (macdData.length < 2) {
      return false;
    }

    const current = macdData[macdData.length - 1].histogram;
    const previous = macdData[macdData.length - 2].histogram;

    if (direction === 'long') {
      return current > previous && current - previous >= minGrowth;
    } else {
      return current < previous && previous - current >= minGrowth;
    }
  }

  detectCrossover(macdData: MACDData[]): 'bullish' | 'bearish' | null {
    if (macdData.length < 2) {
      return null;
    }

    const current = macdData[macdData.length - 1];
    const previous = macdData[macdData.length - 2];

    const currentAbove = current.macd > current.signal;
    const previousAbove = previous.macd > previous.signal;

    if (!previousAbove && currentAbove) {
      return 'bullish';
    } else if (previousAbove && !currentAbove) {
      return 'bearish';
    }

    return null;
  }

  getLatest(data: MACDData[]): MACDData | null {
    return data.length > 0 ? data[data.length - 1] : null;
  }
}
