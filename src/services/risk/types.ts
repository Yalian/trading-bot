import { SignalDirection } from '@/services/trading/types';

export interface RiskManagementConfig {
  accountRiskPercentage: number; // Percentage of account to risk per trade (e.g., 1.0 for 1%)
  maxPositionSizePercent: number; // Maximum position size as % of account (e.g., 10.0 for 10%)
  dailyLossLimitPercent: number; // Daily loss limit as % of account (e.g., 5.0 for 5%)
  maxConsecutiveLosses: number; // Max consecutive losses before blocking direction
  enableEmergencyStop: boolean; // Enable emergency stop functionality
  enablePauseResume: boolean; // Enable pause/resume functionality
}

export interface PositionSizeCalculation {
  size: number; // Calculated position size
  riskAmount: number; // Dollar amount at risk
  maxPositionSize: number; // Maximum allowed position size
  withinLimits: boolean; // Whether calculated size is within limits
  reason?: string; // Reason if not within limits
}

export interface RiskState {
  isEmergencyStopped: boolean; // Emergency stop active
  isPaused: boolean; // Trading paused
  dailyLoss: number; // Current daily loss amount
  dailyLossPercent: number; // Current daily loss as % of account
  consecutiveLosses: {
    LONG: number; // Consecutive losses in LONG direction
    SHORT: number; // Consecutive losses in SHORT direction
  };
  lastResetDate: string; // Date of last daily reset (YYYY-MM-DD)
  totalTrades: number; // Total trades today
  winningTrades: number; // Winning trades today
  losingTrades: number; // Losing trades today
}

export interface TradeResult {
  direction: SignalDirection;
  profit: number; // Realized profit (negative for loss)
  timestamp: number;
}

export interface RiskCheckResult {
  allowed: boolean; // Whether trade is allowed
  reason?: string; // Reason if not allowed
  positionSize?: number; // Recommended position size if allowed
}
