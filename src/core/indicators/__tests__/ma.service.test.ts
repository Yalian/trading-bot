import { describe, it, expect } from 'vitest';
import { MAService } from '../ma.service';
import { Candle } from '@/core/types';

describe('MAService', () => {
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

  describe('calculate - SMA', () => {
    it('should calculate SMA values correctly', () => {
      const maService = new MAService(5, 'SMA');

      const closes = [10, 12, 14, 16, 18, 20, 22];
      const candles = createCandles(closes);

      const result = maService.calculate(candles);

      expect(result).toBeDefined();
      expect(result.length).toBe(3); // 7 candles - 5 period + 1 = 3 values

      // First SMA should be average of first 5 values: (10+12+14+16+18)/5 = 14
      expect(result[0].value).toBeCloseTo(14, 1);

      // Second SMA should be average of values 2-6: (12+14+16+18+20)/5 = 16
      expect(result[1].value).toBeCloseTo(16, 1);
    });

    it('should handle known SMA test data', () => {
      const maService = new MAService(3, 'SMA');

      const closes = [5, 10, 15, 20, 25];
      const candles = createCandles(closes);

      const result = maService.calculate(candles);

      expect(result.length).toBe(3);
      expect(result[0].value).toBeCloseTo(10, 1); // (5+10+15)/3
      expect(result[1].value).toBeCloseTo(15, 1); // (10+15+20)/3
      expect(result[2].value).toBeCloseTo(20, 1); // (15+20+25)/3
    });
  });

  describe('calculate - EMA', () => {
    it('should calculate EMA values correctly', () => {
      const maService = new MAService(5, 'EMA');

      const closes = Array.from({ length: 20 }, (_, i) => 50 + i);
      const candles = createCandles(closes);

      const result = maService.calculate(candles);

      expect(result).toBeDefined();
      expect(result.length).toBeGreaterThan(0);

      // EMA should react faster to price changes than SMA
      result.forEach((data) => {
        expect(data.value).toBeGreaterThan(0);
        expect(data.timestamp).toBeDefined();
      });
    });

    it('should give more weight to recent prices', () => {
      const emaService = new MAService(5, 'EMA');
      const smaService = new MAService(5, 'SMA');

      // Price spike at the end
      const closes = [50, 50, 50, 50, 50, 50, 50, 60];
      const candles = createCandles(closes);

      const emaResult = emaService.calculate(candles);
      const smaResult = smaService.calculate(candles);

      const lastEMA = emaResult[emaResult.length - 1].value;
      const lastSMA = smaResult[smaResult.length - 1].value;

      // EMA should be closer to the spike (60) than SMA
      expect(Math.abs(60 - lastEMA)).toBeLessThan(Math.abs(60 - lastSMA));
    });
  });

  describe('validatePricePosition', () => {
    it('should validate price above MA for long direction', () => {
      const maService = new MAService(5, 'SMA');

      const result = maService.validatePricePosition(110, 100, 'long');
      expect(result).toBe(true);
    });

    it('should validate price below MA for short direction', () => {
      const maService = new MAService(5, 'SMA');

      const result = maService.validatePricePosition(90, 100, 'short');
      expect(result).toBe(true);
    });

    it('should return false for price below MA on long direction', () => {
      const maService = new MAService(5, 'SMA');

      const result = maService.validatePricePosition(90, 100, 'long');
      expect(result).toBe(false);
    });

    it('should return false for price above MA on short direction', () => {
      const maService = new MAService(5, 'SMA');

      const result = maService.validatePricePosition(110, 100, 'short');
      expect(result).toBe(false);
    });

    it('should handle price equal to MA', () => {
      const maService = new MAService(5, 'SMA');

      const resultLong = maService.validatePricePosition(100, 100, 'long');
      const resultShort = maService.validatePricePosition(100, 100, 'short');

      expect(resultLong).toBe(false);
      expect(resultShort).toBe(false);
    });
  });

  describe('error handling', () => {
    it('should throw error for insufficient data', () => {
      const maService = new MAService(10, 'SMA');
      const candles = createCandles([50, 51, 52]); // Only 3 candles, need 10

      expect(() => maService.calculate(candles)).toThrow();
    });

    it('should handle different period sizes', () => {
      const ma10 = new MAService(10, 'SMA');
      const ma50 = new MAService(50, 'SMA');

      const closes = Array.from({ length: 60 }, (_, i) => 50 + i * 0.5);
      const candles = createCandles(closes);

      const result10 = ma10.calculate(candles);
      const result50 = ma50.calculate(candles);

      expect(result10.length).toBeGreaterThan(result50.length);
      expect(result50.length).toBeGreaterThan(0);
    });
  });
});
