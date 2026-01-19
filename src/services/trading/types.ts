import { Candle } from '@/core/types';

export type SignalType = 'ENTRY' | 'EXIT' | 'STOP_LOSS' | 'TAKE_PROFIT';
export type SignalDirection = 'LONG' | 'SHORT';

export interface TradingSignal {
  type: SignalType;
  direction?: SignalDirection;
  timestamp: number;
  price: number;
  reason: string;
  metadata?: {
    stopLoss?: number;
    takeProfit?: number;
    riskRewardRatio?: number;
    evaluationLatency?: number;
  };
}

export interface StrategyEvaluationResult {
  hasSignal: boolean;
  signal?: TradingSignal;
  evaluationTime: number;
  candle: Candle;
}

export interface RealTimeStrategyConfig {
  symbol: string;
  timeframe: string;
  bufferSizeMinutes: number;
  enableLogging: boolean;
  enableLatencyTracking: boolean;
}

export interface StrategyEvaluatorEventHandlers {
  onSignal?: (signal: TradingSignal) => void;
  onError?: (error: Error) => void;
  onCandleProcessed?: (result: StrategyEvaluationResult) => void;
}
