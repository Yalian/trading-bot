import { describe, it, expect, beforeEach } from 'vitest';
import { PositionManager } from '../position-manager';
import { Candle } from '@/core/types';

describe('PositionManager', () => {
  let manager: PositionManager;

  const createCandle = (timestamp: number, open: number, high: number, low: number, close: number): Candle => ({
    timestamp,
    open,
    high,
    low,
    close,
    volume: 1000,
  });

  beforeEach(() => {
    manager = new PositionManager();
  });

  describe('position state', () => {
    it('should initialize with no position', () => {
      expect(manager.hasPosition()).toBe(false);
      expect(manager.getCurrentPosition()).toBeNull();
    });

    it('should track position state after opening', () => {
      manager.openPosition('LONG', 2000, 0.1, 1980, 2040, 2.0);

      expect(manager.hasPosition()).toBe(true);
      expect(manager.getCurrentPosition()).not.toBeNull();
    });

    it('should clear position state after closing', () => {
      manager.openPosition('LONG', 2000, 0.1, 1980, 2040, 2.0);
      manager.closePosition(2020, 'Manual exit');

      expect(manager.hasPosition()).toBe(false);
      expect(manager.getCurrentPosition()).toBeNull();
    });
  });

  describe('open position', () => {
    it('should open LONG position with correct details', () => {
      const position = manager.openPosition('LONG', 2000, 0.1, 1980, 2040, 2.0);

      expect(position.direction).toBe('LONG');
      expect(position.entryPrice).toBe(2000);
      expect(position.size).toBe(0.1);
      expect(position.stopLoss).toBe(1980);
      expect(position.takeProfit).toBe(2040);
      expect(position.riskRewardRatio).toBe(2.0);
      expect(position.unrealizedPL).toBe(0);
      expect(position.id).toBeDefined();
      expect(position.entryTime).toBeDefined();
    });

    it('should open SHORT position with correct details', () => {
      const position = manager.openPosition('SHORT', 2000, 0.1, 2020, 1960, 2.0);

      expect(position.direction).toBe('SHORT');
      expect(position.entryPrice).toBe(2000);
      expect(position.size).toBe(0.1);
      expect(position.stopLoss).toBe(2020);
      expect(position.takeProfit).toBe(1960);
    });

    it('should assign unique position IDs', () => {
      const pos1 = manager.openPosition('LONG', 2000, 0.1, 1980, 2040, 2.0);
      manager.closePosition(2010, 'Close first');

      const pos2 = manager.openPosition('LONG', 2000, 0.1, 1980, 2040, 2.0);

      expect(pos1.id).not.toBe(pos2.id);
    });

    it('should throw error if position already exists', () => {
      manager.openPosition('LONG', 2000, 0.1, 1980, 2040, 2.0);

      expect(() => {
        manager.openPosition('SHORT', 2100, 0.1, 2120, 2080, 2.0);
      }).toThrow('Cannot open position: position already exists');
    });
  });

  describe('update position', () => {
    beforeEach(() => {
      manager.openPosition('LONG', 2000, 0.1, 1980, 2040, 2.0);
    });

    it('should update LONG position with profit', () => {
      const candle = createCandle(Date.now(), 2010, 2015, 2005, 2010);
      const update = manager.updatePosition(candle);

      expect(update.currentPrice).toBe(2010);
      expect(update.unrealizedPL).toBe(1);
      expect(update.unrealizedPLPercent).toBeCloseTo(0.5, 1);
      expect(update.duration).toBeGreaterThanOrEqual(0);
    });

    it('should update LONG position with loss', () => {
      const candle = createCandle(Date.now(), 1990, 1995, 1985, 1990);
      const update = manager.updatePosition(candle);

      expect(update.currentPrice).toBe(1990);
      expect(update.unrealizedPL).toBe(-1);
      expect(update.unrealizedPLPercent).toBeCloseTo(-0.5, 1);
    });

    it('should detect LONG stop loss hit', () => {
      const candle = createCandle(Date.now(), 1985, 1990, 1975, 1985);
      const update = manager.updatePosition(candle);

      expect(update.stopLossHit).toBe(true);
      expect(update.takeProfitHit).toBe(false);
    });

    it('should detect LONG take profit hit', () => {
      const candle = createCandle(Date.now(), 2035, 2045, 2030, 2040);
      const update = manager.updatePosition(candle);

      expect(update.stopLossHit).toBe(false);
      expect(update.takeProfitHit).toBe(true);
    });

    it('should throw error if no position exists', () => {
      manager.closePosition(2010, 'Close');

      const candle = createCandle(Date.now(), 2010, 2015, 2005, 2010);

      expect(() => {
        manager.updatePosition(candle);
      }).toThrow('Cannot update position: no position exists');
    });
  });

  describe('update SHORT position', () => {
    beforeEach(() => {
      manager.openPosition('SHORT', 2000, 0.1, 2020, 1960, 2.0);
    });

    it('should update SHORT position with profit', () => {
      const candle = createCandle(Date.now(), 1990, 1995, 1985, 1990);
      const update = manager.updatePosition(candle);

      expect(update.currentPrice).toBe(1990);
      expect(update.unrealizedPL).toBe(1);
      expect(update.unrealizedPLPercent).toBeCloseTo(0.5, 1);
    });

    it('should update SHORT position with loss', () => {
      const candle = createCandle(Date.now(), 2010, 2015, 2005, 2010);
      const update = manager.updatePosition(candle);

      expect(update.currentPrice).toBe(2010);
      expect(update.unrealizedPL).toBe(-1);
      expect(update.unrealizedPLPercent).toBeCloseTo(-0.5, 1);
    });

    it('should detect SHORT stop loss hit', () => {
      const candle = createCandle(Date.now(), 2015, 2025, 2010, 2020);
      const update = manager.updatePosition(candle);

      expect(update.stopLossHit).toBe(true);
      expect(update.takeProfitHit).toBe(false);
    });

    it('should detect SHORT take profit hit', () => {
      const candle = createCandle(Date.now(), 1965, 1970, 1955, 1960);
      const update = manager.updatePosition(candle);

      expect(update.stopLossHit).toBe(false);
      expect(update.takeProfitHit).toBe(true);
    });
  });

  describe('close position', () => {
    it('should close LONG position with profit', () => {
      manager.openPosition('LONG', 2000, 0.1, 1980, 2040, 2.0);

      const result = manager.closePosition(2020, 'Take profit');

      expect(result.realizedPL).toBe(2);
      expect(result.realizedPLPercent).toBeCloseTo(1, 1);
      expect(result.position.direction).toBe('LONG');
      expect(manager.hasPosition()).toBe(false);
    });

    it('should close LONG position with loss', () => {
      manager.openPosition('LONG', 2000, 0.1, 1980, 2040, 2.0);

      const result = manager.closePosition(1990, 'Stop loss');

      expect(result.realizedPL).toBe(-1);
      expect(result.realizedPLPercent).toBeCloseTo(-0.5, 1);
    });

    it('should close SHORT position with profit', () => {
      manager.openPosition('SHORT', 2000, 0.1, 2020, 1960, 2.0);

      const result = manager.closePosition(1980, 'Take profit');

      expect(result.realizedPL).toBe(2);
      expect(result.realizedPLPercent).toBeCloseTo(1, 1);
      expect(result.position.direction).toBe('SHORT');
    });

    it('should close SHORT position with loss', () => {
      manager.openPosition('SHORT', 2000, 0.1, 2020, 1960, 2.0);

      const result = manager.closePosition(2010, 'Stop loss');

      expect(result.realizedPL).toBe(-1);
      expect(result.realizedPLPercent).toBeCloseTo(-0.5, 1);
    });

    it('should throw error if no position exists', () => {
      expect(() => {
        manager.closePosition(2010, 'Manual close');
      }).toThrow('Cannot close position: no position exists');
    });

    it('should return full position details', async () => {
      manager.openPosition('LONG', 2000, 0.1, 1980, 2040, 2.0);

      await new Promise(resolve => setTimeout(resolve, 10));

      const candle = createCandle(Date.now(), 2010, 2015, 2005, 2010);
      manager.updatePosition(candle);

      const result = manager.closePosition(2020, 'Manual exit');

      expect(result.position.id).toBeDefined();
      expect(result.position.entryPrice).toBe(2000);
      expect(result.position.entryTime).toBeDefined();
      expect(result.position.duration).toBeGreaterThanOrEqual(0);
    });
  });

  describe('check stop loss', () => {
    it('should detect LONG stop loss hit', () => {
      manager.openPosition('LONG', 2000, 0.1, 1980, 2040, 2.0);

      const hitCandle = createCandle(Date.now(), 1985, 1990, 1975, 1985);
      expect(manager.checkStopLoss(hitCandle)).toBe(true);

      const missCandle = createCandle(Date.now(), 1985, 1990, 1981, 1985);
      expect(manager.checkStopLoss(missCandle)).toBe(false);
    });

    it('should detect SHORT stop loss hit', () => {
      manager.openPosition('SHORT', 2000, 0.1, 2020, 1960, 2.0);

      const hitCandle = createCandle(Date.now(), 2015, 2025, 2010, 2015);
      expect(manager.checkStopLoss(hitCandle)).toBe(true);

      const missCandle = createCandle(Date.now(), 2015, 2019, 2010, 2015);
      expect(manager.checkStopLoss(missCandle)).toBe(false);
    });

    it('should return false if no position exists', () => {
      const candle = createCandle(Date.now(), 2000, 2010, 1990, 2000);
      expect(manager.checkStopLoss(candle)).toBe(false);
    });
  });

  describe('check take profit', () => {
    it('should detect LONG take profit hit', () => {
      manager.openPosition('LONG', 2000, 0.1, 1980, 2040, 2.0);

      const hitCandle = createCandle(Date.now(), 2035, 2045, 2030, 2040);
      expect(manager.checkTakeProfit(hitCandle)).toBe(true);

      const missCandle = createCandle(Date.now(), 2035, 2039, 2030, 2035);
      expect(manager.checkTakeProfit(missCandle)).toBe(false);
    });

    it('should detect SHORT take profit hit', () => {
      manager.openPosition('SHORT', 2000, 0.1, 2020, 1960, 2.0);

      const hitCandle = createCandle(Date.now(), 1965, 1970, 1955, 1960);
      expect(manager.checkTakeProfit(hitCandle)).toBe(true);

      const missCandle = createCandle(Date.now(), 1965, 1970, 1961, 1965);
      expect(manager.checkTakeProfit(missCandle)).toBe(false);
    });

    it('should return false if no position exists', () => {
      const candle = createCandle(Date.now(), 2000, 2010, 1990, 2000);
      expect(manager.checkTakeProfit(candle)).toBe(false);
    });
  });

  describe('reset', () => {
    it('should reset position manager state', () => {
      manager.openPosition('LONG', 2000, 0.1, 1980, 2040, 2.0);
      manager.reset();

      expect(manager.hasPosition()).toBe(false);
      expect(manager.getCurrentPosition()).toBeNull();
    });
  });

  describe('get current position', () => {
    it('should return copy of position', () => {
      manager.openPosition('LONG', 2000, 0.1, 1980, 2040, 2.0);

      const pos1 = manager.getCurrentPosition();
      const pos2 = manager.getCurrentPosition();

      expect(pos1).toEqual(pos2);
      expect(pos1).not.toBe(pos2);
    });

    it('should return null if no position', () => {
      expect(manager.getCurrentPosition()).toBeNull();
    });
  });

  describe('edge cases', () => {
    it('should handle zero P/L correctly', () => {
      manager.openPosition('LONG', 2000, 0.1, 1980, 2040, 2.0);
      const result = manager.closePosition(2000, 'Break even');

      expect(result.realizedPL).toBe(0);
      expect(result.realizedPLPercent).toBe(0);
    });

    it('should handle very small position sizes', () => {
      manager.openPosition('LONG', 2000, 0.001, 1980, 2040, 2.0);
      const result = manager.closePosition(2020, 'Exit');

      expect(result.realizedPL).toBeCloseTo(0.02, 4);
    });

    it('should handle large price movements', () => {
      manager.openPosition('LONG', 2000, 0.1, 1980, 2040, 2.0);
      const result = manager.closePosition(2500, 'Huge profit');

      expect(result.realizedPL).toBe(50);
      expect(result.realizedPLPercent).toBe(25);
    });

    it('should handle simultaneous stop loss and take profit checks', () => {
      manager.openPosition('LONG', 2000, 0.1, 1980, 2040, 2.0);

      const wideCandle = createCandle(Date.now(), 2000, 2050, 1970, 2020);

      expect(manager.checkStopLoss(wideCandle)).toBe(true);
      expect(manager.checkTakeProfit(wideCandle)).toBe(true);
    });
  });
});
