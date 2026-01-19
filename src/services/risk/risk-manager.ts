import { createLogger } from '@/utils/logger';
import { SignalDirection } from '@/services/trading/types';
import {
  RiskManagementConfig,
  PositionSizeCalculation,
  RiskState,
  TradeResult,
  RiskCheckResult,
} from './types';

export class RiskManager {
  private logger = createLogger('RiskManager');
  private riskState: RiskState;

  constructor(
    private config: RiskManagementConfig,
    private getCurrentBalance: () => number,
    private getInitialBalance: () => number
  ) {
    this.riskState = this.initializeState();

    this.logger.info('RiskManager initialized', {
      accountRiskPercentage: config.accountRiskPercentage,
      maxPositionSizePercent: config.maxPositionSizePercent,
      dailyLossLimitPercent: config.dailyLossLimitPercent,
      maxConsecutiveLosses: config.maxConsecutiveLosses,
    });
  }

  /**
   * Calculate position size based on account risk and stop loss distance
   */
  calculatePositionSize(
    entryPrice: number,
    stopLoss: number,
    direction: SignalDirection
  ): PositionSizeCalculation {
    const balance = this.getCurrentBalance();
    const riskAmount = balance * (this.config.accountRiskPercentage / 100);
    const stopDistance = Math.abs(entryPrice - stopLoss);

    if (stopDistance === 0) {
      return {
        size: 0,
        riskAmount: 0,
        maxPositionSize: 0,
        withinLimits: false,
        reason: 'Stop loss distance is zero',
      };
    }

    // Calculate position size: riskAmount / stopDistance
    const calculatedSize = riskAmount / stopDistance;

    // Calculate maximum position size based on account percentage
    const maxPositionValue = balance * (this.config.maxPositionSizePercent / 100);
    const maxPositionSize = maxPositionValue / entryPrice;

    // Check if calculated size is within limits
    if (calculatedSize > maxPositionSize) {
      this.logger.warn('Calculated position size exceeds maximum', {
        calculatedSize: calculatedSize.toFixed(4),
        maxPositionSize: maxPositionSize.toFixed(4),
        entryPrice: entryPrice.toFixed(2),
      });

      return {
        size: maxPositionSize,
        riskAmount: maxPositionSize * stopDistance,
        maxPositionSize,
        withinLimits: false,
        reason: 'Position size capped at maximum limit',
      };
    }

    return {
      size: calculatedSize,
      riskAmount,
      maxPositionSize,
      withinLimits: true,
    };
  }

  /**
   * Check if a trade is allowed based on risk rules
   */
  checkTradeAllowed(direction: SignalDirection): RiskCheckResult {
    // Check emergency stop
    if (this.riskState.isEmergencyStopped) {
      return {
        allowed: false,
        reason: 'Emergency stop is active',
      };
    }

    // Check if paused
    if (this.riskState.isPaused) {
      return {
        allowed: false,
        reason: 'Trading is paused',
      };
    }

    // Check daily loss limit
    const initialBalance = this.getInitialBalance();
    const dailyLossLimit = initialBalance * (this.config.dailyLossLimitPercent / 100);

    if (Math.abs(this.riskState.dailyLoss) >= dailyLossLimit) {
      this.logger.error('Daily loss limit reached', {
        dailyLoss: this.riskState.dailyLoss.toFixed(2),
        dailyLossLimit: dailyLossLimit.toFixed(2),
        dailyLossPercent: this.riskState.dailyLossPercent.toFixed(2),
      });

      return {
        allowed: false,
        reason: `Daily loss limit reached (${this.riskState.dailyLossPercent.toFixed(2)}%)`,
      };
    }

    // Check consecutive losses for this direction
    const consecutiveLosses = this.riskState.consecutiveLosses[direction];
    if (consecutiveLosses >= this.config.maxConsecutiveLosses) {
      this.logger.warn('Max consecutive losses reached for direction', {
        direction,
        consecutiveLosses,
        maxConsecutiveLosses: this.config.maxConsecutiveLosses,
      });

      return {
        allowed: false,
        reason: `Max consecutive losses (${consecutiveLosses}) reached for ${direction} trades`,
      };
    }

    return {
      allowed: true,
    };
  }

