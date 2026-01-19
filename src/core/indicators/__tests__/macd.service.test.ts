import { describe, it, expect } from 'vitest';
import { MACDService } from '../macd.service';
import { Candle } from '@/core/types';

describe('MACDService', () => {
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
    it('should calculate MACD values correctly', () => {
      const macdService = new MACDService(12, 26, 9);

      // Generate uptrending price data
      const closes = Array.from({ length: 40 }, (_, i) => 50 + i * 0.5);
      const candles = createCandles(closes);

      const result = macdService.calculate(candles);

      expect(result).toBeDefined();
      expect(result.length).toBeGreaterThan(0);

      result.forEach((data) => {
        expect(data.macd).toBeDefined();
        expect(data.signal).toBeDefined();
        expect(data.histogram).toBeDefined();
        expect(data.timestamp).toBeDefined();
        // All values should be numbers
        expect(typeof data.macd).toBe('number');
        expect(typeof data.signal).toBe('number');
        expect(typeof data.histogram).toBe('number');
      });
    });

    it('should throw error for insufficient data', () => {
      const macdService = new MACDService(12, 26, 9);
      const candles = createCandles([50, 51, 52]); // Only 3 candles

      expect(() => macdService.calculate(candles)).toThrow();
    });

    it('should handle different period configurations', () => {
      const macdService1 = new MACDService(12, 26, 9);
      const macdService2 = new MACDService(5, 13, 5);

      const closes = Array.from({ length: 40 }, (_, i) => 50 + Math.sin(i * 0.3) * 5);
      const candles = createCandles(closes);

      const result1 = macdService1.calculate(candles);
      const result2 = macdService2.calculate(candles);

      expect(result1.length).toBeGreaterThan(0);
      expect(result2.length).toBeGreaterThan(0);
      expect(result2.length).toBeGreaterThanOrEqual(result1.length);
    });
  });

  describe('validateDirection', () => {
    it('should validate bullish direction (MACD above signal)', () => {
      const macdService = new MACDService(12, 26, 9);

      const macdData = [
        { macd: 0.5, signal: 0.3, histogram: 0.2, timestamp: 1000 },
        { macd: 0.6, signal: 0.35, histogram: 0.25, timestamp: 2000 },
        { macd: 0.7, signal: 0.4, histogram: 0.3, timestamp: 3000 },
      ];

      const result = macdService.validateDirection(macdData, 'long');
      expect(result).toBe(true);
    });

    it('should validate bearish direction (MACD below signal)', () => {
      const macdService = new MACDService(12, 26, 9);

      const macdData = [
        { macd: -0.5, signal: -0.3, histogram: -0.2, timestamp: 1000 },
        { macd: -0.6, signal: -0.35, histogram: -0.25, timestamp: 2000 },
        { macd: -0.7, signal: -0.4, histogram: -0.3, timestamp: 3000 },
      ];

      const result = macdService.validateDirection(macdData, 'short');
      expect(result).toBe(true);
    });

    it('should return false for incorrect direction', () => {
      const macdService = new MACDService(12, 26, 9);

      const macdData = [
        { macd: 0.5, signal: 0.3, histogram: 0.2, timestamp: 1000 },
        { macd: 0.6, signal: 0.35, histogram: 0.25, timestamp: 2000 },
      ];

      const result = macdService.validateDirection(macdData, 'short');
      expect(result).toBe(false);
    });
  });

  describe('detectCrossover', () => {
    it('should detect bullish crossover', () => {
      const macdService = new MACDService(12, 26, 9);

      const macdData = [
        { macd: -0.2, signal: 0.1, histogram: -0.3, timestamp: 1000 },
        { macd: 0.1, signal: 0.05, histogram: 0.05, timestamp: 2000 },
      ];

      const result = macdService.detectCrossover(macdData);
      expect(result).toBe('bullish');
    });

    it('should detect bearish crossover', () => {
      const macdService = new MACDService(12, 26, 9);

      const macdData = [
        { macd: 0.2, signal: -0.1, histogram: 0.3, timestamp: 1000 },
        { macd: -0.1, signal: 0.05, histogram: -0.15, timestamp: 2000 },
      ];

      const result = macdService.detectCrossover(macdData);
      expect(result).toBe('bearish');
    });

    it('should return null when no crossover occurs', () => {
      const macdService = new MACDService(12, 26, 9);

      const macdData = [
        { macd: 0.5, signal: 0.3, histogram: 0.2, timestamp: 1000 },
        { macd: 0.6, signal: 0.35, histogram: 0.25, timestamp: 2000 },
      ];

      const result = macdService.detectCrossover(macdData);
      expect(result).toBeNull();
    });
  });

  describe('validateHistogramGrowth', () => {
    it('should validate positive histogram growth for long direction', () => {
      const macdService = new MACDService(12, 26, 9);

      const macdData = [
        { macd: 0.3, signal: 0.2, histogram: 0.1, timestamp: 1000 },
        { macd: 0.5, signal: 0.25, histogram: 0.25, timestamp: 2000 },
      ];

      const result = macdService.validateHistogramGrowth(macdData, 'long', 0.1);
      expect(result).toBe(true);
    });

    it('should validate negative histogram growth for short direction', () => {
      const macdService = new MACDService(12, 26, 9);

      const macdData = [
        { macd: -0.3, signal: -0.2, histogram: -0.1, timestamp: 1000 },
        { macd: -0.5, signal: -0.25, histogram: -0.25, timestamp: 2000 },
      ];

      const result = macdService.validateHistogramGrowth(macdData, 'short', 0.1);
      expect(result).toBe(true);
    });

    it('should return false when growth is insufficient', () => {
      const macdService = new MACDService(12, 26, 9);

      const macdData = [
        { macd: 0.3, signal: 0.2, histogram: 0.1, timestamp: 1000 },
        { macd: 0.35, signal: 0.25, histogram: 0.15, timestamp: 2000 },
      ];

      const result = macdService.validateHistogramGrowth(macdData, 'long', 0.1);
      expect(result).toBe(false);
    });

    it('should return false for wrong direction', () => {
      const macdService = new MACDService(12, 26, 9);

      const macdData = [
        { macd: 0.3, signal: 0.2, histogram: 0.1, timestamp: 1000 },
        { macd: 0.5, signal: 0.25, histogram: 0.25, timestamp: 2000 },
      ];

      const result = macdService.validateHistogramGrowth(macdData, 'short', 0.1);
      expect(result).toBe(false);
    });
  });
});
