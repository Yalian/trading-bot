import { createLogger } from '@/utils/logger';
import { Trade, PerformanceMetrics, EquityPoint } from './types';

export class PerformanceMetricsCalculator {
  private logger = createLogger('PerformanceMetrics');

  calculateMetrics(
    trades: Trade[],
    equityCurve: EquityPoint[],
    initialBalance: number,
    totalCommission: number
  ): PerformanceMetrics {
    if (trades.length === 0) {
      this.logger.warn('No trades to calculate metrics');
      return this.createEmptyMetrics(initialBalance);
    }

    const winningTrades = trades.filter((t) => (t.profitLoss || 0) > 0);
    const losingTrades = trades.filter((t) => (t.profitLoss || 0) < 0);

    const totalProfit = winningTrades.reduce(
      (sum, t) => sum + (t.profitLoss || 0),
      0
    );
    const totalLoss = Math.abs(
      losingTrades.reduce((sum, t) => sum + (t.profitLoss || 0), 0)
    );
    const netProfit = totalProfit - totalLoss;

    const averageWin =
      winningTrades.length > 0
        ? totalProfit / winningTrades.length
        : 0;
    const averageLoss =
      losingTrades.length > 0
        ? totalLoss / losingTrades.length
        : 0;

    const largestWin =
      winningTrades.length > 0
        ? Math.max(...winningTrades.map((t) => t.profitLoss || 0))
        : 0;
    const largestLoss =
      losingTrades.length > 0
        ? Math.min(...losingTrades.map((t) => t.profitLoss || 0))
        : 0;

    const profitFactor = totalLoss > 0 ? totalProfit / totalLoss : totalProfit;

    const expectancy = (
      (winningTrades.length / trades.length) * averageWin -
      (losingTrades.length / trades.length) * averageLoss
    );

    const averageRiskRewardRatio =
      trades.reduce((sum, t) => sum + t.riskRewardRatio, 0) / trades.length;

    const { maxDrawdown, maxDrawdownPercent } = this.calculateMaxDrawdown(
      equityCurve
    );

    const sharpeRatio = this.calculateSharpeRatio(trades);

    const finalBalance = initialBalance + netProfit;

    const metrics: PerformanceMetrics = {
      totalTrades: trades.length,
      winningTrades: winningTrades.length,
      losingTrades: losingTrades.length,
      winRate: (winningTrades.length / trades.length) * 100,
      totalProfit,
      totalLoss,
      netProfit,
      netProfitPercent: (netProfit / initialBalance) * 100,
      averageWin,
      averageLoss,
      largestWin,
      largestLoss,
      profitFactor,
      expectancy,
      averageRiskRewardRatio,
      maxDrawdown,
      maxDrawdownPercent,
      sharpeRatio,
      totalCommission,
      finalBalance,
    };

    this.logger.info('Performance metrics calculated', {
      totalTrades: metrics.totalTrades,
      winRate: metrics.winRate.toFixed(2) + '%',
      netProfit: metrics.netProfit.toFixed(2),
      profitFactor: metrics.profitFactor.toFixed(2),
      expectancy: metrics.expectancy.toFixed(2),
    });

    return metrics;
  }

  private calculateMaxDrawdown(equityCurve: EquityPoint[]): {
    maxDrawdown: number;
    maxDrawdownPercent: number;
  } {
    if (equityCurve.length === 0) {
      return { maxDrawdown: 0, maxDrawdownPercent: 0 };
    }

    let maxEquity = equityCurve[0].equity;
    let maxDrawdown = 0;
    let maxDrawdownPercent = 0;

    for (const point of equityCurve) {
      if (point.equity > maxEquity) {
        maxEquity = point.equity;
      }

      const drawdown = maxEquity - point.equity;
      const drawdownPercent = (drawdown / maxEquity) * 100;

      if (drawdown > maxDrawdown) {
        maxDrawdown = drawdown;
        maxDrawdownPercent = drawdownPercent;
      }
    }

    return { maxDrawdown, maxDrawdownPercent };
  }

  private calculateSharpeRatio(trades: Trade[]): number {
    if (trades.length < 2) {
      return 0;
    }

    const returns = trades.map((t) => t.profitLossPercent || 0);
    const avgReturn = returns.reduce((sum, r) => sum + r, 0) / returns.length;

    const variance =
      returns.reduce((sum, r) => sum + Math.pow(r - avgReturn, 2), 0) /
      returns.length;

    const stdDev = Math.sqrt(variance);

    if (stdDev === 0) {
      return 0;
    }

    const riskFreeRate = 0;
    const sharpeRatio = (avgReturn - riskFreeRate) / stdDev;

    return sharpeRatio * Math.sqrt(252);
  }

  private createEmptyMetrics(initialBalance: number): PerformanceMetrics {
    return {
      totalTrades: 0,
      winningTrades: 0,
      losingTrades: 0,
      winRate: 0,
      totalProfit: 0,
      totalLoss: 0,
      netProfit: 0,
      netProfitPercent: 0,
      averageWin: 0,
      averageLoss: 0,
      largestWin: 0,
      largestLoss: 0,
      profitFactor: 0,
      expectancy: 0,
      averageRiskRewardRatio: 0,
      maxDrawdown: 0,
      maxDrawdownPercent: 0,
      sharpeRatio: 0,
      totalCommission: 0,
      finalBalance: initialBalance,
    };
  }

  generateEquityCurve(
    trades: Trade[],
    initialBalance: number,
    startDate: Date,
    endDate: Date
  ): EquityPoint[] {
    const equityCurve: EquityPoint[] = [];
    let balance = initialBalance;
    let maxEquity = initialBalance;

    equityCurve.push({
      timestamp: startDate.getTime(),
      balance: initialBalance,
      equity: initialBalance,
      drawdown: 0,
      drawdownPercent: 0,
    });

    for (const trade of trades) {
      if (trade.profitLoss !== undefined && trade.exitTime) {
        balance += trade.profitLoss;
        const equity = balance;

        if (equity > maxEquity) {
          maxEquity = equity;
        }

        const drawdown = maxEquity - equity;
        const drawdownPercent = (drawdown / maxEquity) * 100;

        equityCurve.push({
          timestamp: trade.exitTime,
          balance,
          equity,
          drawdown,
          drawdownPercent,
        });
      }
    }

    equityCurve.push({
      timestamp: endDate.getTime(),
      balance,
      equity: balance,
      drawdown: maxEquity - balance,
      drawdownPercent: ((maxEquity - balance) / maxEquity) * 100,
    });

    return equityCurve;
  }
}
