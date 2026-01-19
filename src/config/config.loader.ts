import { BotConfig } from '@/core/types';
import { defaultConfig } from './default.config';

export class ConfigLoader {
  private config: BotConfig;

  constructor(customConfig?: Partial<BotConfig>) {
    const envConfig = this.loadFromEnvironment();
    this.config = this.mergeConfigs(defaultConfig, envConfig, customConfig);
    this.validateConfig();
  }

  getConfig(): BotConfig {
    return this.config;
  }

  private loadFromEnvironment(): Partial<BotConfig> {
    const env = process.env;
    const config: Partial<BotConfig> = {};

    if (env.TRADING_PAIR) {
      config.market = { ...config.market, tradingPair: env.TRADING_PAIR };
    }

    if (env.TIMEFRAME) {
      config.market = { ...config.market, timeframe: env.TIMEFRAME };
    }

    if (env.DATA_PROVIDER) {
      config.market = { ...config.market, dataProvider: env.DATA_PROVIDER };
    }

    if (env.RSI_PERIOD) {
      config.indicators = {
        ...config.indicators,
        rsi: { ...config.indicators?.rsi, period: parseInt(env.RSI_PERIOD, 10) },
      };
    }

    if (env.MACD_FAST_LENGTH) {
      config.indicators = {
        ...config.indicators,
        macd: {
          ...config.indicators?.macd,
          fastLength: parseInt(env.MACD_FAST_LENGTH, 10),
        },
      };
    }

    if (env.MACD_SLOW_LENGTH) {
      config.indicators = {
        ...config.indicators,
        macd: {
          ...config.indicators?.macd,
          slowLength: parseInt(env.MACD_SLOW_LENGTH, 10),
        },
      };
    }

    if (env.MACD_SIGNAL_LENGTH) {
      config.indicators = {
        ...config.indicators,
        macd: {
          ...config.indicators?.macd,
          signalLength: parseInt(env.MACD_SIGNAL_LENGTH, 10),
        },
      };
    }

    if (env.MA_PERIOD) {
      config.indicators = {
        ...config.indicators,
        ma: { ...config.indicators?.ma, period: parseInt(env.MA_PERIOD, 10) },
      };
    }

    if (env.RISK_REWARD_RATIO) {
      config.strategy = {
        ...config.strategy,
        riskRewardRatio: parseFloat(env.RISK_REWARD_RATIO),
      };
    }

    if (env.STOP_LOSS_POINTS) {
      config.strategy = {
        ...config.strategy,
        stopLossPoints: parseInt(env.STOP_LOSS_POINTS, 10),
      };
    }

    if (env.NARROW_RANGE_THRESHOLD) {
      config.strategy = {
        ...config.strategy,
        narrowRangeThreshold: parseInt(env.NARROW_RANGE_THRESHOLD, 10),
      };
    }

    if (env.MAX_CONSECUTIVE_LOSSES) {
      config.strategy = {
        ...config.strategy,
        maxConsecutiveLosses: parseInt(env.MAX_CONSECUTIVE_LOSSES, 10),
      };
    }

    if (env.DAILY_LOSS_LIMIT) {
      config.strategy = {
        ...config.strategy,
        dailyLossLimit: parseFloat(env.DAILY_LOSS_LIMIT),
      };
    }

    if (env.ACCOUNT_BALANCE) {
      config.risk = {
        ...config.risk,
        accountBalance: parseFloat(env.ACCOUNT_BALANCE),
      };
    }

    if (env.RISK_PER_TRADE_PERCENT) {
      config.risk = {
        ...config.risk,
        riskPerTradePercent: parseFloat(env.RISK_PER_TRADE_PERCENT),
      };
    }

    if (env.MAX_POSITION_SIZE) {
      config.risk = {
        ...config.risk,
        maxPositionSize: parseFloat(env.MAX_POSITION_SIZE),
      };
    }

    if (env.WEBSOCKET_URL) {
      config.realtime = {
        ...config.realtime,
        websocketUrl: env.WEBSOCKET_URL,
      };
    }

    if (env.BUFFER_MINUTES) {
      config.realtime = {
        ...config.realtime,
        bufferMinutes: parseInt(env.BUFFER_MINUTES, 10),
      };
    }

    return config;
  }

  private mergeConfigs(
    base: BotConfig,
    ...partials: (Partial<BotConfig> | undefined)[]
  ): BotConfig {
    let result = { ...base };

    for (const partial of partials) {
      if (!partial) continue;

      result = {
        ...result,
        ...partial,
        market: { ...result.market, ...partial.market },
        indicators: {
          ...result.indicators,
          ...partial.indicators,
          rsi: { ...result.indicators.rsi, ...partial.indicators?.rsi },
          macd: { ...result.indicators.macd, ...partial.indicators?.macd },
          ma: { ...result.indicators.ma, ...partial.indicators?.ma },
          atr: { ...result.indicators.atr, ...partial.indicators?.atr },
        },
        strategy: { ...result.strategy, ...partial.strategy },
        risk: { ...result.risk, ...partial.risk },
        backtesting: partial.backtesting
          ? { ...result.backtesting!, ...partial.backtesting }
          : result.backtesting,
        realtime: partial.realtime
          ? { ...result.realtime!, ...partial.realtime }
          : result.realtime,
      };
    }

    return result;
  }

  private validateConfig(): void {
    const { indicators, strategy, risk } = this.config;

    if (indicators.rsi.period < 1) {
      throw new Error('RSI period must be greater than 0');
    }

    if (
      indicators.macd.fastLength >= indicators.macd.slowLength
    ) {
      throw new Error(
        'MACD fast length must be less than slow length'
      );
    }

    if (strategy.riskRewardRatio < 1) {
      throw new Error(
        'Risk/reward ratio must be at least 1:1'
      );
    }

    if (risk.riskPerTradePercent <= 0 || risk.riskPerTradePercent > 100) {
      throw new Error(
        'Risk per trade must be between 0 and 100 percent'
      );
    }

    if (risk.accountBalance <= 0) {
      throw new Error('Account balance must be greater than 0');
    }
  }
}

export function loadConfig(customConfig?: Partial<BotConfig>): BotConfig {
  const loader = new ConfigLoader(customConfig);
  return loader.getConfig();
}
