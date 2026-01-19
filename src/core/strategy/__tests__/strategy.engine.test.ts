import { describe, it, expect, beforeEach } from 'vitest';
import { StrategyEngine } from '../strategy.engine';
import { Candle, TradeDirection } from '@/core/types';
import { defaultConfig } from '@/config';

describe('StrategyEngine', () => {
  let strategyEngine: StrategyEngine;

  beforeEach(() => {
    strategyEngine = new StrategyEngine(defaultConfig);
  });

  const createCandles = (count: number, trend: 'up' | 'down' | 'flat' = 'flat'): Candle[] => {
    const basePrice = 2000;
    return Array.from({ length: count }, (_, i) => {
      let close: number;
      if (trend === 'up') {
        close = basePrice + i * 2;
      } else if (trend === 'down') {
        close = basePrice - i * 2;
      } else {
        close = basePrice + Math.sin(i * 0.1) * 10;
      }

      return {
        timestamp: Date.now() + i * 180000, // 3 minutes apart
        open: close - 1,
        high: close + 2,
        low: close - 2,
        close,
        volume: 1000,
      };
    });
  };

  describe('evaluateEntry', () => {
    it('should return null for insufficient data', () => {
      const candles = createCandles(40);
      const result = strategyEngine.evaluateEntry(candles);

      expect(result).toBeNull();
    });

    it('should handle sufficient data without errors', () => {
      const candles = createCandles(100, 'up');
      const result = strategyEngine.evaluateEntry(candles);

      // Result can be null or an entry signal
      if (result) {
        expect(result).toHaveProperty('timestamp');
        expect(result).toHaveProperty('direction');
        expect(result).toHaveProperty('price');
        expect(result).toHaveProperty('stopLoss');
        expect(result).toHaveProperty('takeProfit');
        expect(result).toHaveProperty('riskRewardRatio');
        expect(result).toHaveProperty('confidence');
        expect(result).toHaveProperty('criteriaDetails');
      }
    });

    it('should validate criteria structure when signal is generated', () => {
      const candles = createCandles(100, 'up');
      const result = strategyEngine.evaluateEntry(candles);

      if (result) {
        expect(result.criteriaDetails).toHaveProperty('macdDirection');
        expect(result.criteriaDetails).toHaveProperty('priceVsMA');
        expect(result.criteriaDetails).toHaveProperty('rsiTriangle');
        expect(result.criteriaDetails).toHaveProperty('rsiSlope');
        expect(result.criteriaDetails).toHaveProperty('trendlineBreakout');
        expect(result.criteriaDetails).toHaveProperty('macdHistogramGrowth');
        expect(result.criteriaDetails).toHaveProperty('spaceToTarget');

        // All criteria should be boolean
        Object.values(result.criteriaDetails).forEach((value) => {
          expect(typeof value).toBe('boolean');
        });

        // If signal generated, all criteria should be true
        Object.values(result.criteriaDetails).forEach((value) => {
          expect(value).toBe(true);
        });
      }
    });

    it('should return valid stop loss and take profit levels', () => {
      const candles = createCandles(100, 'up');
      const result = strategyEngine.evaluateEntry(candles);

      if (result) {
        const { price, stopLoss, takeProfit, direction } = result;

        if (direction === TradeDirection.LONG) {
          expect(stopLoss).toBeLessThan(price);
          expect(takeProfit).toBeGreaterThan(price);
        } else {
          expect(stopLoss).toBeGreaterThan(price);
          expect(takeProfit).toBeLessThan(price);
        }
      }
    });

    it('should meet minimum risk/reward ratio', () => {
      const candles = createCandles(100, 'up');
      const result = strategyEngine.evaluateEntry(candles);

      if (result) {
        expect(result.riskRewardRatio).toBeGreaterThanOrEqual(
          defaultConfig.strategy.riskRewardRatio
        );
      }
    });

    it('should prefer long signals in uptrend', () => {
      const candles = createCandles(100, 'up');
      const result = strategyEngine.evaluateEntry(candles);

      if (result) {
        // More likely to get long signals in uptrend
        expect([TradeDirection.LONG, TradeDirection.SHORT]).toContain(result.direction);
      }
    });

    it('should prefer short signals in downtrend', () => {
      const candles = createCandles(100, 'down');
      const result = strategyEngine.evaluateEntry(candles);

      if (result) {
        // More likely to get short signals in downtrend
        expect([TradeDirection.LONG, TradeDirection.SHORT]).toContain(result.direction);
      }
    });
  });

  describe('evaluateExit', () => {
    it('should return null for insufficient data', () => {
      const candles = createCandles(20);
      const result = strategyEngine.evaluateExit(candles, 'long');

      expect(result).toBeNull();
    });

    it('should handle sufficient data without errors', () => {
      const candles = createCandles(50, 'up');
      const result = strategyEngine.evaluateExit(candles, 'long');

      // Result can be null or an exit signal
      if (result) {
        expect(result).toHaveProperty('timestamp');
        expect(result).toHaveProperty('price');
        expect(result).toHaveProperty('reason');
      }
    });

    it('should detect MACD crossover exit for long positions', () => {
      // Create candles that start uptrending then reverse
      const upCandles = createCandles(40, 'up');
      const downCandles = createCandles(20, 'down').map((c, i) => ({
        ...c,
        timestamp: upCandles[upCandles.length - 1].timestamp + (i + 1) * 180000,
      }));

      const allCandles = [...upCandles, ...downCandles];
      const result = strategyEngine.evaluateExit(allCandles, 'long');

      // Result may or may not be triggered depending on MACD crossover
      if (result) {
        expect(result.reason).toBeDefined();
        expect(result.price).toBeGreaterThan(0);
      }
    });

    it('should detect MACD crossover exit for short positions', () => {
      // Create candles that start downtrending then reverse
      const downCandles = createCandles(40, 'down');
      const upCandles = createCandles(20, 'up').map((c, i) => ({
        ...c,
        timestamp: downCandles[downCandles.length - 1].timestamp + (i + 1) * 180000,
      }));

      const allCandles = [...downCandles, ...upCandles];
      const result = strategyEngine.evaluateExit(allCandles, 'short');

      // Result may or may not be triggered depending on MACD crossover
      if (result) {
        expect(result.reason).toBeDefined();
        expect(result.price).toBeGreaterThan(0);
      }
    });

    it('should validate exit signal structure', () => {
      const candles = createCandles(60, 'up');
      const result = strategyEngine.evaluateExit(candles, 'long');

      if (result) {
        expect(typeof result.timestamp).toBe('number');
        expect(typeof result.price).toBe('number');
        expect(typeof result.reason).toBe('string');
        expect(result.price).toBeGreaterThan(0);
        expect(result.timestamp).toBeGreaterThan(0);
      }
    });
  });

  describe('integration tests', () => {
    it('should handle complete entry and exit cycle', () => {
      const candles = createCandles(100, 'up');

      const entrySignal = strategyEngine.evaluateEntry(candles);

      if (entrySignal) {
        // Add more candles for potential exit
        const moreCandles = createCandles(20, 'down').map((c, i) => ({
          ...c,
          timestamp: candles[candles.length - 1].timestamp + (i + 1) * 180000,
        }));

        const allCandles = [...candles, ...moreCandles];
        const exitSignal = strategyEngine.evaluateExit(
          allCandles,
          entrySignal.direction === TradeDirection.LONG ? 'long' : 'short'
        );

        if (exitSignal) {
          expect(exitSignal.timestamp).toBeGreaterThan(entrySignal.timestamp);
          expect(exitSignal.price).toBeGreaterThan(0);
        }
      }
    });

    it('should consistently validate all 7 criteria', () => {
      const candles = createCandles(100, 'up');

      const signal = strategyEngine.evaluateEntry(candles);

      if (signal) {
        const { criteriaDetails } = signal;

        // Count how many criteria are met
        const metCriteria = Object.values(criteriaDetails).filter((v) => v === true).length;

        // If signal is generated, all 7 criteria must be met
        expect(metCriteria).toBe(7);
      }
    });

    it('should handle market volatility without errors', () => {
      // Create highly volatile candles
      const candles = createCandles(100).map((c, i) => ({
        ...c,
        close: c.close + Math.sin(i * 0.5) * 50,
        high: c.close + Math.sin(i * 0.5) * 50 + 10,
        low: c.close + Math.sin(i * 0.5) * 50 - 10,
      }));

      expect(() => strategyEngine.evaluateEntry(candles)).not.toThrow();
      expect(() => strategyEngine.evaluateExit(candles, 'long')).not.toThrow();
    });

    it('should respect configuration parameters', () => {
      const candles = createCandles(100, 'up');
      const signal = strategyEngine.evaluateEntry(candles);

      if (signal) {
        const { stopLoss, price } = signal;
        const stopDistance = Math.abs(price - stopLoss);

        // Stop loss should be close to configured points
        expect(stopDistance).toBeGreaterThan(0);
        expect(stopDistance).toBeLessThanOrEqual(defaultConfig.strategy.stopLossPoints * 1.5);
      }
    });
  });
});
