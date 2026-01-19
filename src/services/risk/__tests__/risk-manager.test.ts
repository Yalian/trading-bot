import { describe, it, expect, beforeEach, vi } from 'vitest';
import { RiskManager } from '../risk-manager';
import { RiskManagementConfig, TradeResult } from '../types';

describe('RiskManager', () => {
  let riskManager: RiskManager;
  let config: RiskManagementConfig;
  let currentBalance: number;
  let initialBalance: number;

  const getCurrentBalance = () => currentBalance;
  const getInitialBalance = () => initialBalance;

  beforeEach(() => {
    currentBalance = 10000;
    initialBalance = 10000;

    config = {
      accountRiskPercentage: 1.0, // Risk 1% per trade
      maxPositionSizePercent: 10.0, // Max 10% position size
      dailyLossLimitPercent: 5.0, // 5% daily loss limit
      maxConsecutiveLosses: 3,
      enableEmergencyStop: true,
      enablePauseResume: true,
    };

    riskManager = new RiskManager(config, getCurrentBalance, getInitialBalance);
  });

  describe('initialization', () => {
    it('should initialize with correct configuration', () => {
      const state = riskManager.getRiskState();

      expect(state.isEmergencyStopped).toBe(false);
      expect(state.isPaused).toBe(false);
      expect(state.dailyLoss).toBe(0);
      expect(state.dailyLossPercent).toBe(0);
      expect(state.consecutiveLosses.LONG).toBe(0);
      expect(state.consecutiveLosses.SHORT).toBe(0);
      expect(state.totalTrades).toBe(0);
    });
  });

  describe('calculatePositionSize', () => {
    it('should calculate position size based on risk and stop loss', () => {
      const result = riskManager.calculatePositionSize(1000, 900, 'LONG');

      // Risk amount: 10000 * 0.01 = 100
      // Stop distance: 1000 - 900 = 100
      // Position size: 100 / 100 = 1
      // Max position value: 10000 * 0.10 = 1000
      // Max position size: 1000 / 1000 = 1 (within limits)
      expect(result.size).toBe(1);
      expect(result.riskAmount).toBe(100);
      expect(result.withinLimits).toBe(true);
    });

    it('should cap position size at maximum limit', () => {
      const result = riskManager.calculatePositionSize(2000, 1999, 'LONG');

      // Risk amount: 10000 * 0.01 = 100
      // Stop distance: 2000 - 1999 = 1
      // Position size would be: 100 / 1 = 100 (way over limit)
      // Max position value: 10000 * 0.10 = 1000
      // Max position size: 1000 / 2000 = 0.5
      expect(result.size).toBe(0.5);
      expect(result.withinLimits).toBe(false);
      expect(result.reason).toContain('maximum limit');
    });

    it('should handle zero stop distance', () => {
      const result = riskManager.calculatePositionSize(2000, 2000, 'LONG');

      expect(result.size).toBe(0);
      expect(result.withinLimits).toBe(false);
      expect(result.reason).toContain('zero');
    });

    it('should work for SHORT positions', () => {
      const result = riskManager.calculatePositionSize(1000, 1100, 'SHORT');

      // Stop distance: 1100 - 1000 = 100
      // Position size: 100 / 100 = 1
      // Max position size: 1000 / 1000 = 1 (within limits)
      expect(result.size).toBe(1);
      expect(result.riskAmount).toBe(100);
      expect(result.withinLimits).toBe(true);
    });

    it('should calculate correct max position size', () => {
      const result = riskManager.calculatePositionSize(1000, 900, 'LONG');

      // Max position value: 10000 * 0.10 = 1000
      // Max position size: 1000 / 1000 = 1
      expect(result.maxPositionSize).toBe(1);
    });
  });

  describe('checkTradeAllowed', () => {
    it('should allow trade when all conditions met', () => {
      const result = riskManager.checkTradeAllowed('LONG');

      expect(result.allowed).toBe(true);
      expect(result.reason).toBeUndefined();
    });

    it('should block trade when emergency stopped', () => {
      riskManager.emergencyStop('Test');
      const result = riskManager.checkTradeAllowed('LONG');

      expect(result.allowed).toBe(false);
      expect(result.reason).toContain('Emergency stop');
    });

    it('should block trade when paused', () => {
      riskManager.pause();
      const result = riskManager.checkTradeAllowed('LONG');

      expect(result.allowed).toBe(false);
      expect(result.reason).toContain('paused');
    });

    it('should block trade when daily loss limit reached', () => {
      // Record enough losses to hit 5% limit
      riskManager.recordTrade({
        direction: 'LONG',
        profit: -500, // 5% loss
        timestamp: Date.now(),
      });

      const result = riskManager.checkTradeAllowed('LONG');

      expect(result.allowed).toBe(false);
      expect(result.reason).toContain('Daily loss limit');
    });

    it('should block trade when max consecutive losses reached', () => {
      // Record 3 consecutive losses for LONG
      for (let i = 0; i < 3; i++) {
        riskManager.recordTrade({
          direction: 'LONG',
          profit: -50,
          timestamp: Date.now(),
        });
      }

      const resultLong = riskManager.checkTradeAllowed('LONG');
      const resultShort = riskManager.checkTradeAllowed('SHORT');

      expect(resultLong.allowed).toBe(false);
      expect(resultLong.reason).toContain('consecutive losses');
      expect(resultShort.allowed).toBe(true); // SHORT should still be allowed
    });

    it('should allow trade for opposite direction after consecutive losses', () => {
      // Record 3 consecutive losses for LONG
      for (let i = 0; i < 3; i++) {
        riskManager.recordTrade({
          direction: 'LONG',
          profit: -50,
          timestamp: Date.now(),
        });
      }

      const result = riskManager.checkTradeAllowed('SHORT');

      expect(result.allowed).toBe(true);
    });
  });

  describe('recordTrade', () => {
    it('should record winning trade correctly', () => {
      riskManager.recordTrade({
        direction: 'LONG',
        profit: 100,
        timestamp: Date.now(),
      });

      const state = riskManager.getRiskState();

      expect(state.dailyLoss).toBe(100);
      expect(state.totalTrades).toBe(1);
      expect(state.winningTrades).toBe(1);
      expect(state.losingTrades).toBe(0);
      expect(state.consecutiveLosses.LONG).toBe(0);
    });

    it('should record losing trade correctly', () => {
      riskManager.recordTrade({
        direction: 'LONG',
        profit: -100,
        timestamp: Date.now(),
      });

      const state = riskManager.getRiskState();

      expect(state.dailyLoss).toBe(-100);
      expect(state.totalTrades).toBe(1);
      expect(state.winningTrades).toBe(0);
      expect(state.losingTrades).toBe(1);
      expect(state.consecutiveLosses.LONG).toBe(1);
    });

    it('should increment consecutive losses', () => {
      riskManager.recordTrade({
        direction: 'LONG',
        profit: -50,
        timestamp: Date.now(),
      });

      riskManager.recordTrade({
        direction: 'LONG',
        profit: -50,
        timestamp: Date.now(),
      });

      const state = riskManager.getRiskState();

      expect(state.consecutiveLosses.LONG).toBe(2);
    });

    it('should reset consecutive losses on win', () => {
      // Record 2 losses
      riskManager.recordTrade({
        direction: 'LONG',
        profit: -50,
        timestamp: Date.now(),
      });

      riskManager.recordTrade({
        direction: 'LONG',
        profit: -50,
        timestamp: Date.now(),
      });

      // Record a win
      riskManager.recordTrade({
        direction: 'LONG',
        profit: 100,
        timestamp: Date.now(),
      });

      const state = riskManager.getRiskState();

      expect(state.consecutiveLosses.LONG).toBe(0);
    });

    it('should track consecutive losses independently per direction', () => {
      riskManager.recordTrade({
        direction: 'LONG',
        profit: -50,
        timestamp: Date.now(),
      });

      riskManager.recordTrade({
        direction: 'SHORT',
        profit: -50,
        timestamp: Date.now(),
      });

      riskManager.recordTrade({
        direction: 'LONG',
        profit: -50,
        timestamp: Date.now(),
      });

      const state = riskManager.getRiskState();

      expect(state.consecutiveLosses.LONG).toBe(2);
      expect(state.consecutiveLosses.SHORT).toBe(1);
    });

    it('should calculate daily loss percentage correctly', () => {
      riskManager.recordTrade({
        direction: 'LONG',
        profit: -250, // 2.5% loss
        timestamp: Date.now(),
      });

      const state = riskManager.getRiskState();

      expect(state.dailyLossPercent).toBeCloseTo(-2.5, 1);
    });

    it('should accumulate multiple trades', () => {
      riskManager.recordTrade({
        direction: 'LONG',
        profit: 100,
        timestamp: Date.now(),
      });

      riskManager.recordTrade({
        direction: 'SHORT',
        profit: -50,
        timestamp: Date.now(),
      });

      riskManager.recordTrade({
        direction: 'LONG',
        profit: 75,
        timestamp: Date.now(),
      });

      const state = riskManager.getRiskState();

      expect(state.dailyLoss).toBe(125); // 100 - 50 + 75
      expect(state.totalTrades).toBe(3);
      expect(state.winningTrades).toBe(2);
      expect(state.losingTrades).toBe(1);
    });
  });

  describe('emergency stop', () => {
    it('should activate emergency stop', () => {
      riskManager.emergencyStop('Manual stop');

      const state = riskManager.getRiskState();

      expect(state.isEmergencyStopped).toBe(true);
    });

    it('should release emergency stop', () => {
      riskManager.emergencyStop('Test');
      riskManager.releaseEmergencyStop();

      const state = riskManager.getRiskState();

      expect(state.isEmergencyStopped).toBe(false);
    });

    it('should not activate if disabled in config', () => {
      const customConfig = { ...config, enableEmergencyStop: false };
      const customManager = new RiskManager(
        customConfig,
        getCurrentBalance,
        getInitialBalance
      );

      customManager.emergencyStop('Test');
      const state = customManager.getRiskState();

      expect(state.isEmergencyStopped).toBe(false);
    });
  });

  describe('pause and resume', () => {
    it('should pause trading', () => {
      riskManager.pause();

      const state = riskManager.getRiskState();

      expect(state.isPaused).toBe(true);
    });

    it('should resume trading', () => {
      riskManager.pause();
      riskManager.resume();

      const state = riskManager.getRiskState();

      expect(state.isPaused).toBe(false);
    });

    it('should not pause if disabled in config', () => {
      const customConfig = { ...config, enablePauseResume: false };
      const customManager = new RiskManager(
        customConfig,
        getCurrentBalance,
        getInitialBalance
      );

      customManager.pause();
      const state = customManager.getRiskState();

      expect(state.isPaused).toBe(false);
    });

    it('should not resume if disabled in config', () => {
      const customConfig = { ...config, enablePauseResume: false };
      const customManager = new RiskManager(
        customConfig,
        getCurrentBalance,
        getInitialBalance
      );

      customManager.resume();
      const state = customManager.getRiskState();

      expect(state.isPaused).toBe(false);
    });
  });

  describe('daily reset', () => {
    it('should reset daily statistics', () => {
      // Record some trades
      riskManager.recordTrade({
        direction: 'LONG',
        profit: -100,
        timestamp: Date.now(),
      });

      riskManager.recordTrade({
        direction: 'SHORT',
        profit: 50,
        timestamp: Date.now(),
      });

      // Manual reset
      riskManager.resetDaily();

      const state = riskManager.getRiskState();

      expect(state.dailyLoss).toBe(0);
      expect(state.dailyLossPercent).toBe(0);
      expect(state.totalTrades).toBe(0);
      expect(state.winningTrades).toBe(0);
      expect(state.losingTrades).toBe(0);
      expect(state.consecutiveLosses.LONG).toBe(0);
      expect(state.consecutiveLosses.SHORT).toBe(0);
    });

    it('should not reset emergency stop on daily reset', () => {
      riskManager.emergencyStop('Test');
      riskManager.resetDaily();

      const state = riskManager.getRiskState();

      expect(state.isEmergencyStopped).toBe(true);
    });

    it('should not reset pause state on daily reset', () => {
      riskManager.pause();
      riskManager.resetDaily();

      const state = riskManager.getRiskState();

      expect(state.isPaused).toBe(true);
    });
  });

  describe('full reset', () => {
    it('should reset all state including emergency stop and pause', () => {
      // Set various states
      riskManager.emergencyStop('Test');
      riskManager.pause();
      riskManager.recordTrade({
        direction: 'LONG',
        profit: -100,
        timestamp: Date.now(),
      });

      // Full reset
      riskManager.reset();

      const state = riskManager.getRiskState();

      expect(state.isEmergencyStopped).toBe(false);
      expect(state.isPaused).toBe(false);
      expect(state.dailyLoss).toBe(0);
      expect(state.totalTrades).toBe(0);
    });
  });

  describe('edge cases', () => {
    it('should handle very small position sizes', () => {
      const result = riskManager.calculatePositionSize(10000, 9900, 'LONG');

      // Risk: 100, Stop distance: 100, Size: 1
      // Max position value: 1000, Max size: 1000 / 10000 = 0.1
      // Calculated size (1) exceeds max, so capped at 0.1
      expect(result.size).toBe(0.1);
      expect(result.withinLimits).toBe(false);
    });

    it('should handle very large stop distances', () => {
      const result = riskManager.calculatePositionSize(2000, 1000, 'LONG');

      // Risk: 100, Stop distance: 1000, Size: 0.1
      expect(result.size).toBe(0.1);
      expect(result.withinLimits).toBe(true);
    });

    it('should handle exact daily loss limit', () => {
      riskManager.recordTrade({
        direction: 'LONG',
        profit: -500, // Exactly 5%
        timestamp: Date.now(),
      });

      const result = riskManager.checkTradeAllowed('LONG');

      expect(result.allowed).toBe(false);
    });

    it('should handle balance changes', () => {
      // First calculation with 10000 balance
      const result1 = riskManager.calculatePositionSize(1000, 900, 'LONG');
      expect(result1.riskAmount).toBe(100);

      // Change balance
      currentBalance = 20000;

      // Second calculation with 20000 balance
      const result2 = riskManager.calculatePositionSize(1000, 900, 'LONG');
      expect(result2.riskAmount).toBe(200);
    });

    it('should handle zero risk percentage', () => {
      const customConfig = { ...config, accountRiskPercentage: 0 };
      const customManager = new RiskManager(
        customConfig,
        getCurrentBalance,
        getInitialBalance
      );

      const result = customManager.calculatePositionSize(2000, 1900, 'LONG');

      expect(result.size).toBe(0);
      expect(result.riskAmount).toBe(0);
    });

    it('should handle multiple wins and losses', () => {
      const trades: TradeResult[] = [
        { direction: 'LONG', profit: 100, timestamp: Date.now() },
        { direction: 'LONG', profit: -50, timestamp: Date.now() },
        { direction: 'SHORT', profit: 75, timestamp: Date.now() },
        { direction: 'SHORT', profit: -25, timestamp: Date.now() },
        { direction: 'LONG', profit: 150, timestamp: Date.now() },
      ];

      trades.forEach((trade) => riskManager.recordTrade(trade));

      const state = riskManager.getRiskState();

      expect(state.totalTrades).toBe(5);
      expect(state.winningTrades).toBe(3);
      expect(state.losingTrades).toBe(2);
      expect(state.dailyLoss).toBe(250); // 100 - 50 + 75 - 25 + 150
    });
  });
});
