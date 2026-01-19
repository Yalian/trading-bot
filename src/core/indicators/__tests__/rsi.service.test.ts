import { describe, it, expect } from 'vitest';
import { RSIService } from '../rsi.service';
import { Candle } from '@/core/types';

describe('RSIService', () => {
  const createCandles = (closes: number[]): Candle[] => {
    return closes.map((close, index) => ({
      timestamp: Date.now() + index * 60000,
      open: close,
      high: close + 1,
      low: close - 1,
      close,
      volume: 1000,
    }));
  };

  describe('calculate', () => {
    it('should calculate RSI values correctly', () => {
      const rsiService = new RSIService(14, 9);

      // Known test data: trending up prices
      const closes = [
        44, 44.34, 44.09, 43.61, 44.33, 44.83, 45.10, 45.42,
        45.84, 46.08, 45.89, 46.03, 45.61, 46.28, 46.28, 46.00,
        46.03, 46.41, 46.22, 45.64, 46.21, 46.25, 46.08, 46.46,
        46.46, 46.48, 46.18, 46.12
      ];

      const candles = createCandles(closes);
      const result = rsiService.calculate(candles);

      expect(result).toBeDefined();
      expect(result.length).toBeGreaterThan(0);
      // RSI calculation returns fewer values than input due to warmup period
      expect(result.length).toBeLessThan(closes.length);
      expect(result.length).toBeGreaterThanOrEqual(closes.length - 14);

      // RSI values should be between 0 and 100
      result.forEach((data) => {
        expect(data.value).toBeGreaterThanOrEqual(0);
        expect(data.value).toBeLessThanOrEqual(100);
        expect(data.timestamp).toBeDefined();
      });

      // Last RSI should be around 55-70 for uptrending data
      const lastRSI = result[result.length - 1].value;
      expect(lastRSI).toBeGreaterThan(50);
      expect(lastRSI).toBeLessThan(75);
    });

    it('should throw error for insufficient data', () => {
      const rsiService = new RSIService(14, 9);
      const candles = createCandles([44, 45, 46]); // Only 3 candles

      expect(() => rsiService.calculate(candles)).toThrow();
    });

    it('should handle different periods', () => {
      const rsiService7 = new RSIService(7, 5);
      const rsiService21 = new RSIService(21, 9);

      const closes = Array.from({ length: 30 }, (_, i) => 50 + Math.sin(i * 0.5) * 5);
      const candles = createCandles(closes);

      const result7 = rsiService7.calculate(candles);
      const result21 = rsiService21.calculate(candles);

      expect(result7.length).toBeGreaterThan(0);
      expect(result21.length).toBeGreaterThan(0);
      // Shorter period should return more values
      expect(result7.length).toBeGreaterThan(result21.length);
    });
  });

  describe('calculateRSIMA', () => {
    it('should calculate moving average of RSI', () => {
      const rsiService = new RSIService(14, 9);

      const closes = Array.from({ length: 30 }, (_, i) => 50 + i * 0.5);
      const candles = createCandles(closes);
      const rsiData = rsiService.calculate(candles);

      const rsiMA = rsiService.calculateRSIMA(rsiData);

      expect(rsiMA).toBeDefined();
      expect(rsiMA.length).toBeLessThanOrEqual(rsiData.length);
      expect(rsiMA.length).toBeGreaterThan(0);

      // MA values should be between 0 and 100
      rsiMA.forEach((data) => {
        expect(data.value).toBeGreaterThanOrEqual(0);
        expect(data.value).toBeLessThanOrEqual(100);
      });
    });
  });

  describe('detectTriangle', () => {
    it('should detect bullish triangle (RSI crossing above its MA)', () => {
      const rsiService = new RSIService(14, 9);

      const rsiData = [
        { value: 45, timestamp: 1000 },
        { value: 48, timestamp: 2000 },
        { value: 52, timestamp: 3000 },
      ];

      const rsiMA = [
        { value: 50, timestamp: 1000 },
        { value: 50, timestamp: 2000 },
        { value: 50, timestamp: 3000 },
      ];

      const result = rsiService.detectTriangle(rsiData, rsiMA, 'long');
      expect(result).toBe(true);
    });

    it('should detect bearish triangle (RSI crossing below its MA)', () => {
      const rsiService = new RSIService(14, 9);

      const rsiData = [
        { value: 55, timestamp: 1000 },
        { value: 52, timestamp: 2000 },
        { value: 48, timestamp: 3000 },
      ];

      const rsiMA = [
        { value: 50, timestamp: 1000 },
        { value: 50, timestamp: 2000 },
        { value: 50, timestamp: 3000 },
      ];

      const result = rsiService.detectTriangle(rsiData, rsiMA, 'short');
      expect(result).toBe(true);
    });

    it('should return false when no crossover occurs', () => {
      const rsiService = new RSIService(14, 9);

      const rsiData = [
        { value: 55, timestamp: 1000 },
        { value: 56, timestamp: 2000 },
        { value: 57, timestamp: 3000 },
      ];

      const rsiMA = [
        { value: 50, timestamp: 1000 },
        { value: 50, timestamp: 2000 },
        { value: 50, timestamp: 3000 },
      ];

      const resultLong = rsiService.detectTriangle(rsiData, rsiMA, 'long');
      const resultShort = rsiService.detectTriangle(rsiData, rsiMA, 'short');

      expect(resultLong).toBe(false);
      expect(resultShort).toBe(false);
    });
  });

  describe('validateSlope', () => {
    it('should validate positive slope for long direction', () => {
      const rsiService = new RSIService(14, 9);

      const rsiData = [
        { value: 45, timestamp: 1000 },
        { value: 48, timestamp: 2000 },
        { value: 52, timestamp: 3000 },
      ];

      const result = rsiService.validateSlope(rsiData, 'long');
      expect(result).toBe(true);
    });

    it('should validate negative slope for short direction', () => {
      const rsiService = new RSIService(14, 9);

      const rsiData = [
        { value: 55, timestamp: 1000 },
        { value: 52, timestamp: 2000 },
        { value: 48, timestamp: 3000 },
      ];

      const result = rsiService.validateSlope(rsiData, 'short');
      expect(result).toBe(true);
    });

    it('should return false for incorrect slope direction', () => {
      const rsiService = new RSIService(14, 9);

      const rsiData = [
        { value: 55, timestamp: 1000 },
        { value: 52, timestamp: 2000 },
        { value: 48, timestamp: 3000 },
      ];

      const result = rsiService.validateSlope(rsiData, 'long');
      expect(result).toBe(false);
    });

    it('should handle flat slope', () => {
      const rsiService = new RSIService(14, 9);

      const rsiData = [
        { value: 50, timestamp: 1000 },
        { value: 50, timestamp: 2000 },
        { value: 50, timestamp: 3000 },
      ];

      const resultLong = rsiService.validateSlope(rsiData, 'long');
      const resultShort = rsiService.validateSlope(rsiData, 'short');

      expect(resultLong).toBe(false);
      expect(resultShort).toBe(false);
    });
  });
});
