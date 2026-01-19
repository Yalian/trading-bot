import { describe, it, expect } from 'vitest';
import { ATRService } from '../atr.service';
import { Candle } from '@/core/types';

describe('ATRService', () => {
  const createCandles = (ohlc: Array<[number, number, number, number]>): Candle[] => {
    return ohlc.map(([open, high, low, close], index) => ({
      timestamp: Date.now() + index * 60000,
      open,
      high,
      low,
      close,
      volume: 1000,
    }));
  };

  describe('calculate', () => {
    it('should calculate ATR values correctly', () => {
      const atrService = new ATRService(14);

      const ohlc: Array<[number, number, number, number]> = [
        [50, 52, 48, 51],
        [51, 54, 50, 53],
        [53, 55, 51, 52],
        [52, 54, 50, 51],
        [51, 53, 49, 50],
        [50, 52, 48, 51],
        [51, 54, 50, 53],
        [53, 56, 52, 55],
        [55, 57, 54, 56],
        [56, 58, 55, 57],
        [57, 59, 56, 58],
        [58, 60, 57, 59],
        [59, 61, 58, 60],
        [60, 62, 59, 61],
        [61, 63, 60, 62],
      ];

      const candles = createCandles(ohlc);
      const result = atrService.calculate(candles);

      expect(result).toBeDefined();
      expect(result.length).toBeGreaterThan(0);

      result.forEach((data) => {
        expect(data.value).toBeGreaterThan(0);
        expect(data.timestamp).toBeDefined();
      });
    });

    it('should calculate ATR reflecting market volatility', () => {
      const atrService = new ATRService(5);

      // Low volatility data
      const lowVolOHLC: Array<[number, number, number, number]> = Array.from(
        { length: 10 },
        (_, i) => [50 + i, 51 + i, 49 + i, 50 + i] as [number, number, number, number]
      );

      // High volatility data
      const highVolOHLC: Array<[number, number, number, number]> = Array.from(
        { length: 10 },
        (_, i) => [50 + i, 60 + i, 40 + i, 55 + i] as [number, number, number, number]
      );

      const lowVolCandles = createCandles(lowVolOHLC);
      const highVolCandles = createCandles(highVolOHLC);

      const lowVolResult = atrService.calculate(lowVolCandles);
      const highVolResult = atrService.calculate(highVolCandles);

      const avgLowVol = lowVolResult.reduce((sum, d) => sum + d.value, 0) / lowVolResult.length;
      const avgHighVol = highVolResult.reduce((sum, d) => sum + d.value, 0) / highVolResult.length;

      // High volatility should have higher ATR
      expect(avgHighVol).toBeGreaterThan(avgLowVol);
    });

    it('should throw error for insufficient data', () => {
      const atrService = new ATRService(14);

      const ohlc: Array<[number, number, number, number]> = [
        [50, 52, 48, 51],
        [51, 54, 50, 53],
      ];

      const candles = createCandles(ohlc);

      expect(() => atrService.calculate(candles)).toThrow();
    });

    it('should handle different periods', () => {
      const atr7 = new ATRService(7);
      const atr21 = new ATRService(21);

      const ohlc: Array<[number, number, number, number]> = Array.from(
        { length: 30 },
        (_, i) => [50 + i, 53 + i, 48 + i, 51 + i] as [number, number, number, number]
      );

      const candles = createCandles(ohlc);

      const result7 = atr7.calculate(candles);
      const result21 = atr21.calculate(candles);

      expect(result7.length).toBeGreaterThan(result21.length);
      expect(result21.length).toBeGreaterThan(0);
    });
  });

  describe('calculatePercentile', () => {
    it('should calculate correct percentile value', () => {
      const atrService = new ATRService(14);

      const atrData = [
        { value: 1.0, timestamp: 1000 },
        { value: 2.0, timestamp: 2000 },
        { value: 3.0, timestamp: 3000 },
        { value: 4.0, timestamp: 4000 },
        { value: 5.0, timestamp: 5000 },
      ];

      // 50th percentile should be ~3.0 (median)
      const p50 = atrService.calculatePercentile(atrData, 50);
      expect(p50).toBeCloseTo(3.0, 1);

      // 0th percentile should be ~1.0 (minimum)
      const p0 = atrService.calculatePercentile(atrData, 0);
      expect(p0).toBeCloseTo(1.0, 1);

      // 100th percentile should be ~5.0 (maximum)
      const p100 = atrService.calculatePercentile(atrData, 100);
      expect(p100).toBeCloseTo(5.0, 1);
    });

    it('should handle edge cases', () => {
      const atrService = new ATRService(14);

      const singleValue = [{ value: 2.5, timestamp: 1000 }];
      const result = atrService.calculatePercentile(singleValue, 50);
      expect(result).toBe(2.5);
    });

    it('should throw error for empty array', () => {
      const atrService = new ATRService(14);
      expect(() => atrService.calculatePercentile([], 50)).toThrow();
    });
  });

  describe('isAbovePercentile', () => {
    it('should correctly identify values above percentile', () => {
      const atrService = new ATRService(14);

      const atrData = Array.from({ length: 20 }, (_, i) => ({
        value: i + 1,
        timestamp: 1000 + i * 1000,
      }));

      const currentValue = 15;

      // 15 is above the 50th percentile (which is ~10.5)
      const result = atrService.isAbovePercentile(currentValue, atrData, 50);
      expect(result).toBe(true);

      // 15 is not above the 90th percentile (which is ~19)
      const result2 = atrService.isAbovePercentile(currentValue, atrData, 90);
      expect(result2).toBe(false);
    });

    it('should handle equal values', () => {
      const atrService = new ATRService(14);

      const atrData = Array.from({ length: 10 }, (_, i) => ({
        value: i * 2,
        timestamp: 1000 + i * 1000,
      }));

      const percentileValue = atrService.calculatePercentile(atrData, 50);
      const result = atrService.isAbovePercentile(percentileValue, atrData, 50);

      // The implementation uses >= so equal values return true
      expect(result).toBe(true);
    });
  });
});
