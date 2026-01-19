import { Candle, BotConfig, EntrySignal, ExitSignal } from '@/core/types';
import { StrategyEngine } from '@/core/strategy/strategy.engine';
import { createLogger } from '@/utils/logger';
import { PositionManager } from './position-manager';
import { PerformanceMetricsCalculator } from './performance-metrics';
import { BacktestConfig, BacktestResult, Trade, EquityPoint } from './types';

export class BacktestingService {
  private logger = createLogger('BacktestingService');
  private positionManager: PositionManager;
  private metricsCalculator: PerformanceMetricsCalculator;
  private strategyEngine: StrategyEngine;
  private totalCommission = 0;

  constructor(
    private config: BotConfig,
    private backtestConfig: BacktestConfig
  ) {
    this.positionManager = new PositionManager(
      backtestConfig,
      backtestConfig.initialBalance
    );
    this.metricsCalculator = new PerformanceMetricsCalculator();
    this.strategyEngine = new StrategyEngine(config);
  }

  async runBacktest(
    candles: Candle[],
    startDate: Date,
    endDate: Date
  ): Promise<BacktestResult> {
    this.logger.info('Starting backtest', {
      startDate: startDate.toISOString(),
      endDate: endDate.toISOString(),
      candleCount: candles.length,
      initialBalance: this.backtestConfig.initialBalance,
    });

    this.reset();

    const startTime = Date.now();

    for (let i = 0; i < candles.length; i++) {
      const currentCandle = candles[i];
      const historicalCandles = candles.slice(0, i + 1);

      this.processCandle(currentCandle, historicalCandles);

      if ((i + 1) % 100 === 0) {
        this.logger.debug('Backtest progress', {
          processedCandles: i + 1,
          totalCandles: candles.length,
          progress: ((i + 1) / candles.length * 100).toFixed(1) + '%',
          currentBalance: this.positionManager.getBalance().toFixed(2),
        });
      }
    }

    if (this.positionManager.hasOpenPosition()) {
      const lastCandle = candles[candles.length - 1];
      this.positionManager.closePosition(
        lastCandle.close,
        lastCandle.timestamp,
        'Backtest End'
      );
    }

    const duration = Date.now() - startTime;
    const trades = this.positionManager.getTrades();
    const equityCurve = this.metricsCalculator.generateEquityCurve(
      trades,
      this.backtestConfig.initialBalance,
      startDate,
      endDate
    );

    const metrics = this.metricsCalculator.calculateMetrics(
      trades,
      equityCurve,
      this.backtestConfig.initialBalance,
      this.totalCommission
    );

    const result: BacktestResult = {
      trades,
      metrics,
      equityCurve,
      startDate,
      endDate,
      duration,
      initialBalance: this.backtestConfig.initialBalance,
      finalBalance: this.positionManager.getBalance(),
    };

    this.logger.info('Backtest completed', {
      duration: `${duration}ms`,
      totalTrades: trades.length,
      winRate: metrics.winRate.toFixed(2) + '%',
      netProfit: metrics.netProfit.toFixed(2),
      finalBalance: result.finalBalance.toFixed(2),
    });

    return result;
  }

  private processCandle(currentCandle: Candle, historicalCandles: Candle[]): void {
    if (this.positionManager.hasOpenPosition()) {
      this.updateExistingPosition(currentCandle, historicalCandles);
    } else {
      this.evaluateEntrySignal(currentCandle, historicalCandles);
    }
  }

  private updateExistingPosition(
    currentCandle: Candle,
    historicalCandles: Candle[]
  ): void {
    this.positionManager.updatePosition(currentCandle.close);

    const stopLossHit = this.positionManager.checkStopLoss(
      currentCandle.low,
      currentCandle.timestamp
    );

    if (stopLossHit) {
      this.totalCommission += this.backtestConfig.commission;
      return;
    }

    const takeProfitHit = this.positionManager.checkTakeProfit(
      currentCandle.high,
      currentCandle.timestamp
    );

    if (takeProfitHit) {
      this.totalCommission += this.backtestConfig.commission;
      return;
    }

    const position = this.positionManager.getCurrentPosition();
    if (!position) return;

    const exitSignal = this.strategyEngine.evaluateExit(
      historicalCandles,
      position.trade.direction === 'LONG' ? 'long' : 'short'
    );

    if (exitSignal) {
      this.logger.debug('Exit signal detected', {
        reason: exitSignal.reason,
        price: exitSignal.price.toFixed(2),
      });

      this.positionManager.closePosition(
        currentCandle.close,
        currentCandle.timestamp,
        exitSignal.reason
      );

      this.totalCommission += this.backtestConfig.commission;
    }
  }

  private evaluateEntrySignal(
    currentCandle: Candle,
    historicalCandles: Candle[]
  ): void {
    const entrySignal = this.strategyEngine.evaluateEntry(historicalCandles);

    if (!entrySignal) {
      return;
    }

    this.logger.debug('Entry signal detected', {
      direction: entrySignal.direction,
      price: entrySignal.price.toFixed(2),
      confidence: entrySignal.confidence,
    });

    const size = this.calculatePositionSize(
      entrySignal.price,
      entrySignal.stopLoss
    );

    this.positionManager.openPosition(
      entrySignal.direction,
      currentCandle.close,
      entrySignal.stopLoss,
      entrySignal.takeProfit,
      size,
      currentCandle.timestamp,
      entrySignal.riskRewardRatio
    );

    this.totalCommission += this.backtestConfig.commission;
  }

  private calculatePositionSize(entryPrice: number, stopLoss: number): number {
    const balance = this.positionManager.getBalance();
    const riskAmount = balance * (this.config.risk.riskPerTradePercent / 100);
    const riskPerUnit = Math.abs(entryPrice - stopLoss);

    if (riskPerUnit === 0) {
      return this.config.risk.maxPositionSize;
    }

    const calculatedSize = riskAmount / riskPerUnit;
    return Math.min(calculatedSize, this.config.risk.maxPositionSize);
  }

  private reset(): void {
    this.positionManager.reset(this.backtestConfig.initialBalance);
    this.totalCommission = 0;
  }

  getPositionManager(): PositionManager {
    return this.positionManager;
  }
}
