import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { ConfigLoader, loadConfig } from '../config.loader';
import { defaultConfig } from '../default.config';
import { BotConfig } from '@/core/types';

describe('ConfigLoader', () => {
  let originalEnv: NodeJS.ProcessEnv;

  beforeEach(() => {
    originalEnv = { ...process.env };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  describe('constructor and basic loading', () => {
    it('should load default config when no custom config provided', () => {
      const loader = new ConfigLoader();
      const config = loader.getConfig();

      expect(config.market.tradingPair).toBe(defaultConfig.market.tradingPair);
      expect(config.indicators.rsi.period).toBe(defaultConfig.indicators.rsi.period);
      expect(config.strategy.riskRewardRatio).toBe(defaultConfig.strategy.riskRewardRatio);
    });

    it('should merge custom config with defaults', () => {
      const customConfig: Partial<BotConfig> = {
        market: {
          tradingPair: 'BTCUSD',
          timeframe: '5',
          dataProvider: 'custom',
        },
        strategy: {
          riskRewardRatio: 3.0,
          stopLossPoints: 100,
          minHistogramGrowth: 0.2,
          narrowRangeThreshold: 30,
          maxConsecutiveLosses: 5,
          dailyLossLimit: 1000,
          minATRPercentile: 40,
        },
      };

      const loader = new ConfigLoader(customConfig);
      const config = loader.getConfig();

      expect(config.market.tradingPair).toBe('BTCUSD');
      expect(config.market.timeframe).toBe('5');
      expect(config.strategy.riskRewardRatio).toBe(3.0);
      expect(config.strategy.stopLossPoints).toBe(100);
      expect(config.indicators.rsi.period).toBe(defaultConfig.indicators.rsi.period);
    });

    it('should preserve nested config properties', () => {
      const customConfig: Partial<BotConfig> = {
        indicators: {
          rsi: {
            period: 21,
            overbought: 80,
            oversold: 20,
            maPeriod: 14,
          },
        },
      };

      const loader = new ConfigLoader(customConfig);
      const config = loader.getConfig();

      expect(config.indicators.rsi.period).toBe(21);
      expect(config.indicators.rsi.overbought).toBe(80);
      expect(config.indicators.macd.fastLength).toBe(defaultConfig.indicators.macd.fastLength);
    });
  });

  describe('environment variable overrides', () => {
    it('should load market config from environment variables', () => {
      process.env.TRADING_PAIR = 'ETHUSD';
      process.env.TIMEFRAME = '15';
      process.env.DATA_PROVIDER = 'binance';

      const loader = new ConfigLoader();
      const config = loader.getConfig();

      expect(config.market.tradingPair).toBe('ETHUSD');
      expect(config.market.timeframe).toBe('15');
      expect(config.market.dataProvider).toBe('binance');
    });

    it('should load indicator config from environment variables', () => {
      process.env.RSI_PERIOD = '21';
      process.env.MACD_FAST_LENGTH = '10';
      process.env.MACD_SLOW_LENGTH = '20';
      process.env.MACD_SIGNAL_LENGTH = '5';
      process.env.MA_PERIOD = '100';

      const loader = new ConfigLoader();
      const config = loader.getConfig();

      expect(config.indicators.rsi.period).toBe(21);
      expect(config.indicators.macd.fastLength).toBe(10);
      expect(config.indicators.macd.slowLength).toBe(20);
      expect(config.indicators.macd.signalLength).toBe(5);
      expect(config.indicators.ma.period).toBe(100);
    });

    it('should load strategy config from environment variables', () => {
      process.env.RISK_REWARD_RATIO = '2.5';
      process.env.STOP_LOSS_POINTS = '75';
      process.env.NARROW_RANGE_THRESHOLD = '30';
      process.env.MAX_CONSECUTIVE_LOSSES = '5';
      process.env.DAILY_LOSS_LIMIT = '750';

      const loader = new ConfigLoader();
      const config = loader.getConfig();

      expect(config.strategy.riskRewardRatio).toBe(2.5);
      expect(config.strategy.stopLossPoints).toBe(75);
      expect(config.strategy.narrowRangeThreshold).toBe(30);
      expect(config.strategy.maxConsecutiveLosses).toBe(5);
      expect(config.strategy.dailyLossLimit).toBe(750);
    });

    it('should load risk config from environment variables', () => {
      process.env.ACCOUNT_BALANCE = '50000';
      process.env.RISK_PER_TRADE_PERCENT = '2.0';
      process.env.MAX_POSITION_SIZE = '2.5';

      const loader = new ConfigLoader();
      const config = loader.getConfig();

      expect(config.risk.accountBalance).toBe(50000);
      expect(config.risk.riskPerTradePercent).toBe(2.0);
      expect(config.risk.maxPositionSize).toBe(2.5);
    });

    it('should load realtime config from environment variables', () => {
      process.env.WEBSOCKET_URL = 'wss://custom.websocket.url';
      process.env.BUFFER_MINUTES = '5';

      const loader = new ConfigLoader();
      const config = loader.getConfig();

      expect(config.realtime?.websocketUrl).toBe('wss://custom.websocket.url');
      expect(config.realtime?.bufferMinutes).toBe(5);
    });

    it('should prioritize custom config over environment variables', () => {
      process.env.TRADING_PAIR = 'ETHUSD';
      process.env.RSI_PERIOD = '21';

      const customConfig: Partial<BotConfig> = {
        market: {
          tradingPair: 'BTCUSD',
          timeframe: '5',
          dataProvider: 'custom',
        },
      };

      const loader = new ConfigLoader(customConfig);
      const config = loader.getConfig();

      expect(config.market.tradingPair).toBe('BTCUSD');
      expect(config.indicators.rsi.period).toBe(21);
    });
  });

  describe('validation', () => {
    it('should throw error for invalid RSI period', () => {
      const invalidConfig: Partial<BotConfig> = {
        indicators: {
          rsi: {
            period: 0,
            overbought: 70,
            oversold: 30,
            maPeriod: 9,
          },
        },
      };

      expect(() => new ConfigLoader(invalidConfig)).toThrow(
        'RSI period must be greater than 0'
      );
    });

    it('should throw error when MACD fast >= slow', () => {
      const invalidConfig: Partial<BotConfig> = {
        indicators: {
          macd: {
            fastLength: 26,
            slowLength: 12,
            signalLength: 9,
          },
        },
      };

      expect(() => new ConfigLoader(invalidConfig)).toThrow(
        'MACD fast length must be less than slow length'
      );
    });

    it('should throw error for invalid risk/reward ratio', () => {
      const invalidConfig: Partial<BotConfig> = {
        strategy: {
          riskRewardRatio: 0.5,
          stopLossPoints: 50,
          minHistogramGrowth: 0.1,
          narrowRangeThreshold: 25,
          maxConsecutiveLosses: 3,
          dailyLossLimit: 500,
          minATRPercentile: 30,
        },
      };

      expect(() => new ConfigLoader(invalidConfig)).toThrow(
        'Risk/reward ratio must be at least 1:1'
      );
    });

    it('should throw error for invalid risk per trade percentage', () => {
      const invalidConfig: Partial<BotConfig> = {
        risk: {
          accountBalance: 10000,
          riskPerTradePercent: 150,
          maxPositionSize: 1.0,
          maxDailyLoss: 500,
          maxConsecutiveLosses: 3,
        },
      };

      expect(() => new ConfigLoader(invalidConfig)).toThrow(
        'Risk per trade must be between 0 and 100 percent'
      );
    });

    it('should throw error for zero account balance', () => {
      const invalidConfig: Partial<BotConfig> = {
        risk: {
          accountBalance: 0,
          riskPerTradePercent: 1.0,
          maxPositionSize: 1.0,
          maxDailyLoss: 500,
          maxConsecutiveLosses: 3,
        },
      };

      expect(() => new ConfigLoader(invalidConfig)).toThrow(
        'Account balance must be greater than 0'
      );
    });

    it('should throw error for negative account balance', () => {
      const invalidConfig: Partial<BotConfig> = {
        risk: {
          accountBalance: -1000,
          riskPerTradePercent: 1.0,
          maxPositionSize: 1.0,
          maxDailyLoss: 500,
          maxConsecutiveLosses: 3,
        },
      };

      expect(() => new ConfigLoader(invalidConfig)).toThrow(
        'Account balance must be greater than 0'
      );
    });

    it('should accept valid config without throwing', () => {
      const validConfig: Partial<BotConfig> = {
        market: {
          tradingPair: 'XAUUSD',
          timeframe: '5',
          dataProvider: 'tradingview',
        },
        indicators: {
          rsi: {
            period: 14,
            overbought: 70,
            oversold: 30,
            maPeriod: 9,
          },
          macd: {
            fastLength: 12,
            slowLength: 26,
            signalLength: 9,
          },
        },
        strategy: {
          riskRewardRatio: 2.0,
          stopLossPoints: 50,
          minHistogramGrowth: 0.1,
          narrowRangeThreshold: 25,
          maxConsecutiveLosses: 3,
          dailyLossLimit: 500,
          minATRPercentile: 30,
        },
        risk: {
          accountBalance: 10000,
          riskPerTradePercent: 1.0,
          maxPositionSize: 1.0,
          maxDailyLoss: 500,
          maxConsecutiveLosses: 3,
        },
      };

      expect(() => new ConfigLoader(validConfig)).not.toThrow();
    });
  });

  describe('loadConfig helper function', () => {
    it('should load config using helper function', () => {
      const config = loadConfig();

      expect(config).toBeDefined();
      expect(config.market).toBeDefined();
      expect(config.indicators).toBeDefined();
      expect(config.strategy).toBeDefined();
    });

    it('should load config with custom config using helper', () => {
      const customConfig: Partial<BotConfig> = {
        market: {
          tradingPair: 'GBPUSD',
          timeframe: '1',
          dataProvider: 'test',
        },
      };

      const config = loadConfig(customConfig);

      expect(config.market.tradingPair).toBe('GBPUSD');
      expect(config.market.timeframe).toBe('1');
    });

    it('should respect environment variables with helper function', () => {
      process.env.TRADING_PAIR = 'EURUSD';
      process.env.ACCOUNT_BALANCE = '25000';

      const config = loadConfig();

      expect(config.market.tradingPair).toBe('EURUSD');
      expect(config.risk.accountBalance).toBe(25000);
    });
  });

  describe('config precedence', () => {
    it('should follow precedence: custom > env > defaults', () => {
      process.env.TRADING_PAIR = 'ETHUSD';
      process.env.STOP_LOSS_POINTS = '100';

      const customConfig: Partial<BotConfig> = {
        market: {
          tradingPair: 'BTCUSD',
          timeframe: '5',
          dataProvider: 'custom',
        },
      };

      const loader = new ConfigLoader(customConfig);
      const config = loader.getConfig();

      expect(config.market.tradingPair).toBe('BTCUSD');
      expect(config.strategy.stopLossPoints).toBe(100);
      expect(config.indicators.rsi.period).toBe(defaultConfig.indicators.rsi.period);
    });
  });
});
