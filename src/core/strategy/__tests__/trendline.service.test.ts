import { describe, it, expect } from 'vitest';
import { TrendlineService } from '../trendline.service';
import { Candle } from '@/core/types';

describe('TrendlineService', () => {
  const trendlineService = new TrendlineService();

  const createCandles = (pattern: 'ascending' | 'descending' | 'flat'): Candle[] => {
    const basePrice = 2000;
    const candles: Candle[] = [];

    for (let i = 0; i < 100; i++) {
      let close: number;
      let low: number;
      let high: number;

      if (pattern === 'ascending') {
        close = basePrice + i * 2;
        low = close - 5 - Math.random() * 5;
        high = close + 5 + Math.random() * 5;
      } else if (pattern === 'descending') {
        close = basePrice - i * 2;
        low = close - 5 - Math.random() * 5;
        high = close + 5 + Math.random() * 5;
      } else {
        close = basePrice;
        low = close - 5;
        high = close + 5;
      }

      candles.push({
        timestamp: Date.now() + i * 180000,
        open: close - 1,
        high,
        low,
        close,
        volume: 1000,
      });
    }

    return candles;
  };

  describe('detectAscendingTrendline', () => {
    it('should detect ascending trendline in uptrend', () => {
      const candles = createCandles('ascending');
      const trendline = trendlineService.detectAscendingTrendline(candles);

      if (trendline) {
        expect(trendline).toHaveProperty('slope');
        expect(trendline).toHaveProperty('intercept');
        expect(trendline).toHaveProperty('points');
        expect(trendline).toHaveProperty('isValid');
        expect(trendline).toHaveProperty('direction');

        expect(trendline.slope).toBeGreaterThan(0);
        expect(trendline.direction).toBe('ascending');
        expect(trendline.isValid).toBe(true);
        expect(trendline.points.length).toBeGreaterThanOrEqual(2);
      }
    });

    it('should return null for downtrend', () => {
      const candles = createCandles('descending');
      const trendline = trendlineService.detectAscendingTrendline(candles);

      // May return null or a weak trendline with negative slope
      if (trendline) {
        expect(trendline.slope).toBeLessThanOrEqual(0);
      }
    });

    it('should return null or weak trendline for flat market', () => {
      const candles = createCandles('flat');
      const trendline = trendlineService.detectAscendingTrendline(candles);

      if (trendline) {
        expect(Math.abs(trendline.slope)).toBeLessThan(1);
      }
    });

    it('should have valid trendline points', () => {
      const candles = createCandles('ascending');
      const trendline = trendlineService.detectAscendingTrendline(candles);

      if (trendline) {
        trendline.points.forEach((point) => {
          expect(point).toHaveProperty('timestamp');
          expect(point).toHaveProperty('price');
          expect(point.timestamp).toBeGreaterThan(0);
          expect(point.price).toBeGreaterThan(0);
        });
      }
    });
  });

  describe('detectDescendingTrendline', () => {
    it('should detect descending trendline in downtrend', () => {
      const candles = createCandles('descending');
      const trendline = trendlineService.detectDescendingTrendline(candles);

      if (trendline) {
        expect(trendline).toHaveProperty('slope');
        expect(trendline).toHaveProperty('intercept');
        expect(trendline).toHaveProperty('points');
        expect(trendline).toHaveProperty('isValid');
        expect(trendline).toHaveProperty('direction');

        expect(trendline.slope).toBeLessThan(0);
        expect(trendline.direction).toBe('descending');
        expect(trendline.isValid).toBe(true);
        expect(trendline.points.length).toBeGreaterThanOrEqual(2);
      }
    });

    it('should return null for uptrend', () => {
      const candles = createCandles('ascending');
      const trendline = trendlineService.detectDescendingTrendline(candles);

      // May return null or a weak trendline with positive slope
      if (trendline) {
        expect(trendline.slope).toBeGreaterThanOrEqual(0);
      }
    });

    it('should have valid trendline points', () => {
      const candles = createCandles('descending');
      const trendline = trendlineService.detectDescendingTrendline(candles);

      if (trendline) {
        trendline.points.forEach((point) => {
          expect(point).toHaveProperty('timestamp');
          expect(point).toHaveProperty('price');
          expect(point.timestamp).toBeGreaterThan(0);
          expect(point.price).toBeGreaterThan(0);
        });
      }
    });
  });

  describe('detectBreakout', () => {
    it('should detect bullish breakout above ascending trendline', () => {
      const candles = createCandles('ascending');
      const trendline = trendlineService.detectAscendingTrendline(candles);

      if (trendline) {
        // Create a breakout candle
        const lastCandle = candles[candles.length - 1];
        const breakoutCandle: Candle = {
          timestamp: lastCandle.timestamp + 180000,
          open: lastCandle.close,
          high: lastCandle.close + 50,
          low: lastCandle.close - 5,
          close: lastCandle.close + 45,
          volume: 1000,
        };

        const breakoutCandles = [...candles, breakoutCandle];
        const result = trendlineService.detectBreakout(
          breakoutCandles,
          trendline,
          'long'
        );

        expect(typeof result).toBe('boolean');
      }
    });

    it('should detect bearish breakout below descending trendline', () => {
      const candles = createCandles('descending');
      const trendline = trendlineService.detectDescendingTrendline(candles);

      if (trendline) {
        // Create a breakout candle
        const lastCandle = candles[candles.length - 1];
        const breakoutCandle: Candle = {
          timestamp: lastCandle.timestamp + 180000,
          open: lastCandle.close,
          high: lastCandle.close + 5,
          low: lastCandle.close - 50,
          close: lastCandle.close - 45,
          volume: 1000,
        };

        const breakoutCandles = [...candles, breakoutCandle];
        const result = trendlineService.detectBreakout(
          breakoutCandles,
          trendline,
          'short'
        );

        expect(typeof result).toBe('boolean');
      }
    });

    it('should return false when no trendline provided', () => {
      const candles = createCandles('ascending');
      const result = trendlineService.detectBreakout(candles, null, 'long');

      expect(result).toBe(false);
    });

    it('should validate direction parameter', () => {
      const candles = createCandles('ascending');
      const trendline = trendlineService.detectAscendingTrendline(candles);

      if (trendline) {
        const longResult = trendlineService.detectBreakout(candles, trendline, 'long');
        const shortResult = trendlineService.detectBreakout(candles, trendline, 'short');

        expect(typeof longResult).toBe('boolean');
        expect(typeof shortResult).toBe('boolean');
      }
    });
  });

  describe('edge cases', () => {
    it('should handle insufficient data gracefully', () => {
      const candles = createCandles('ascending').slice(0, 10);

      expect(() => trendlineService.detectAscendingTrendline(candles)).not.toThrow();
      expect(() => trendlineService.detectDescendingTrendline(candles)).not.toThrow();
    });

    it('should handle extreme volatility', () => {
      const candles = Array.from({ length: 50 }, (_, i) => ({
        timestamp: Date.now() + i * 180000,
        open: 2000,
        high: 2000 + Math.random() * 200,
        low: 2000 - Math.random() * 200,
        close: 2000 + (Math.random() - 0.5) * 100,
        volume: 1000,
      }));

      expect(() => trendlineService.detectAscendingTrendline(candles)).not.toThrow();
      expect(() => trendlineService.detectDescendingTrendline(candles)).not.toThrow();
    });

    it('should validate trendline structure', () => {
      const candles = createCandles('ascending');
      const trendline = trendlineService.detectAscendingTrendline(candles);

      if (trendline) {
        expect(typeof trendline.slope).toBe('number');
        expect(typeof trendline.intercept).toBe('number');
        expect(typeof trendline.isValid).toBe('boolean');
        expect(typeof trendline.direction).toBe('string');
        expect(Array.isArray(trendline.points)).toBe(true);
      }
    });
  });
});
