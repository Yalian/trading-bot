import { TradeDirection } from './market';

export interface SupplyDemandZone {
  top: number;
  bottom: number;
  strength: number;
  touches: number;
  timestamp: number;
  isValid: boolean;
}

export interface Trendline {
  slope: number;
  intercept: number;
  points: { timestamp: number; price: number }[];
  isValid: boolean;
  direction: 'ascending' | 'descending';
  breakoutConfirmation?: {
    timestamp: number;
    price: number;
    candleIndex: number;
  };
}

export interface EntrySignal {
  timestamp: number;
  direction: TradeDirection;
  price: number;
  stopLoss: number;
  takeProfit: number;
  riskRewardRatio: number;
  confidence: number;
  criteriaDetails: CriteriaValidation;
}

export interface ExitSignal {
  timestamp: number;
  price: number;
  reason: ExitReason;
}

export enum ExitReason {
  TAKE_PROFIT = 'TAKE_PROFIT',
  STOP_LOSS = 'STOP_LOSS',
  MACD_CROSSOVER = 'MACD_CROSSOVER',
  MANUAL = 'MANUAL',
}

export interface CriteriaValidation {
  macdDirection: boolean;
  priceVsMA: boolean;
  rsiTriangle: boolean;
  rsiSlope: boolean;
  trendlineBreakout: boolean;
  macdHistogramGrowth: boolean;
  spaceToTarget: boolean;
}

export interface StrategyConfig {
  riskRewardRatio: number;
  stopLossPoints: number;
  minHistogramGrowth: number;
  narrowRangeThreshold: number;
  maxConsecutiveLosses: number;
  dailyLossLimit: number;
  minATRPercentile: number;
  minCriteriaRequired: number; // Number of criteria that must be met (out of 7 total)
  mandatoryCriteria?: string[]; // Criteria that MUST always be met (e.g., ['spaceToTarget', 'trendlineBreakout'])
  minOptionalCriteria?: number; // Min number of non-mandatory criteria required
}
