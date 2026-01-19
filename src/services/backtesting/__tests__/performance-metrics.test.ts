import { describe, it, expect } from 'vitest';
import { PerformanceMetricsCalculator } from '../performance-metrics';
import { Trade, EquityPoint } from '../types';
import { TradeDirection } from '@/core/types';

describe('PerformanceMetricsCalculator', () => {
  const calculator = new PerformanceMetricsCalculator();
  const initialBalance = 10000;

  const createTrade = (profitLoss: number, riskRewardRatio = 2.0): Trade => ({
    id: `trade_${Date.now()}`,
    timestamp: Date.now(),
    direction: TradeDirection.LONG,
    entryPrice: 2000,
    exitPrice: profitLoss > 0 ? 2050 : 1950,
    stopLoss: 1950,
    takeProfit: 2100,
    size: 1.0,
    entryTime: Date.now(),
    exitTime: Date.now() + 180000,
    exitReason: 'Test',
    profitLoss,
    profitLossPercent: (profitLoss / initialBalance) * 100,
    riskRewardRatio,
    duration: 180000,
  });

  describe('calculateMetrics', () => {
    it('should calculate metrics for winning trades', () => {
      const trades = [
        createTrade(100),
        createTrade(150),
        createTrade(200),
      ];

      const equityCurve: EquityPoint[] = [];
      const metrics = calculator.calculateMetrics(
        trades,
        equityCurve,
        initialBalance,
        15
      );

      expect(metrics.totalTrades).toBe(3);
      expect(metrics.winningTrades).toBe(3);
      expect(metrics.losingTrades).toBe(0);
      expect(metrics.winRate).toBe(100);
      expect(metrics.totalProfit).toBe(450);
      expect(metrics.totalLoss).toBe(0);
      expect(metrics.netProfit).toBe(450);
    });

    it('should calculate metrics for losing trades', () => {
      const trades = [
        createTrade(-50),
        createTrade(-75),
        createTrade(-100),
      ];

      const equityCurve: EquityPoint[] = [];
      const metrics = calculator.calculateMetrics(
        trades,
        equityCurve,
        initialBalance,
        15
      );

      expect(metrics.totalTrades).toBe(3);
      expect(metrics.winningTrades).toBe(0);
      expect(metrics.losingTrades).toBe(3);
      expect(metrics.winRate).toBe(0);
      expect(metrics.totalProfit).toBe(0);
      expect(metrics.totalLoss).toBe(225);
      expect(metrics.netProfit).toBe(-225);
    });

    it('should calculate metrics for mixed trades', () => {
      const trades = [
        createTrade(100),
        createTrade(-50),
        createTrade(150),
        createTrade(-75),
        createTrade(200),
      ];

      const equityCurve: EquityPoint[] = [];
      const metrics = calculator.calculateMetrics(
        trades,
        equityCurve,
        initialBalance,
        25
      );

      expect(metrics.totalTrades).toBe(5);
      expect(metrics.winningTrades).toBe(3);
      expect(metrics.losingTrades).toBe(2);
      expect(metrics.winRate).toBe(60);
      expect(metrics.totalProfit).toBe(450);
      expect(metrics.totalLoss).toBe(125);
      expect(metrics.netProfit).toBe(325);
    });

    it('should calculate average win and loss', () => {
      const trades = [
        createTrade(100),
        createTrade(200),
        createTrade(-50),
        createTrade(-100),
      ];

      const equityCurve: EquityPoint[] = [];
      const metrics = calculator.calculateMetrics(
        trades,
        equityCurve,
        initialBalance,
        20
      );

      expect(metrics.averageWin).toBe(150);
      expect(metrics.averageLoss).toBe(75);
    });

    it('should calculate largest win and loss', () => {
      const trades = [
        createTrade(100),
        createTrade(300),
        createTrade(-50),
        createTrade(-200),
      ];

      const equityCurve: EquityPoint[] = [];
      const metrics = calculator.calculateMetrics(
        trades,
        equityCurve,
        initialBalance,
        20
      );

      expect(metrics.largestWin).toBe(300);
      expect(metrics.largestLoss).toBe(-200);
    });

    it('should calculate profit factor', () => {
      const trades = [
        createTrade(200),
        createTrade(100),
        createTrade(-50),
      ];

      const equityCurve: EquityPoint[] = [];
      const metrics = calculator.calculateMetrics(
        trades,
        equityCurve,
        initialBalance,
        15
      );

      expect(metrics.profitFactor).toBe(300 / 50);
    });

    it('should calculate expectancy', () => {
      const trades = [
        createTrade(100),
        createTrade(200),
        createTrade(-50),
        createTrade(-100),
      ];

      const equityCurve: EquityPoint[] = [];
      const metrics = calculator.calculateMetrics(
        trades,
        equityCurve,
        initialBalance,
        20
      );

      const expectedExpectancy = (2 / 4) * 150 - (2 / 4) * 75;
      expect(metrics.expectancy).toBeCloseTo(expectedExpectancy, 1);
    });

    it('should calculate average risk/reward ratio', () => {
      const trades = [
        createTrade(100, 2.0),
        createTrade(200, 2.5),
        createTrade(-50, 1.8),
      ];

      const equityCurve: EquityPoint[] = [];
      const metrics = calculator.calculateMetrics(
        trades,
        equityCurve,
        initialBalance,
        15
      );

      const avgRR = (2.0 + 2.5 + 1.8) / 3;
      expect(metrics.averageRiskRewardRatio).toBeCloseTo(avgRR, 2);
    });

    it('should return empty metrics for no trades', () => {
      const trades: Trade[] = [];
      const equityCurve: EquityPoint[] = [];
      const metrics = calculator.calculateMetrics(
        trades,
        equityCurve,
        initialBalance,
        0
      );

      expect(metrics.totalTrades).toBe(0);
      expect(metrics.winRate).toBe(0);
      expect(metrics.netProfit).toBe(0);
      expect(metrics.finalBalance).toBe(initialBalance);
    });

    it('should calculate final balance', () => {
      const trades = [
        createTrade(100),
        createTrade(-50),
        createTrade(200),
      ];

      const equityCurve: EquityPoint[] = [];
      const metrics = calculator.calculateMetrics(
        trades,
        equityCurve,
        initialBalance,
        15
      );

      expect(metrics.finalBalance).toBe(initialBalance + 250);
    });

    it('should include total commission', () => {
      const trades = [createTrade(100)];
      const equityCurve: EquityPoint[] = [];
      const totalCommission = 25;

      const metrics = calculator.calculateMetrics(
        trades,
        equityCurve,
        initialBalance,
        totalCommission
      );

      expect(metrics.totalCommission).toBe(totalCommission);
    });
  });

  describe('generateEquityCurve', () => {
    it('should generate equity curve', () => {
      const startDate = new Date('2026-01-01');
      const endDate = new Date('2026-01-10');

      const trades = [
        createTrade(100),
        createTrade(-50),
        createTrade(200),
      ];

      const equityCurve = calculator.generateEquityCurve(
        trades,
        initialBalance,
        startDate,
        endDate
      );

      expect(equityCurve.length).toBeGreaterThan(0);
      expect(equityCurve[0].balance).toBe(initialBalance);
      expect(equityCurve[0].equity).toBe(initialBalance);
    });

    it('should track balance changes through trades', () => {
      const startDate = new Date('2026-01-01');
      const endDate = new Date('2026-01-10');

      const trades = [
        createTrade(100),
        createTrade(200),
      ];

      const equityCurve = calculator.generateEquityCurve(
        trades,
        initialBalance,
        startDate,
        endDate
      );

      expect(equityCurve[1].balance).toBe(initialBalance + 100);
      expect(equityCurve[2].balance).toBe(initialBalance + 300);
    });

    it('should calculate drawdown', () => {
      const startDate = new Date('2026-01-01');
      const endDate = new Date('2026-01-10');

      const trades = [
        createTrade(500),
        createTrade(-200),
        createTrade(-100),
      ];

      const equityCurve = calculator.generateEquityCurve(
        trades,
        initialBalance,
        startDate,
        endDate
      );

      const maxEquityPoint = equityCurve.find(
        (p) => p.equity === initialBalance + 500
      );
      expect(maxEquityPoint?.drawdown).toBe(0);

      const drawdownPoint = equityCurve.find(
        (p) => p.equity === initialBalance + 200
      );
      expect(drawdownPoint?.drawdown).toBeGreaterThan(0);
    });

    it('should include start and end points', () => {
      const startDate = new Date('2026-01-01');
      const endDate = new Date('2026-01-10');

      const trades = [createTrade(100)];

      const equityCurve = calculator.generateEquityCurve(
        trades,
        initialBalance,
        startDate,
        endDate
      );

      expect(equityCurve[0].timestamp).toBe(startDate.getTime());
      expect(equityCurve[equityCurve.length - 1].timestamp).toBe(
        endDate.getTime()
      );
    });

    it('should handle empty trades', () => {
      const startDate = new Date('2026-01-01');
      const endDate = new Date('2026-01-10');

      const equityCurve = calculator.generateEquityCurve(
        [],
        initialBalance,
        startDate,
        endDate
      );

      expect(equityCurve.length).toBe(2);
      expect(equityCurve[0].balance).toBe(initialBalance);
      expect(equityCurve[1].balance).toBe(initialBalance);
    });
  });

  describe('max drawdown calculation', () => {
    it('should calculate max drawdown correctly', () => {
      const trades = [
        createTrade(500),
        createTrade(-300),
        createTrade(100),
        createTrade(-200),
      ];

      const startDate = new Date('2026-01-01');
      const endDate = new Date('2026-01-10');

      const equityCurve = calculator.generateEquityCurve(
        trades,
        initialBalance,
        startDate,
        endDate
      );

      const metrics = calculator.calculateMetrics(
        trades,
        equityCurve,
        initialBalance,
        0
      );

      expect(metrics.maxDrawdown).toBeGreaterThan(0);
      expect(metrics.maxDrawdownPercent).toBeGreaterThan(0);
    });
  });

  describe('Sharpe ratio calculation', () => {
    it('should calculate Sharpe ratio', () => {
      const trades = [
        createTrade(100),
        createTrade(150),
        createTrade(-50),
        createTrade(200),
      ];

      const equityCurve: EquityPoint[] = [];
      const metrics = calculator.calculateMetrics(
        trades,
        equityCurve,
        initialBalance,
        0
      );

      expect(typeof metrics.sharpeRatio).toBe('number');
    });

    it('should return 0 for insufficient trades', () => {
      const trades = [createTrade(100)];
      const equityCurve: EquityPoint[] = [];

      const metrics = calculator.calculateMetrics(
        trades,
        equityCurve,
        initialBalance,
        0
      );

      expect(metrics.sharpeRatio).toBe(0);
    });
  });
});
