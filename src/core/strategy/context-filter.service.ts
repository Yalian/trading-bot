import { Candle, SupplyDemandZone, TradeDirection } from '@/core/types';
import { createLogger } from '@/utils/logger';
import { ATR } from 'technicalindicators';

export interface ContextFilterConfig {
  narrowRangeThreshold: number;
  maxConsecutiveLosses: number;
  dailyLossLimit: number;
  minATRPercentile: number;
  blacklistedDates?: Date[];
}

export interface TradeResult {
  direction: TradeDirection;
  profitLoss: number;
  timestamp: number;
}

export class ContextFilterService {
  private logger = createLogger('ContextFilterService');
  private tradeHistory: TradeResult[] = [];
  private dailyLosses: Map<string, number> = new Map();

  constructor(private config: ContextFilterConfig) {}

  calculateSupplyDemandRange(zones: SupplyDemandZone[]): number | null {
    if (zones.length === 0) {
      this.logger.debug('No zones available for range calculation');
      return null;
    }

    const validZones = zones.filter((z) => z.isValid);
    if (validZones.length < 2) {
      this.logger.debug('Insufficient valid zones for range calculation', {
        validZonesCount: validZones.length,
      });
      return null;
    }

    const highestZone = validZones.reduce((max, zone) =>
      zone.top > max.top ? zone : max
    );
    const lowestZone = validZones.reduce((min, zone) =>
      zone.bottom < min.bottom ? zone : min
    );

    const range = Math.abs(highestZone.bottom - lowestZone.top);

    this.logger.debug('Supply-Demand range calculated', {
      range: range.toFixed(2),
      supplyBottom: highestZone.bottom.toFixed(2),
      demandTop: lowestZone.top.toFixed(2),
    });

    return range;
  }

  checkNarrowRange(zones: SupplyDemandZone[]): boolean {
    const range = this.calculateSupplyDemandRange(zones);

    if (range === null) {
      return false;
    }

    const isNarrow = range < this.config.narrowRangeThreshold;

    if (isNarrow) {
      this.logger.warn('Narrow range detected - trade filtered', {
        range: range.toFixed(2),
        threshold: this.config.narrowRangeThreshold,
      });
    }

    return isNarrow;
  }

  recordTrade(result: TradeResult): void {
    this.tradeHistory.push(result);

    const date = new Date(result.timestamp);
    const dateKey = date.toISOString().split('T')[0];

    if (result.profitLoss < 0) {
      const currentLoss = this.dailyLosses.get(dateKey) || 0;
      this.dailyLosses.set(dateKey, currentLoss + Math.abs(result.profitLoss));
    }

    this.logger.info('Trade result recorded', {
      direction: result.direction,
      profitLoss: result.profitLoss.toFixed(2),
      date: dateKey,
    });
  }

  checkConsecutiveLosses(direction: TradeDirection): boolean {
    const recentTrades = this.tradeHistory
      .filter((t) => t.direction === direction)
      .slice(-this.config.maxConsecutiveLosses);

    if (recentTrades.length < this.config.maxConsecutiveLosses) {
      return false;
    }

    const allLosses = recentTrades.every((t) => t.profitLoss < 0);

    if (allLosses) {
      this.logger.warn('Consecutive losses detected - direction blocked', {
        direction,
        consecutiveLosses: recentTrades.length,
        threshold: this.config.maxConsecutiveLosses,
      });
    }

    return allLosses;
  }

  checkDailyLossLimit(): boolean {
    const today = new Date().toISOString().split('T')[0];
    const todayLoss = this.dailyLosses.get(today) || 0;

    const limitReached = todayLoss >= this.config.dailyLossLimit;

    if (limitReached) {
      this.logger.error('Daily loss limit reached - circuit breaker activated', {
        todayLoss: todayLoss.toFixed(2),
        limit: this.config.dailyLossLimit,
        date: today,
      });
    }

    return limitReached;
  }

  checkBlacklistedDate(timestamp: number): boolean {
    if (!this.config.blacklistedDates || this.config.blacklistedDates.length === 0) {
      return false;
    }

    const date = new Date(timestamp);
    const dateStr = date.toISOString().split('T')[0];

    const isBlacklisted = this.config.blacklistedDates.some((blacklisted) => {
      const blacklistedStr = blacklisted.toISOString().split('T')[0];
      return dateStr === blacklistedStr;
    });

    if (isBlacklisted) {
      this.logger.warn('Blacklisted date detected - trade filtered', {
        date: dateStr,
      });
    }

    return isBlacklisted;
  }

  checkVolatilityFilter(candles: Candle[]): boolean {
    if (candles.length < 14) {
      this.logger.debug('Insufficient candles for volatility check', {
        candleCount: candles.length,
      });
      return false;
    }

    const atrValues = ATR.calculate({
      high: candles.map((c) => c.high),
      low: candles.map((c) => c.low),
      close: candles.map((c) => c.close),
      period: 14,
    });

    if (atrValues.length === 0) {
      return false;
    }

    const latestATR = atrValues[atrValues.length - 1];
    const sortedATR = [...atrValues].sort((a, b) => a - b);
    const percentileIndex = Math.floor(
      sortedATR.length * (this.config.minATRPercentile / 100)
    );
    const percentileValue = sortedATR[percentileIndex];

    const isTooLowVolatility = latestATR < percentileValue;

    if (isTooLowVolatility) {
      this.logger.warn('Low volatility detected - trade filtered', {
        currentATR: latestATR.toFixed(2),
        percentileValue: percentileValue.toFixed(2),
        percentile: this.config.minATRPercentile,
      });
    }

    return isTooLowVolatility;
  }

  shouldFilterTrade(
    candles: Candle[],
    zones: SupplyDemandZone[],
    direction: TradeDirection
  ): {
    filtered: boolean;
    reasons: string[];
  } {
    const reasons: string[] = [];

    if (this.checkDailyLossLimit()) {
      reasons.push('Daily loss limit reached');
    }

    if (this.checkConsecutiveLosses(direction)) {
      reasons.push(`Consecutive losses in ${direction.toLowerCase()} direction`);
    }

    if (this.checkNarrowRange(zones)) {
      reasons.push('Supply-Demand range too narrow');
    }

    if (this.checkBlacklistedDate(candles[candles.length - 1].timestamp)) {
      reasons.push('Blacklisted date');
    }

    if (this.checkVolatilityFilter(candles)) {
      reasons.push('Volatility too low');
    }

    const filtered = reasons.length > 0;

    if (filtered) {
      this.logger.info('Trade filtered by context filters', {
        direction,
        reasons,
      });
    }

    return { filtered, reasons };
  }

  resetDailyState(): void {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayKey = yesterday.toISOString().split('T')[0];

    this.dailyLosses.delete(yesterdayKey);

    this.logger.info('Daily state reset', {
      clearedDate: yesterdayKey,
    });
  }

  getTradeHistory(): TradeResult[] {
    return [...this.tradeHistory];
  }

  clearTradeHistory(): void {
    this.tradeHistory = [];
    this.dailyLosses.clear();
    this.logger.info('Trade history cleared');
  }
}
