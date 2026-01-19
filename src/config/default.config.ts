import { BotConfig } from '@/core/types';

export const defaultConfig: BotConfig = {
  market: {
    tradingPair: 'XAUUSD',
    timeframe: '3',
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
    ma: {
      period: 50,
      type: 'EMA',
    },
    atr: {
      period: 14,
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
    minCriteriaRequired: 5, // Best tested: 5 of 7 criteria (71% threshold) - Win rate: 9.52%
    // mandatoryCriteria: ['spaceToTarget'], // Disabled - spaceToTarget is the bottleneck
    // minOptionalCriteria: 4,
  },
  risk: {
    accountBalance: 10000,
    riskPerTradePercent: 1.0,
    maxPositionSize: 1.0,
    maxDailyLoss: 500,
    maxConsecutiveLosses: 3,
  },
  backtesting: {
    startDate: new Date(Date.now() - 14 * 24 * 60 * 60 * 1000),
    endDate: new Date(),
    initialBalance: 10000,
    slippage: 1,
    commission: 5,
  },
  realtime: {
    bufferMinutes: 2,
    websocketUrl: 'wss://data.tradingview.com',
    reconnectAttempts: 5,
    reconnectDelay: 5000,
  },
};
