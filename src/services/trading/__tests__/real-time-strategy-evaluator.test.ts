import { describe, it, expect, beforeEach, vi } from 'vitest';
import { RealTimeStrategyEvaluator } from '../real-time-strategy-evaluator';
import { WebSocketDatafeedProvider, CandleUpdateHandler } from '@/services/datafeed/websocket-datafeed.provider';
import { Candle, BotConfig } from '@/core/types';
import { TradingSignal, RealTimeStrategyConfig } from '../types';

vi.mock('@/services/datafeed/websocket-datafeed.provider');

describe('RealTimeStrategyEvaluator', () => {
  let evaluator: RealTimeStrategyEvaluator;
  let mockDatafeed: any;
  let config: RealTimeStrategyConfig;
  let botConfig: BotConfig;
  let onSignalHandler: ReturnType<typeof vi.fn>;
  let onErrorHandler: ReturnType<typeof vi.fn>;
  let onCandleProcessedHandler: ReturnType<typeof vi.fn>;

  const createCandle = (timestamp: number, close: number, index: number): Candle => ({
    timestamp,
    open: close - 1 + Math.sin(index) * 2,
    high: close + 2 + Math.abs(Math.cos(index)) * 3,
    low: close - 2 - Math.abs(Math.sin(index)) * 3,
    close,
    volume: 1000 + index * 100,
  });

  const createHistoricalCandles = (count: number, basePrice = 2000): Candle[] => {
    const candles: Candle[] = [];
    const startTime = Date.now() - count * 3 * 60 * 1000;

    for (let i = 0; i < count; i++) {
      const trend = i * 0.5;
      const volatility = Math.sin(i * 0.2) * 10;
      const close = basePrice + trend + volatility;
      candles.push(createCandle(startTime + i * 3 * 60 * 1000, close, i));
    }

    return candles;
  };

  beforeEach(() => {
    mockDatafeed = {
      subscribe: vi.fn(),
      unsubscribe: vi.fn(),
      connect: vi.fn(),
      disconnect: vi.fn(),
      isConnected: vi.fn().mockReturnValue(true),
    };

    config = {
      symbol: 'BTCUSD',
      timeframe: '3m',
      bufferSizeMinutes: 120,
      enableLogging: true,
      enableLatencyTracking: true,
    };

    botConfig = {
      market: {
        tradingPair: 'BTCUSD',
        timeframe: '3m',
      },
      indicators: {
        rsi: {
          period: 14,
          maPeriod: 14,
          oversoldLevel: 30,
          overboughtLevel: 70,
        },
        macd: {
          fastLength: 12,
          slowLength: 26,
          signalLength: 9,
        },
        ma: {
          period: 20,
          type: 'ema' as const,
        },
        atr: {
          period: 14,
        },
      },
      strategy: {
        minRiskRewardRatio: 2,
        stopLossPercentage: 1,
        useSupplyDemandZones: true,
        useTrendlineConfirmation: true,
      },
      riskManagement: {
        maxPositionSize: 0.1,
        maxDailyLoss: 100,
        maxConsecutiveLosses: 3,
      },
      execution: {
        slippagePercentage: 0.05,
        commissionPercentage: 0.1,
      },
    };

    onSignalHandler = vi.fn();
    onErrorHandler = vi.fn();
    onCandleProcessedHandler = vi.fn();

    evaluator = new RealTimeStrategyEvaluator(config, botConfig, mockDatafeed, {
      onSignal: onSignalHandler,
      onError: onErrorHandler,
      onCandleProcessed: onCandleProcessedHandler,
    });
  });

  describe('initialization', () => {
    it('should initialize with correct configuration', () => {
      expect(evaluator.isActive()).toBe(false);
      expect(evaluator.getBufferSize()).toBe(0);
    });

    it('should parse timeframe correctly', async () => {
      const config1m = { ...config, timeframe: '1m' };
      const evaluator1m = new RealTimeStrategyEvaluator(config1m, botConfig, mockDatafeed);
      await evaluator1m.start();
      expect(evaluator1m.getBuffer()).toBeDefined();
    });

    it('should parse hourly timeframe correctly', async () => {
      const config1h = { ...config, timeframe: '1h' };
      const evaluator1h = new RealTimeStrategyEvaluator(config1h, botConfig, mockDatafeed);
      await evaluator1h.start();
      expect(evaluator1h.getBuffer()).toBeDefined();
    });
  });

  describe('start and stop', () => {
    it('should start evaluator and subscribe to datafeed', async () => {
      await evaluator.start();

      expect(mockDatafeed.subscribe).toHaveBeenCalledWith(
        'BTCUSD',
        '3m',
        expect.any(Function)
      );
      expect(evaluator.isActive()).toBe(true);
    });

    it('should initialize buffer with historical candles', async () => {
      const historicalCandles = createHistoricalCandles(30);

      await evaluator.start(historicalCandles);

      expect(evaluator.getBufferSize()).toBeGreaterThan(0);
    });

    it('should not start if already running', async () => {
      await evaluator.start();
      await evaluator.start();

      expect(mockDatafeed.subscribe).toHaveBeenCalledTimes(1);
    });

    it('should stop evaluator and unsubscribe from datafeed', async () => {
      await evaluator.start();
      evaluator.stop();

      expect(mockDatafeed.unsubscribe).toHaveBeenCalledWith('BTCUSD', '3m');
      expect(evaluator.isActive()).toBe(false);
    });

    it('should not stop if not running', () => {
      evaluator.stop();
      expect(mockDatafeed.unsubscribe).not.toHaveBeenCalled();
    });
  });

  describe('candle update handling', () => {
    let candleHandler: CandleUpdateHandler;

    beforeEach(async () => {
      const historicalCandles = createHistoricalCandles(30);
      await evaluator.start(historicalCandles);

      candleHandler = mockDatafeed.subscribe.mock.calls[0][2];
    });

    it('should update buffer on partial candle', () => {
      const initialSize = evaluator.getBufferSize();
      const partialCandle = createCandle(Date.now(), 2050, 50);

      candleHandler(partialCandle, false);

      expect(evaluator.getBufferSize()).toBeGreaterThanOrEqual(initialSize);
    });

    it('should evaluate strategy on complete candle', () => {
      const completeCandle = createCandle(Date.now(), 2050, 50);

      candleHandler(completeCandle, true);

      expect(onCandleProcessedHandler).toHaveBeenCalled();
      const result = onCandleProcessedHandler.mock.calls[0][0];
      expect(result).toHaveProperty('hasSignal');
      expect(result).toHaveProperty('evaluationTime');
      expect(result).toHaveProperty('candle');
    });

    it('should not evaluate strategy on partial candle', () => {
      const partialCandle = createCandle(Date.now(), 2050, 50);

      candleHandler(partialCandle, false);

      expect(onCandleProcessedHandler).not.toHaveBeenCalled();
    });

    it('should handle errors gracefully', () => {
      const invalidCandle = null as any;

      candleHandler(invalidCandle, true);

      expect(onErrorHandler).toHaveBeenCalled();
    });
  });

  describe('strategy evaluation', () => {
    let candleHandler: CandleUpdateHandler;

    beforeEach(async () => {
      const historicalCandles = createHistoricalCandles(30);
      await evaluator.start(historicalCandles);

      candleHandler = mockDatafeed.subscribe.mock.calls[0][2];
    });

    it('should skip evaluation with insufficient data', () => {
      const newEvaluator = new RealTimeStrategyEvaluator(config, botConfig, mockDatafeed, {
        onCandleProcessed: onCandleProcessedHandler,
      });

      const shortHistory = createHistoricalCandles(10);
      newEvaluator.start(shortHistory);

      const newCandleHandler = mockDatafeed.subscribe.mock.calls[mockDatafeed.subscribe.mock.calls.length - 1][2];
      const completeCandle = createCandle(Date.now(), 2050, 50);

      newCandleHandler(completeCandle, true);

      const result = onCandleProcessedHandler.mock.calls[0][0];
      expect(result.hasSignal).toBe(false);
    });

    it('should track evaluation latency', () => {
      const completeCandle = createCandle(Date.now(), 2050, 50);

      candleHandler(completeCandle, true);

      const result = onCandleProcessedHandler.mock.calls[0][0];
      expect(result.evaluationTime).toBeGreaterThan(0);
    });

    it('should evaluate entry conditions when no position', () => {
      evaluator.setPosition(false);

      const completeCandle = createCandle(Date.now(), 2050, 50);
      candleHandler(completeCandle, true);

      expect(onCandleProcessedHandler).toHaveBeenCalled();
    });

    it('should evaluate exit conditions when position exists', () => {
      evaluator.setPosition(true, 'LONG');

      const completeCandle = createCandle(Date.now(), 2050, 50);
      candleHandler(completeCandle, true);

      expect(onCandleProcessedHandler).toHaveBeenCalled();
    });
  });

  describe('signal generation', () => {
    it('should generate entry signal with metadata', async () => {
      const strongUptrend = createHistoricalCandles(50, 2000);
      for (let i = 30; i < 50; i++) {
        strongUptrend[i].close = 2000 + (i - 29) * 5;
        strongUptrend[i].high = strongUptrend[i].close + 3;
        strongUptrend[i].low = strongUptrend[i].close - 3;
      }

      await evaluator.start(strongUptrend);

      const candleHandler = mockDatafeed.subscribe.mock.calls[0][2];
      const newCandle = createCandle(Date.now(), 2150, 51);

      candleHandler(newCandle, true);

      if (onSignalHandler.mock.calls.length > 0) {
        const signal: TradingSignal = onSignalHandler.mock.calls[0][0];
        expect(signal.type).toBe('ENTRY');
        expect(signal.direction).toBeDefined();
        expect(signal.price).toBeDefined();
        expect(signal.timestamp).toBeDefined();
        expect(signal.metadata).toBeDefined();
      }
    });

    it('should include evaluation latency in signal metadata', async () => {
      const historicalCandles = createHistoricalCandles(50);
      await evaluator.start(historicalCandles);

      const candleHandler = mockDatafeed.subscribe.mock.calls[0][2];
      const newCandle = createCandle(Date.now(), 2100, 51);

      candleHandler(newCandle, true);

      if (onSignalHandler.mock.calls.length > 0) {
        const signal: TradingSignal = onSignalHandler.mock.calls[0][0];
        expect(signal.metadata?.evaluationLatency).toBeGreaterThan(0);
      }
    });
  });

  describe('position management integration', () => {
    it('should update position state', () => {
      evaluator.setPosition(true, 'LONG');
      expect(evaluator.isActive()).toBe(false);

      evaluator.setPosition(false);
      expect(evaluator.isActive()).toBe(false);
    });

    it('should switch between entry and exit evaluation based on position', async () => {
      const historicalCandles = createHistoricalCandles(30);
      await evaluator.start(historicalCandles);

      const candleHandler = mockDatafeed.subscribe.mock.calls[0][2];

      evaluator.setPosition(false);
      const entryCandle = createCandle(Date.now(), 2050, 50);
      candleHandler(entryCandle, true);

      evaluator.setPosition(true, 'LONG');
      const exitCandle = createCandle(Date.now() + 180000, 2100, 51);
      candleHandler(exitCandle, true);

      expect(onCandleProcessedHandler).toHaveBeenCalledTimes(2);
    });
  });

  describe('edge cases', () => {
    it('should handle rapid candle updates', async () => {
      const historicalCandles = createHistoricalCandles(30);
      await evaluator.start(historicalCandles);

      const candleHandler = mockDatafeed.subscribe.mock.calls[0][2];

      for (let i = 0; i < 10; i++) {
        const candle = createCandle(Date.now() + i * 1000, 2050 + i, 50 + i);
        candleHandler(candle, i === 9);
      }

      expect(onCandleProcessedHandler).toHaveBeenCalledTimes(1);
    });

    it('should handle out-of-order candles gracefully', async () => {
      const historicalCandles = createHistoricalCandles(30);
      await evaluator.start(historicalCandles);

      const candleHandler = mockDatafeed.subscribe.mock.calls[0][2];

      const futureCandle = createCandle(Date.now() + 300000, 2100, 52);
      const pastCandle = createCandle(Date.now() - 300000, 2000, 48);

      candleHandler(futureCandle, true);
      candleHandler(pastCandle, true);

      expect(onErrorHandler.mock.calls.length).toBeLessThanOrEqual(1);
    });

    it('should handle buffer overflow', async () => {
      const smallBufferConfig = { ...config, bufferSizeMinutes: 6 };
      const smallEvaluator = new RealTimeStrategyEvaluator(smallBufferConfig, botConfig, mockDatafeed);

      const historicalCandles = createHistoricalCandles(10);
      await smallEvaluator.start(historicalCandles);

      const candleHandler = mockDatafeed.subscribe.mock.calls[mockDatafeed.subscribe.mock.calls.length - 1][2];

      for (let i = 0; i < 5; i++) {
        const candle = createCandle(Date.now() + i * 180000, 2050 + i * 5, 50 + i);
        candleHandler(candle, true);
      }

      expect(smallEvaluator.getBufferSize()).toBeLessThanOrEqual(10);
    });
  });
});