  /**
   * Record a completed trade and update risk state
   */
  recordTrade(result: TradeResult): void {
    this.checkAndResetDaily();

    const isWin = result.profit > 0;

    // Update daily stats
    this.riskState.dailyLoss += result.profit;
    this.riskState.totalTrades++;

    if (isWin) {
      this.riskState.winningTrades++;
    } else {
      this.riskState.losingTrades++;
    }

    // Calculate daily loss percentage
    const initialBalance = this.getInitialBalance();
    this.riskState.dailyLossPercent = (this.riskState.dailyLoss / initialBalance) * 100;

    // Update consecutive losses
    if (isWin) {
      // Reset consecutive losses for this direction on a win
      this.riskState.consecutiveLosses[result.direction] = 0;
      this.logger.info('Trade win recorded, consecutive losses reset', {
        direction: result.direction,
        profit: result.profit.toFixed(2),
      });
    } else {
      // Increment consecutive losses for this direction
      this.riskState.consecutiveLosses[result.direction]++;
      this.logger.warn('Trade loss recorded, consecutive losses incremented', {
        direction: result.direction,
        profit: result.profit.toFixed(2),
        consecutiveLosses: this.riskState.consecutiveLosses[result.direction],
      });
    }

    // Log daily stats
    this.logger.info('Daily trading stats updated', {
      totalTrades: this.riskState.totalTrades,
      winningTrades: this.riskState.winningTrades,
      losingTrades: this.riskState.losingTrades,
      dailyLoss: this.riskState.dailyLoss.toFixed(2),
      dailyLossPercent: this.riskState.dailyLossPercent.toFixed(2),
    });

    // Check if daily loss limit reached
    const dailyLossLimit = initialBalance * (this.config.dailyLossLimitPercent / 100);
    if (Math.abs(this.riskState.dailyLoss) >= dailyLossLimit) {
      this.logger.error('Daily loss limit reached after trade', {
        dailyLoss: this.riskState.dailyLoss.toFixed(2),
        dailyLossLimit: dailyLossLimit.toFixed(2),
      });
    }
  }

  /**
   * Activate emergency stop
   */
  emergencyStop(reason?: string): void {
    if (!this.config.enableEmergencyStop) {
      this.logger.warn('Emergency stop attempted but not enabled in config');
      return;
    }

    this.riskState.isEmergencyStopped = true;
    this.logger.error('EMERGENCY STOP ACTIVATED', { reason });
  }

  /**
   * Release emergency stop
   */
  releaseEmergencyStop(): void {
    this.riskState.isEmergencyStopped = false;
    this.logger.info('Emergency stop released');
  }

  /**
   * Pause trading
   */
  pause(): void {
    if (!this.config.enablePauseResume) {
      this.logger.warn('Pause attempted but not enabled in config');
      return;
    }

    this.riskState.isPaused = true;
    this.logger.info('Trading paused');
  }

  /**
   * Resume trading
   */
  resume(): void {
    if (!this.config.enablePauseResume) {
      this.logger.warn('Resume attempted but not enabled in config');
      return;
    }

    this.riskState.isPaused = false;
    this.logger.info('Trading resumed');
  }

  /**
   * Get current risk state
   */
  getRiskState(): RiskState {
    return { ...this.riskState };
  }

  /**
   * Reset daily statistics (called at start of new trading day)
   */
  resetDaily(): void {
    this.riskState.dailyLoss = 0;
    this.riskState.dailyLossPercent = 0;
    this.riskState.consecutiveLosses = { LONG: 0, SHORT: 0 };
    this.riskState.totalTrades = 0;
    this.riskState.winningTrades = 0;
    this.riskState.losingTrades = 0;
    this.riskState.lastResetDate = this.getCurrentDate();

    this.logger.info('Daily risk stats reset', {
      date: this.riskState.lastResetDate,
    });
  }

  /**
   * Reset all risk controls (including emergency stop and pause)
   */
  reset(): void {
    this.riskState = this.initializeState();
    this.logger.info('Risk manager fully reset');
  }

  /**
   * Initialize risk state
   */
  private initializeState(): RiskState {
    return {
      isEmergencyStopped: false,
      isPaused: false,
      dailyLoss: 0,
      dailyLossPercent: 0,
      consecutiveLosses: {
        LONG: 0,
        SHORT: 0,
      },
      lastResetDate: this.getCurrentDate(),
      totalTrades: 0,
      winningTrades: 0,
      losingTrades: 0,
    };
  }

  /**
   * Check if a new day has started and reset if needed
   */
  private checkAndResetDaily(): void {
    const currentDate = this.getCurrentDate();
    if (currentDate !== this.riskState.lastResetDate) {
      this.logger.info('New trading day detected, resetting daily stats', {
        previousDate: this.riskState.lastResetDate,
        currentDate,
      });
      this.resetDaily();
    }
  }

  /**
   * Get current date in YYYY-MM-DD format
   */
  private getCurrentDate(): string {
    const now = new Date();
    return now.toISOString().split('T')[0];
  }
}
