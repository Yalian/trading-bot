import { Candle, BotConfig } from '@/core/types';
import { StrategyEngine } from '@/core/strategy/strategy.engine';
import { WebSocketDatafeedProvider, CandleUpdateHandler } from '@/services/datafeed/websocket-datafeed.provider';
import { RollingBuffer } from '@/services/datafeed/rolling-buffer';
import { createLogger } from '@/utils/logger';
import {
  TradingSignal,
  StrategyEvaluationResult,
  RealTimeStrategyConfig,
  StrategyEvaluatorEventHandlers,
  SignalType,
  SignalDirection,
} from './types';

export class RealTimeStrategyEvaluator {
  private logger = createLogger('RealTimeStrategyEvaluator');
  private buffer: RollingBuffer;
  private strategyEngine: StrategyEngine;
  private eventHandlers: StrategyEvaluatorEventHandlers;
  private isRunning = false;
  private hasPosition = false;
  private currentPositionDirection?: SignalDirection;

  constructor(
    private config: RealTimeStrategyConfig,
    private botConfig: BotConfig,
    private datafeed: WebSocketDatafeedProvider,
    eventHandlers: StrategyEvaluatorEventHandlers = {}
  ) {
    this.buffer = new RollingBuffer(config.bufferSizeMinutes, this.parseTimeframe(config.timeframe));
    this.strategyEngine = new StrategyEngine(botConfig);
    this.eventHandlers = eventHandlers;

    this.logger.info('RealTimeStrategyEvaluator initialized', {
      symbol: config.symbol,
      timeframe: config.timeframe,
      bufferSizeMinutes: config.bufferSizeMinutes,
    });
  }

  async start(historicalCandles?: Candle[]): Promise<void> {
    if (this.isRunning) {
      this.logger.warn('Strategy evaluator already running');
      return;
    }

    this.logger.info('Starting real-time strategy evaluator');

    if (historicalCandles && historicalCandles.length > 0) {
      this.buffer.initialize(historicalCandles);
      this.logger.info('Buffer initialized with historical data', {
        candleCount: historicalCandles.length,
      });
    }

    const candleHandler: CandleUpdateHandler = (candle: Candle, isComplete: boolean) => {
      this.handleCandleUpdate(candle, isComplete);
    };

    this.datafeed.subscribe(this.config.symbol, this.config.timeframe, candleHandler);

    this.isRunning = true;
    this.logger.info('Real-time strategy evaluator started');
  }

  stop(): void {
    if (!this.isRunning) {
      this.logger.warn('Strategy evaluator not running');
      return;
    }

    this.datafeed.unsubscribe(this.config.symbol, this.config.timeframe);
    this.isRunning = false;
    this.logger.info('Real-time strategy evaluator stopped');
  }

  isActive(): boolean {
    return this.isRunning;
  }

  getBuffer(): Candle[] {
    return this.buffer.getBuffer();
  }

  getBufferSize(): number {
    return this.buffer.getSize();
  }

  setPosition(hasPosition: boolean, direction?: SignalDirection): void {
    this.hasPosition = hasPosition;
    this.currentPositionDirection = direction;
    this.logger.info('Position state updated', { hasPosition, direction });
  }

  private handleCandleUpdate(candle: Candle, isComplete: boolean): void {
    try {
      this.buffer.update(candle);

      if (isComplete) {
        this.logger.debug('Complete candle received, evaluating strategy', {
          timestamp: candle.timestamp,
          close: candle.close.toFixed(2),
        });

        const result = this.evaluateStrategy(candle);

        if (this.config.enableLogging) {
          this.logger.debug('Strategy evaluation complete', {
            hasSignal: result.hasSignal,
            evaluationTime: `${result.evaluationTime.toFixed(2)}ms`,
          });
        }

        if (this.eventHandlers.onCandleProcessed) {
          this.eventHandlers.onCandleProcessed(result);
        }

        if (result.hasSignal && result.signal && this.eventHandlers.onSignal) {
          this.eventHandlers.onSignal(result.signal);
        }
      } else {
        this.logger.debug('Partial candle update received', {
          timestamp: candle.timestamp,
          close: candle.close.toFixed(2),
        });
      }
    } catch (error) {
      this.logger.error('Error handling candle update', error);
      if (this.eventHandlers.onError) {
        this.eventHandlers.onError(error as Error);
      }
    }
  }

