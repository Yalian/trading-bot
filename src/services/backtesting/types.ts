import { TradeDirection } from '@/core/types';

export interface BacktestConfig {
  initialBalance: number;
  slippage: number;
  commission: number;
}

export interface Trade {
  id: string;
  timestamp: number;
  direction: TradeDirection;
  entryPrice: number;
  exitPrice?: number;
  stopLoss: number;
  takeProfit: number;
  size: number;
  entryTime: number;
  exitTime?: number;
  exitReason?: string;
  profitLoss?: number;
  profitLossPercent?: number;
  riskRewardRatio: number;
  duration?: number;
}

export interface Position {
  trade: Trade;
  isOpen: boolean;
  currentPrice: number;
  unrealizedPL: number;
  unrealizedPLPercent: number;
}

export interface PerformanceMetrics {
  totalTrades: number;
  winningTrades: number;
  losingTrades: number;
  winRate: number;
  totalProfit: number;
  totalLoss: number;
  netProfit: number;
  netProfitPercent: number;
  averageWin: number;
  averageLoss: number;
  largestWin: number;
  largestLoss: number;
  profitFactor: number;
  expectancy: number;
  averageRiskRewardRatio: number;
  maxDrawdown: number;
  maxDrawdownPercent: number;
  sharpeRatio: number;
  totalCommission: number;
  finalBalance: number;
}

export interface EquityPoint {
  timestamp: number;
  balance: number;
  equity: number;
  drawdown: number;
  drawdownPercent: number;
}

export interface BacktestResult {
  trades: Trade[];
  metrics: PerformanceMetrics;
  equityCurve: EquityPoint[];
  startDate: Date;
  endDate: Date;
  duration: number;
  initialBalance: number;
  finalBalance: number;
}
