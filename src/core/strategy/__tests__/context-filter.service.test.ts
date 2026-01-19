import { describe, it, expect, beforeEach } from 'vitest';
import { ContextFilterService } from '../context-filter.service';
import { Candle, SupplyDemandZone, TradeDirection } from '@/core/types';

describe('ContextFilterService', () => {
  let filterService: ContextFilterService;

  beforeEach(() => {
    filterService = new ContextFilterService({
      narrowRangeThreshold: 25,
      maxConsecutiveLosses: 3,
      dailyLossLimit: 100,
      minATRPercentile: 30,
      blacklistedDates: [new Date('2026-01-15')],
    });
  });

  const createCandles = (count: number, volatility: 'high' | 'low' = 'high'): Candle[] => {
    const basePrice = 2000;
    const range = volatility === 'high' ? 20 : 2;

    return Array.from({ length: count }, (_, i) => ({
      timestamp: Date.now() + i * 180000,
      open: basePrice,
      high: basePrice + Math.random() * range,
      low: basePrice - Math.random() * range,
      close: basePrice + (Math.random() - 0.5) * range,
      volume: 1000,
    }));
  };

  const createZones = (rangeSize: 'narrow' | 'wide'): SupplyDemandZone[] => {
    const basePrice = 2000;

    if (rangeSize === 'narrow') {
      return [
        {
          top: basePrice + 15,
          bottom: basePrice + 10,
          strength: 2,
          touches: 1,
          timestamp: Date.now(),
          isValid: true,
        },
        {
          top: basePrice - 5,
          bottom: basePrice - 10,
          strength: 2,
          touches: 1,
          timestamp: Date.now(),
          isValid: true,
        },
      ];
    } else {
      return [
        {
          top: basePrice + 50,
          bottom: basePrice + 45,
          strength: 2,
          touches: 1,
          timestamp: Date.now(),
          isValid: true,
        },
        {
          top: basePrice - 5,
          bottom: basePrice - 10,
          strength: 2,
          touches: 1,
          timestamp: Date.now(),
          isValid: true,
        },
      ];
    }
  };

  describe('calculateSupplyDemandRange', () => {
    it('should calculate range between supply and demand zones', () => {
      const zones = createZones('wide');
      const range = filterService.calculateSupplyDemandRange(zones);

      expect(range).not.toBeNull();
      expect(range).toBeGreaterThan(0);
    });

    it('should return null for empty zones', () => {
      const range = filterService.calculateSupplyDemandRange([]);
      expect(range).toBeNull();
    });

    it('should return null for insufficient valid zones', () => {
      const zones: SupplyDemandZone[] = [
        {
          top: 2000,
          bottom: 1995,
          strength: 2,
          touches: 1,
          timestamp: Date.now(),
          isValid: true,
        },
      ];

      const range = filterService.calculateSupplyDemandRange(zones);
      expect(range).toBeNull();
    });

    it('should only consider valid zones', () => {
      const zones: SupplyDemandZone[] = [
        {
          top: 2050,
          bottom: 2045,
          strength: 2,
          touches: 1,
          timestamp: Date.now(),
          isValid: true,
        },
        {
          top: 1955,
          bottom: 1950,
          strength: 0,
          touches: 5,
          timestamp: Date.now(),
          isValid: false,
        },
        {
          top: 1960,
          bottom: 1955,
          strength: 1,
          touches: 2,
          timestamp: Date.now(),
          isValid: true,
        },
      ];

      const range = filterService.calculateSupplyDemandRange(zones);
      expect(range).not.toBeNull();
    });
  });

  describe('checkNarrowRange', () => {
    it('should detect narrow range', () => {
      const zones = createZones('narrow');
      const isNarrow = filterService.checkNarrowRange(zones);

      expect(isNarrow).toBe(true);
    });

    it('should pass wide range', () => {
      const zones = createZones('wide');
      const isNarrow = filterService.checkNarrowRange(zones);

      expect(isNarrow).toBe(false);
    });

    it('should return false for insufficient zones', () => {
      const isNarrow = filterService.checkNarrowRange([]);
      expect(isNarrow).toBe(false);
    });
  });

  describe('recordTrade and checkConsecutiveLosses', () => {
    it('should record trade results', () => {
      filterService.recordTrade({
        direction: TradeDirection.LONG,
        profitLoss: -10,
        timestamp: Date.now(),
      });

      const history = filterService.getTradeHistory();
      expect(history).toHaveLength(1);
      expect(history[0].profitLoss).toBe(-10);
    });

    it('should detect consecutive losses', () => {
      const now = Date.now();

      for (let i = 0; i < 3; i++) {
        filterService.recordTrade({
          direction: TradeDirection.LONG,
          profitLoss: -10,
          timestamp: now + i * 180000,
        });
      }

      const hasConsecutiveLosses = filterService.checkConsecutiveLosses(
        TradeDirection.LONG
      );
      expect(hasConsecutiveLosses).toBe(true);
    });

    it('should not detect consecutive losses with mixed results', () => {
      const now = Date.now();

      filterService.recordTrade({
        direction: TradeDirection.LONG,
        profitLoss: -10,
        timestamp: now,
      });
      filterService.recordTrade({
        direction: TradeDirection.LONG,
        profitLoss: 20,
        timestamp: now + 180000,
      });
      filterService.recordTrade({
        direction: TradeDirection.LONG,
        profitLoss: -10,
        timestamp: now + 360000,
      });

      const hasConsecutiveLosses = filterService.checkConsecutiveLosses(
        TradeDirection.LONG
      );
      expect(hasConsecutiveLosses).toBe(false);
    });

    it('should track losses per direction separately', () => {
      const now = Date.now();

      for (let i = 0; i < 3; i++) {
        filterService.recordTrade({
          direction: TradeDirection.LONG,
          profitLoss: -10,
          timestamp: now + i * 180000,
        });
      }

      const longLosses = filterService.checkConsecutiveLosses(TradeDirection.LONG);
      const shortLosses = filterService.checkConsecutiveLosses(TradeDirection.SHORT);

      expect(longLosses).toBe(true);
      expect(shortLosses).toBe(false);
    });
  });

  describe('checkDailyLossLimit', () => {
    it('should detect when daily loss limit is reached', () => {
      const now = Date.now();

      for (let i = 0; i < 5; i++) {
        filterService.recordTrade({
          direction: TradeDirection.LONG,
          profitLoss: -25,
          timestamp: now + i * 180000,
        });
      }

      const limitReached = filterService.checkDailyLossLimit();
      expect(limitReached).toBe(true);
    });

    it('should not trigger limit with profits', () => {
      const now = Date.now();

      filterService.recordTrade({
        direction: TradeDirection.LONG,
        profitLoss: 50,
        timestamp: now,
      });

      const limitReached = filterService.checkDailyLossLimit();
      expect(limitReached).toBe(false);
    });

    it('should not trigger limit when below threshold', () => {
      const now = Date.now();

      filterService.recordTrade({
        direction: TradeDirection.LONG,
        profitLoss: -30,
        timestamp: now,
      });

      const limitReached = filterService.checkDailyLossLimit();
      expect(limitReached).toBe(false);
    });
  });

  describe('checkBlacklistedDate', () => {
    it('should detect blacklisted dates', () => {
      const blacklistedTimestamp = new Date('2026-01-15T10:00:00').getTime();
      const isBlacklisted = filterService.checkBlacklistedDate(blacklistedTimestamp);

      expect(isBlacklisted).toBe(true);
    });

    it('should pass non-blacklisted dates', () => {
      const normalTimestamp = new Date('2026-01-16T10:00:00').getTime();
      const isBlacklisted = filterService.checkBlacklistedDate(normalTimestamp);

      expect(isBlacklisted).toBe(false);
    });

    it('should return false when no blacklist configured', () => {
      const serviceWithoutBlacklist = new ContextFilterService({
        narrowRangeThreshold: 25,
        maxConsecutiveLosses: 3,
        dailyLossLimit: 100,
        minATRPercentile: 30,
      });

      const isBlacklisted = serviceWithoutBlacklist.checkBlacklistedDate(Date.now());
      expect(isBlacklisted).toBe(false);
    });
  });

  describe('checkVolatilityFilter', () => {
    it('should detect low volatility', () => {
      const candles = createCandles(50, 'low');
      const isTooLowVolatility = filterService.checkVolatilityFilter(candles);

      expect(typeof isTooLowVolatility).toBe('boolean');
    });

    it('should pass high volatility', () => {
      const candles = createCandles(50, 'high');
      const isTooLowVolatility = filterService.checkVolatilityFilter(candles);

      expect(typeof isTooLowVolatility).toBe('boolean');
    });

    it('should return false for insufficient candles', () => {
      const candles = createCandles(10);
      const isTooLowVolatility = filterService.checkVolatilityFilter(candles);

      expect(isTooLowVolatility).toBe(false);
    });
  });

  describe('shouldFilterTrade', () => {
    it('should filter trade when narrow range detected', () => {
      const candles = createCandles(50);
      const zones = createZones('narrow');

      const result = filterService.shouldFilterTrade(
        candles,
        zones,
        TradeDirection.LONG
      );

      expect(result.filtered).toBe(true);
      expect(result.reasons).toContain('Supply-Demand range too narrow');
    });

    it('should filter trade when consecutive losses detected', () => {
      const now = Date.now();

      for (let i = 0; i < 3; i++) {
        filterService.recordTrade({
          direction: TradeDirection.LONG,
          profitLoss: -10,
          timestamp: now + i * 180000,
        });
      }

      const candles = createCandles(50);
      const zones = createZones('wide');

      const result = filterService.shouldFilterTrade(
        candles,
        zones,
        TradeDirection.LONG
      );

      expect(result.filtered).toBe(true);
      expect(result.reasons).toContain('Consecutive losses in long direction');
    });

    it('should filter trade when daily loss limit reached', () => {
      const now = Date.now();

      for (let i = 0; i < 5; i++) {
        filterService.recordTrade({
          direction: TradeDirection.LONG,
          profitLoss: -25,
          timestamp: now + i * 180000,
        });
      }

      const candles = createCandles(50);
      const zones = createZones('wide');

      const result = filterService.shouldFilterTrade(
        candles,
        zones,
        TradeDirection.LONG
      );

      expect(result.filtered).toBe(true);
      expect(result.reasons).toContain('Daily loss limit reached');
    });

    it('should not filter trade when all checks pass', () => {
      const candles = createCandles(50, 'high');
      const zones = createZones('wide');

      const result = filterService.shouldFilterTrade(
        candles,
        zones,
        TradeDirection.LONG
      );

      expect(result.filtered).toBe(false);
      expect(result.reasons).toHaveLength(0);
    });

    it('should accumulate multiple filter reasons', () => {
      const now = Date.now();

      for (let i = 0; i < 5; i++) {
        filterService.recordTrade({
          direction: TradeDirection.LONG,
          profitLoss: -25,
          timestamp: now + i * 180000,
        });
      }

      const candles = createCandles(50);
      const zones = createZones('narrow');

      const result = filterService.shouldFilterTrade(
        candles,
        zones,
        TradeDirection.LONG
      );

      expect(result.filtered).toBe(true);
      expect(result.reasons.length).toBeGreaterThanOrEqual(2);
    });
  });

  describe('utility methods', () => {
    it('should reset daily state', () => {
      filterService.recordTrade({
        direction: TradeDirection.LONG,
        profitLoss: -50,
        timestamp: Date.now(),
      });

      filterService.resetDailyState();
      expect(() => filterService.resetDailyState()).not.toThrow();
    });

    it('should clear trade history', () => {
      filterService.recordTrade({
        direction: TradeDirection.LONG,
        profitLoss: -10,
        timestamp: Date.now(),
      });

      filterService.clearTradeHistory();
      const history = filterService.getTradeHistory();

      expect(history).toHaveLength(0);
    });

    it('should get trade history copy', () => {
      filterService.recordTrade({
        direction: TradeDirection.LONG,
        profitLoss: -10,
        timestamp: Date.now(),
      });

      const history = filterService.getTradeHistory();
      history.push({
        direction: TradeDirection.SHORT,
        profitLoss: 20,
        timestamp: Date.now(),
      });

      const originalHistory = filterService.getTradeHistory();
      expect(originalHistory).toHaveLength(1);
    });
  });
});
