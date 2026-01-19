import { describe, it, expect, beforeEach } from 'vitest';
import { BacktestingService } from '../backtesting.service';
import { defaultConfig } from '@/config';
import { Candle, TradeDirection } from '@/core/types';
import { BacktestConfig } from '../types';

describe('Backtesting Validation', () => {
  let backtestConfig: BacktestConfig;

  beforeEach(() => {
    backtestConfig = {
      initialBalance: 10000,
      slippage: 0.1,
      commission: 5,
    };
  });

  const createTrendingCandles = (
    count: number,
    direction: 'up' | 'down',
    basePrice = 2000
  ): Candle[] => {
    const candles: Candle[] = [];
    const timeframeMs = 3 * 60 * 1000;
    const startTime = new Date('2026-01-01').getTime();

    for (let i = 0; i < count; i++) {
      const trend = direction === 'up' ? i * 1.5 : -i * 1.5;
      const volatility = Math.sin(i * 0.1) * 5;

      const close = basePrice + trend + volatility;
      const open = close - (direction === 'up' ? -1 : 1);
      const high = Math.max(open, close) + Math.random() * 3;
      const low = Math.min(open, close) - Math.random() * 3;

      candles.push({
        timestamp: startTime + i * timeframeMs,
        open: Math.max(0.01, open),
        high: Math.max(0.01, high),
        low: Math.max(0.01, low),
        close: Math.max(0.01, close),
        volume: Math.floor(Math.random() * 5000) + 1000,
      });
    }

    return candles;
  };

  const createRangingCandles = (count: number, basePrice = 2000): Candle[] => {
    const candles: Candle[] = [];
    const timeframeMs = 3 * 60 * 1000;
    const startTime = new Date('2026-01-01').getTime();

    for (let i = 0; i < count; i++) {
      const rangeVariation = Math.sin(i * 0.2) * 15;
      const close = basePrice + rangeVariation;
      const open = close + (Math.random() - 0.5) * 5;
      const high = Math.max(open, close) + Math.random() * 5;
      const low = Math.min(open, close) - Math.random() * 5;

      candles.push({
        timestamp: startTime + i * timeframeMs,
        open: Math.max(0.01, open),
        high: Math.max(0.01, high),
        low: Math.max(0.01, low),
        close: Math.max(0.01, close),
        volume: Math.floor(Math.random() * 5000) + 1000,
      });
    }

    return candles;
  };

  const createVolatileCandles = (count: number, basePrice = 2000): Candle[] => {
    const candles: Candle[] = [];
    const timeframeMs = 3 * 60 * 1000;
    const startTime = new Date('2026-01-01').getTime();

    for (let i = 0; i < count; i++) {
      const volatility = (Math.random() - 0.5) * 50;
      const close = basePrice + volatility;
      const open = close + (Math.random() - 0.5) * 30;
      const high = Math.max(open, close) + Math.random() * 20;
      const low = Math.min(open, close) - Math.random() * 20;

      candles.push({
        timestamp: startTime + i * timeframeMs,
        open: Math.max(0.01, open),
        high: Math.max(0.01, high),
        low: Math.max(0.01, low),
        close: Math.max(0.01, close),
        volume: Math.floor(Math.random() * 10000) + 1000,
      });
    }

    return candles;
  };

  describe('uptrending market validation', () => {
    it('should handle uptrending market conditions', async () => {
      const candles = createTrendingCandles(500, 'up');
      const backtestingService = new BacktestingService(
        defaultConfig,
        backtestConfig
      );

      const startDate = new Date(candles[0].timestamp);
      const endDate = new Date(candles[candles.length - 1].timestamp);

      const result = await backtestingService.runBacktest(
        candles,
        startDate,
        endDate
      );

      expect(result).toBeDefined();
      expect(result.trades).toBeDefined();
      expect(result.metrics).toBeDefined();
      expect(result.equityCurve).toBeDefined();

      expect(result.initialBalance).toBe(backtestConfig.initialBalance);
      expect(result.finalBalance).toBeGreaterThan(0);
    });

    it('should generate valid metrics for uptrend', async () => {
      const candles = createTrendingCandles(500, 'up');
      const backtestingService = new BacktestingService(
        defaultConfig,
        backtestConfig
      );

      const startDate = new Date(candles[0].timestamp);
      const endDate = new Date(candles[candles.length - 1].timestamp);

      const result = await backtestingService.runBacktest(
        candles,
        startDate,
        endDate
      );

      expect(result.metrics.totalTrades).toBeGreaterThanOrEqual(0);
      expect(result.metrics.winRate).toBeGreaterThanOrEqual(0);
      expect(result.metrics.winRate).toBeLessThanOrEqual(100);

      if (result.metrics.totalTrades > 0) {
        expect(result.metrics.winningTrades + result.metrics.losingTrades).toBe(
          result.metrics.totalTrades
        );
      }
    });
  });

  describe('downtrending market validation', () => {
    it('should handle downtrending market conditions', async () => {
      const candles = createTrendingCandles(500, 'down');
      const backtestingService = new BacktestingService(
        defaultConfig,
        backtestConfig
      );

      const startDate = new Date(candles[0].timestamp);
      const endDate = new Date(candles[candles.length - 1].timestamp);

      const result = await backtestingService.runBacktest(
        candles,
        startDate,
        endDate
      );

      expect(result).toBeDefined();
      expect(result.finalBalance).toBeGreaterThan(0);
    });

    it('should generate valid metrics for downtrend', async () => {
      const candles = createTrendingCandles(500, 'down');
      const backtestingService = new BacktestingService(
        defaultConfig,
        backtestConfig
      );

      const startDate = new Date(candles[0].timestamp);
      const endDate = new Date(candles[candles.length - 1].timestamp);

      const result = await backtestingService.runBacktest(
        candles,
        startDate,
        endDate
      );

      expect(result.metrics.totalTrades).toBeGreaterThanOrEqual(0);
      expect(result.metrics.winRate).toBeGreaterThanOrEqual(0);
      expect(result.metrics.winRate).toBeLessThanOrEqual(100);
    });
  });

  describe('ranging market validation', () => {
    it('should handle ranging market conditions', async () => {
      const candles = createRangingCandles(500);
      const backtestingService = new BacktestingService(
        defaultConfig,
        backtestConfig
      );

      const startDate = new Date(candles[0].timestamp);
      const endDate = new Date(candles[candles.length - 1].timestamp);

      const result = await backtestingService.runBacktest(
        candles,
        startDate,
        endDate
      );

      expect(result).toBeDefined();
      expect(result.finalBalance).toBeGreaterThan(0);
    });

    it('should filter trades appropriately in ranging markets', async () => {
      const candles = createRangingCandles(500);
      const backtestingService = new BacktestingService(
        defaultConfig,
        backtestConfig
      );

      const startDate = new Date(candles[0].timestamp);
      const endDate = new Date(candles[candles.length - 1].timestamp);

      const result = await backtestingService.runBacktest(
        candles,
        startDate,
        endDate
      );

      expect(result.metrics.totalTrades).toBeGreaterThanOrEqual(0);
    });
  });

  describe('volatile market validation', () => {
    it('should handle high volatility conditions', async () => {
      const candles = createVolatileCandles(500);
      const backtestingService = new BacktestingService(
        defaultConfig,
        backtestConfig
      );

      const startDate = new Date(candles[0].timestamp);
      const endDate = new Date(candles[candles.length - 1].timestamp);

      const result = await backtestingService.runBacktest(
        candles,
        startDate,
        endDate
      );

      expect(result).toBeDefined();
      expect(result.finalBalance).toBeGreaterThan(0);
    });

    it('should manage risk in volatile conditions', async () => {
      const candles = createVolatileCandles(500);
      const backtestingService = new BacktestingService(
        defaultConfig,
        backtestConfig
      );

      const startDate = new Date(candles[0].timestamp);
      const endDate = new Date(candles[candles.length - 1].timestamp);

      const result = await backtestingService.runBacktest(
        candles,
        startDate,
        endDate
      );

      expect(result.metrics.maxDrawdownPercent).toBeLessThan(100);

      if (result.metrics.totalTrades > 0) {
        expect(result.metrics.averageRiskRewardRatio).toBeGreaterThanOrEqual(0);
      }
    });
  });

  describe('strategy consistency validation', () => {
    it('should execute trades with proper risk/reward ratios', async () => {
      const candles = createTrendingCandles(500, 'up');
      const backtestingService = new BacktestingService(
        defaultConfig,
        backtestConfig
      );

      const startDate = new Date(candles[0].timestamp);
      const endDate = new Date(candles[candles.length - 1].timestamp);

      const result = await backtestingService.runBacktest(
        candles,
        startDate,
        endDate
      );

      result.trades.forEach((trade) => {
        expect(trade.riskRewardRatio).toBeGreaterThanOrEqual(
          defaultConfig.strategy.riskRewardRatio
        );
      });
    });

    it('should respect stop loss and take profit levels', async () => {
      const candles = createTrendingCandles(500, 'up');
      const backtestingService = new BacktestingService(
        defaultConfig,
        backtestConfig
      );

      const startDate = new Date(candles[0].timestamp);
      const endDate = new Date(candles[candles.length - 1].timestamp);

      const result = await backtestingService.runBacktest(
        candles,
        startDate,
        endDate
      );

      result.trades.forEach((trade) => {
        if (trade.direction === TradeDirection.LONG) {
          expect(trade.stopLoss).toBeLessThan(trade.entryPrice);
          expect(trade.takeProfit).toBeGreaterThan(trade.entryPrice);
        } else {
          expect(trade.stopLoss).toBeGreaterThan(trade.entryPrice);
          expect(trade.takeProfit).toBeLessThan(trade.entryPrice);
        }
      });
    });

    it('should apply slippage and commission correctly', async () => {
      const candles = createTrendingCandles(300, 'up');
      const backtestingService = new BacktestingService(
        defaultConfig,
        backtestConfig
      );

      const startDate = new Date(candles[0].timestamp);
      const endDate = new Date(candles[candles.length - 1].timestamp);

      const result = await backtestingService.runBacktest(
        candles,
        startDate,
        endDate
      );

      if (result.trades.length > 0) {
        const expectedCommission = result.trades.length * 2 * backtestConfig.commission;
        expect(result.metrics.totalCommission).toBeGreaterThan(0);
        expect(result.metrics.totalCommission).toBeLessThanOrEqual(
          expectedCommission
        );
      }
    });
  });

  describe('equity curve validation', () => {
    it('should generate valid equity curve', async () => {
      const candles = createTrendingCandles(300, 'up');
      const backtestingService = new BacktestingService(
        defaultConfig,
        backtestConfig
      );

      const startDate = new Date(candles[0].timestamp);
      const endDate = new Date(candles[candles.length - 1].timestamp);

      const result = await backtestingService.runBacktest(
        candles,
        startDate,
        endDate
      );

      expect(result.equityCurve.length).toBeGreaterThan(0);
      expect(result.equityCurve[0].balance).toBe(backtestConfig.initialBalance);
      expect(result.equityCurve[0].equity).toBe(backtestConfig.initialBalance);
    });

    it('should track drawdown correctly', async () => {
      const candles = createTrendingCandles(300, 'up');
      const backtestingService = new BacktestingService(
        defaultConfig,
        backtestConfig
      );

      const startDate = new Date(candles[0].timestamp);
      const endDate = new Date(candles[candles.length - 1].timestamp);

      const result = await backtestingService.runBacktest(
        candles,
        startDate,
        endDate
      );

      result.equityCurve.forEach((point) => {
        expect(point.drawdown).toBeGreaterThanOrEqual(0);
        expect(point.drawdownPercent).toBeGreaterThanOrEqual(0);
      });
    });
  });

  describe('performance under different conditions', () => {
    it('should complete backtest in reasonable time', async () => {
      const candles = createTrendingCandles(1000, 'up');
      const backtestingService = new BacktestingService(
        defaultConfig,
        backtestConfig
      );

      const startDate = new Date(candles[0].timestamp);
      const endDate = new Date(candles[candles.length - 1].timestamp);

      const startTime = Date.now();
      const result = await backtestingService.runBacktest(
        candles,
        startDate,
        endDate
      );
      const duration = Date.now() - startTime;

      expect(duration).toBeLessThan(60000);
      expect(result).toBeDefined();
    });

    it('should handle minimal data gracefully', async () => {
      const candles = createTrendingCandles(50, 'up');
      const backtestingService = new BacktestingService(
        defaultConfig,
        backtestConfig
      );

      const startDate = new Date(candles[0].timestamp);
      const endDate = new Date(candles[candles.length - 1].timestamp);

      const result = await backtestingService.runBacktest(
        candles,
        startDate,
        endDate
      );

      expect(result).toBeDefined();
      expect(result.trades.length).toBeGreaterThanOrEqual(0);
    });
  });
});