  private evaluateStrategy(candle: Candle): StrategyEvaluationResult {
    const startTime = performance.now();

    const candles = this.buffer.getBuffer();

    if (!this.buffer.hasMinimumData(26)) {
      this.logger.warn('Insufficient data for strategy evaluation', {
        currentSize: this.buffer.getSize(),
        requiredSize: 26,
      });
      return {
        hasSignal: false,
        evaluationTime: performance.now() - startTime,
        candle,
      };
    }

    if (this.hasPosition) {
      const exitSignal = this.evaluateExitConditions(candles);
      const evaluationTime = performance.now() - startTime;

      if (exitSignal) {
        exitSignal.metadata = {
          ...exitSignal.metadata,
          evaluationLatency: evaluationTime,
        };
      }

      return {
        hasSignal: !!exitSignal,
        signal: exitSignal,
        evaluationTime,
        candle,
      };
    } else {
      const entrySignal = this.evaluateEntryConditions(candles);
      const evaluationTime = performance.now() - startTime;

      if (entrySignal) {
        entrySignal.metadata = {
          ...entrySignal.metadata,
          evaluationLatency: evaluationTime,
        };
      }

      return {
        hasSignal: !!entrySignal,
        signal: entrySignal,
        evaluationTime,
        candle,
      };
    }
  }

  private evaluateEntryConditions(candles: Candle[]): TradingSignal | null {
    const entrySignal = this.strategyEngine.evaluateEntry(candles);

    if (!entrySignal) {
      return null;
    }

    this.logger.info('Entry signal generated', {
      direction: entrySignal.direction,
      riskRewardRatio: entrySignal.riskRewardRatio.toFixed(2),
      confidence: entrySignal.confidence,
    });

    return {
      type: 'ENTRY',
      direction: entrySignal.direction === 'LONG' ? 'LONG' : 'SHORT',
      timestamp: entrySignal.timestamp,
      price: entrySignal.price,
      reason: `All 7 entry criteria met for ${entrySignal.direction}`,
      metadata: {
        stopLoss: entrySignal.stopLoss,
        takeProfit: entrySignal.takeProfit,
        riskRewardRatio: entrySignal.riskRewardRatio,
      },
    };
  }

  private evaluateExitConditions(candles: Candle[]): TradingSignal | null {
    if (!this.currentPositionDirection) {
      return null;
    }

    const direction = this.currentPositionDirection === 'LONG' ? 'long' : 'short';
    const exitSignal = this.strategyEngine.evaluateExit(candles, direction);

    if (!exitSignal) {
      return null;
    }

    this.logger.info('EXIT signal generated', {
      direction: this.currentPositionDirection,
      reason: exitSignal.reason,
    });

    let signalType: SignalType = 'EXIT';
    if (exitSignal.reason === 'STOP_LOSS') {
      signalType = 'STOP_LOSS';
    } else if (exitSignal.reason === 'TAKE_PROFIT') {
      signalType = 'TAKE_PROFIT';
    }

    return {
      type: signalType,
      direction: this.currentPositionDirection,
      timestamp: exitSignal.timestamp,
      price: exitSignal.price,
      reason: exitSignal.reason,
    };
  }

  private parseTimeframe(timeframe: string): number {
    const match = timeframe.match(/^(\d+)([mhd])$/);
    if (!match) {
      throw new Error(`Invalid timeframe format: ${timeframe}`);
    }

    const value = parseInt(match[1], 10);
    const unit = match[2];

    switch (unit) {
      case 'm':
        return value;
      case 'h':
        return value * 60;
      case 'd':
        return value * 60 * 24;
      default:
        throw new Error(`Unsupported timeframe unit: ${unit}`);
    }
  }
}
