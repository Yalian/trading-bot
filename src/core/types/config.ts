import { IndicatorConfig } from './indicators';
import { StrategyConfig } from './strategy';

export interface BotConfig {
  market: MarketConfig;
  indicators: IndicatorConfig;
  strategy: StrategyConfig;
  risk: RiskConfig;
  backtesting?: BacktestingConfig;
  realtime?: RealtimeConfig;
}

export interface MarketConfig {
  tradingPair: string;
  timeframe: string;
  dataProvider: 'tradingview' | 'custom';
}

export interface RiskConfig {
  accountBalance: number;
  riskPerTradePercent: number;
  maxPositionSize: number;
  maxDailyLoss: number;
  maxConsecutiveLosses: number;
}

export interface BacktestingConfig {
  startDate: Date;
  endDate: Date;
  initialBalance: number;
  slippage: number;
  commission: number;
}

export interface RealtimeConfig {
  bufferMinutes: number;
  websocketUrl: string;
  reconnectAttempts: number;
  reconnectDelay: number;
}

export interface DataFeedConfig {
  apiKey?: string;
  apiSecret?: string;
  baseUrl: string;
  timeout: number;
  retryAttempts: number;
}
