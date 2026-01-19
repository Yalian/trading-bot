import { RSI, SMA } from 'technicalindicators';
import { Candle, RSIData, MAData } from '@/core/types';

export class RSIService {
  private period: number;
  private maPeriod: number;

  constructor(period: number = 14, maPeriod: number = 9) {
    this.period = period;
    this.maPeriod = maPeriod;
  }

  calculate(candles: Candle[]): RSIData[] {
    if (candles.length < this.period) {
      throw new Error(
        `Insufficient data for RSI calculation. Need at least ${this.period} candles, got ${candles.length}`
      );
    }

    const closes = candles.map((c) => c.close);
    const rsiValues = RSI.calculate({
      values: closes,
      period: this.period,
    });

    return rsiValues.map((value, index) => ({
      value,
      timestamp: candles[index + this.period - 1].timestamp,
    }));
  }

  calculateRSIMA(rsiData: RSIData[]): MAData[] {
    if (rsiData.length < this.maPeriod) {
      throw new Error(
        `Insufficient data for RSI MA calculation. Need at least ${this.maPeriod} values, got ${rsiData.length}`
      );
    }

    const rsiValues = rsiData.map((d) => d.value);
    const maValues = SMA.calculate({
      values: rsiValues,
      period: this.maPeriod,
    });

    return maValues.map((value, index) => ({
      value,
      timestamp: rsiData[index + this.maPeriod - 1].timestamp,
    }));
  }

  detectTriangle(
    rsiData: RSIData[],
    rsiMA: MAData[],
    direction: 'long' | 'short'
  ): boolean {
    if (rsiData.length < 2 || rsiMA.length < 2) {
      return false;
    }

    const currentRSI = rsiData[rsiData.length - 1].value;
    const previousRSI = rsiData[rsiData.length - 2].value;
    const currentMA = rsiMA[rsiMA.length - 1].value;
    const previousMA = rsiMA[rsiMA.length - 2].value;

    if (direction === 'long') {
      return previousRSI <= previousMA && currentRSI > currentMA;
    } else {
      return previousRSI >= previousMA && currentRSI < currentMA;
    }
  }

  validateSlope(rsiData: RSIData[], direction: 'long' | 'short'): boolean {
    if (rsiData.length < 2) {
      return false;
    }

    const current = rsiData[rsiData.length - 1].value;
    const previous = rsiData[rsiData.length - 2].value;

    if (direction === 'long') {
      return current > previous;
    } else {
      return current < previous;
    }
  }

  getLatest(data: RSIData[]): number | null {
    return data.length > 0 ? data[data.length - 1].value : null;
  }
}
