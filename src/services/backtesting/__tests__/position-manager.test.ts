import { describe, it, expect, beforeEach } from 'vitest';
import { PositionManager } from '../position-manager';
import { BacktestConfig } from '../types';
import { TradeDirection } from '@/core/types';

describe('PositionManager', () => {
  let positionManager: PositionManager;
  let config: BacktestConfig;
  const initialBalance = 10000;

  beforeEach(() => {
    config = {
      initialBalance,
      slippage: 0.1,
      commission: 5,
    };

    positionManager = new PositionManager(config, initialBalance);
  });

  describe('openPosition', () => {
    it('should open a long position', () => {
      const trade = positionManager.openPosition(
        TradeDirection.LONG,
        2000,
        1950,
        2100,
        1.0,
        Date.now(),
        2.0
      );

      expect(trade).toBeDefined();
      expect(trade.direction).toBe(TradeDirection.LONG);
      expect(trade.stopLoss).toBe(1950);
      expect(trade.takeProfit).toBe(2100);
      expect(positionManager.hasOpenPosition()).toBe(true);
    });

    it('should open a short position', () => {
      const trade = positionManager.openPosition(
        TradeDirection.SHORT,
        2000,
        2050,
        1900,
        1.0,
        Date.now(),
        2.0
      );

      expect(trade).toBeDefined();
      expect(trade.direction).toBe(TradeDirection.SHORT);
      expect(trade.stopLoss).toBe(2050);
      expect(trade.takeProfit).toBe(1900);
      expect(positionManager.hasOpenPosition()).toBe(true);
    });

    it('should apply slippage on entry', () => {
      const entryPrice = 2000;
      const trade = positionManager.openPosition(
        TradeDirection.LONG,
        entryPrice,
        1950,
        2100,
        1.0,
        Date.now(),
        2.0
      );

      expect(trade.entryPrice).toBeGreaterThan(entryPrice);
    });

    it('should deduct commission from balance', () => {
      const initialBal = positionManager.getBalance();

      positionManager.openPosition(
        TradeDirection.LONG,
        2000,
        1950,
        2100,
        1.0,
        Date.now(),
        2.0
      );

      const newBalance = positionManager.getBalance();
      expect(newBalance).toBeLessThan(initialBal);
    });

    it('should throw error when position already exists', () => {
      positionManager.openPosition(
        TradeDirection.LONG,
        2000,
        1950,
        2100,
        1.0,
        Date.now(),
        2.0
      );

      expect(() => {
        positionManager.openPosition(
          TradeDirection.LONG,
          2000,
          1950,
          2100,
          1.0,
          Date.now(),
          2.0
        );
      }).toThrow('Cannot open position: position already exists');
    });
  });

  describe('updatePosition', () => {
    it('should update unrealized P/L for long position', () => {
      positionManager.openPosition(
        TradeDirection.LONG,
        2000,
        1950,
        2100,
        1.0,
        Date.now(),
        2.0
      );

      positionManager.updatePosition(2050);
      const position = positionManager.getCurrentPosition();

      expect(position).not.toBeNull();
      expect(position?.unrealizedPL).toBeGreaterThan(0);
    });

    it('should update unrealized P/L for short position', () => {
      positionManager.openPosition(
        TradeDirection.SHORT,
        2000,
        2050,
        1900,
        1.0,
        Date.now(),
        2.0
      );

      positionManager.updatePosition(1950);
      const position = positionManager.getCurrentPosition();

      expect(position).not.toBeNull();
      expect(position?.unrealizedPL).toBeGreaterThan(0);
    });

    it('should not throw when no position is open', () => {
      expect(() => positionManager.updatePosition(2000)).not.toThrow();
    });
  });

  describe('closePosition', () => {
    it('should close position and calculate P/L', () => {
      positionManager.openPosition(
        TradeDirection.LONG,
        2000,
        1950,
        2100,
        1.0,
        Date.now(),
        2.0
      );

      const closedTrade = positionManager.closePosition(
        2050,
        Date.now(),
        'Manual Close'
      );

      expect(closedTrade).not.toBeNull();
      expect(closedTrade?.exitPrice).toBeDefined();
      expect(closedTrade?.profitLoss).toBeDefined();
      expect(closedTrade?.profitLoss).toBeGreaterThan(0);
      expect(positionManager.hasOpenPosition()).toBe(false);
    });

    it('should apply slippage on exit', () => {
      positionManager.openPosition(
        TradeDirection.LONG,
        2000,
        1950,
        2100,
        1.0,
        Date.now(),
        2.0
      );

      const exitPrice = 2050;
      const closedTrade = positionManager.closePosition(
        exitPrice,
        Date.now(),
        'Manual Close'
      );

      expect(closedTrade?.exitPrice).toBeLessThan(exitPrice);
    });

    it('should calculate negative P/L for losing trade', () => {
      positionManager.openPosition(
        TradeDirection.LONG,
        2000,
        1950,
        2100,
        1.0,
        Date.now(),
        2.0
      );

      const closedTrade = positionManager.closePosition(
        1960,
        Date.now(),
        'Manual Close'
      );

      expect(closedTrade?.profitLoss).toBeLessThan(0);
    });

    it('should return null when no position is open', () => {
      const result = positionManager.closePosition(2000, Date.now(), 'Test');
      expect(result).toBeNull();
    });

    it('should add closed trade to trades list', () => {
      positionManager.openPosition(
        TradeDirection.LONG,
        2000,
        1950,
        2100,
        1.0,
        Date.now(),
        2.0
      );

      positionManager.closePosition(2050, Date.now(), 'Manual Close');

      const trades = positionManager.getTrades();
      expect(trades.length).toBe(1);
    });
  });

  describe('checkStopLoss', () => {
    it('should close long position when stop loss is hit', () => {
      positionManager.openPosition(
        TradeDirection.LONG,
        2000,
        1950,
        2100,
        1.0,
        Date.now(),
        2.0
      );

      const closedTrade = positionManager.checkStopLoss(1945, Date.now());

      expect(closedTrade).not.toBeNull();
      expect(closedTrade?.exitReason).toBe('Stop Loss');
      expect(closedTrade?.profitLoss).toBeLessThan(0);
      expect(positionManager.hasOpenPosition()).toBe(false);
    });

    it('should close short position when stop loss is hit', () => {
      positionManager.openPosition(
        TradeDirection.SHORT,
        2000,
        2050,
        1900,
        1.0,
        Date.now(),
        2.0
      );

      const closedTrade = positionManager.checkStopLoss(2055, Date.now());

      expect(closedTrade).not.toBeNull();
      expect(closedTrade?.exitReason).toBe('Stop Loss');
      expect(closedTrade?.profitLoss).toBeLessThan(0);
    });

    it('should not close position when stop loss is not hit', () => {
      positionManager.openPosition(
        TradeDirection.LONG,
        2000,
        1950,
        2100,
        1.0,
        Date.now(),
        2.0
      );

      const result = positionManager.checkStopLoss(2010, Date.now());

      expect(result).toBeNull();
      expect(positionManager.hasOpenPosition()).toBe(true);
    });

    it('should return null when no position is open', () => {
      const result = positionManager.checkStopLoss(1950, Date.now());
      expect(result).toBeNull();
    });
  });

  describe('checkTakeProfit', () => {
    it('should close long position when take profit is hit', () => {
      positionManager.openPosition(
        TradeDirection.LONG,
        2000,
        1950,
        2100,
        1.0,
        Date.now(),
        2.0
      );

      const closedTrade = positionManager.checkTakeProfit(2105, Date.now());

      expect(closedTrade).not.toBeNull();
      expect(closedTrade?.exitReason).toBe('Take Profit');
      expect(closedTrade?.profitLoss).toBeGreaterThan(0);
      expect(positionManager.hasOpenPosition()).toBe(false);
    });

    it('should close short position when take profit is hit', () => {
      positionManager.openPosition(
        TradeDirection.SHORT,
        2000,
        2050,
        1900,
        1.0,
        Date.now(),
        2.0
      );

      const closedTrade = positionManager.checkTakeProfit(1895, Date.now());

      expect(closedTrade).not.toBeNull();
      expect(closedTrade?.exitReason).toBe('Take Profit');
      expect(closedTrade?.profitLoss).toBeGreaterThan(0);
    });

    it('should not close position when take profit is not hit', () => {
      positionManager.openPosition(
        TradeDirection.LONG,
        2000,
        1950,
        2100,
        1.0,
        Date.now(),
        2.0
      );

      const result = positionManager.checkTakeProfit(2050, Date.now());

      expect(result).toBeNull();
      expect(positionManager.hasOpenPosition()).toBe(true);
    });
  });

  describe('state management', () => {
    it('should get current balance', () => {
      const balance = positionManager.getBalance();
      expect(balance).toBe(initialBalance);
    });

    it('should get current equity', () => {
      const equity = positionManager.getEquity();
      expect(equity).toBe(initialBalance);
    });

    it('should get current position', () => {
      positionManager.openPosition(
        TradeDirection.LONG,
        2000,
        1950,
        2100,
        1.0,
        Date.now(),
        2.0
      );

      const position = positionManager.getCurrentPosition();
      expect(position).not.toBeNull();
      expect(position?.isOpen).toBe(true);
    });

    it('should return null when no position is open', () => {
      const position = positionManager.getCurrentPosition();
      expect(position).toBeNull();
    });

    it('should get trades list', () => {
      const trades = positionManager.getTrades();
      expect(Array.isArray(trades)).toBe(true);
      expect(trades.length).toBe(0);
    });

    it('should reset position manager', () => {
      positionManager.openPosition(
        TradeDirection.LONG,
        2000,
        1950,
        2100,
        1.0,
        Date.now(),
        2.0
      );

      positionManager.closePosition(2050, Date.now(), 'Test');

      positionManager.reset(15000);

      expect(positionManager.getBalance()).toBe(15000);
      expect(positionManager.hasOpenPosition()).toBe(false);
      expect(positionManager.getTrades().length).toBe(0);
    });
  });
});
