import {
  Candle,
  EntrySignal,
  ExitSignal,
  CriteriaValidation,
  TradeDirection,
  ExitReason,
  BotConfig,
} from '@/core/types';
import { RSIService, MACDService, MAService } from '@/core/indicators';
import { SupplyDemandService } from './supply-demand.service';
import { TrendlineService } from './trendline.service';

export class StrategyEngine {
  private rsiService: RSIService;
  private macdService: MACDService;
  private maService: MAService;
  private sdService: SupplyDemandService;
  private trendlineService: TrendlineService;
  private config: BotConfig;

  constructor(config: BotConfig) {
    this.config = config;

    this.rsiService = new RSIService(
      config.indicators.rsi.period,
      config.indicators.rsi.maPeriod
    );
    this.macdService = new MACDService(
      config.indicators.macd.fastLength,
      config.indicators.macd.slowLength,
      config.indicators.macd.signalLength
    );
    this.maService = new MAService(
      config.indicators.ma.period,
      config.indicators.ma.type
    );
    this.sdService = new SupplyDemandService();
    this.trendlineService = new TrendlineService();
  }

  evaluateEntry(candles: Candle[]): EntrySignal | null {
    if (candles.length < 50) {
      return null;
    }

    const longSignal = this.evaluateDirection(candles, 'long');
    const shortSignal = this.evaluateDirection(candles, 'short');

    if (longSignal && longSignal.confidence > 0) {
      return longSignal;
    }

    if (shortSignal && shortSignal.confidence > 0) {
      return shortSignal;
    }

    return null;
  }

  private evaluateDirection(
    candles: Candle[],
    direction: 'long' | 'short'
  ): EntrySignal | null {
    try {
      const rsiData = this.rsiService.calculate(candles);
      const rsiMA = this.rsiService.calculateRSIMA(rsiData);
      const macdData = this.macdService.calculate(candles);
      const maData = this.maService.calculate(candles);
      const zones = this.sdService.detectZones(candles);

      const trendline =
        direction === 'long'
          ? this.trendlineService.detectAscendingTrendline(candles)
          : this.trendlineService.detectDescendingTrendline(candles);

      const criteria = this.validate7Criteria(
        candles,
        rsiData,
        rsiMA,
        macdData,
        maData,
        trendline,
        zones,
        direction
      );

      if (!this.allCriteriaMet(criteria)) {
        return null;
      }

      const latestCandle = candles[candles.length - 1];
      const stopLoss = this.calculateStopLoss(latestCandle, direction);
      const targetZone = this.sdService.findNearestZone(
        latestCandle.close,
        zones,
        direction === 'long' ? 'supply' : 'demand'
      );

      if (!targetZone) {
        return null;
      }

      const takeProfit =
        direction === 'long' ? targetZone.bottom : targetZone.top;

      const riskRewardRatio = this.calculateRiskReward(
        latestCandle.close,
        stopLoss,
        takeProfit
      );

      return {
        timestamp: latestCandle.timestamp,
        direction: direction === 'long' ? TradeDirection.LONG : TradeDirection.SHORT,
        price: latestCandle.close,
        stopLoss,
        takeProfit,
        riskRewardRatio,
        confidence: 1.0,
        criteriaDetails: criteria,
      };
    } catch (error) {
      return null;
    }
  }

  private validate7Criteria(
    candles: Candle[],
    rsiData: any[],
    rsiMA: any[],
    macdData: any[],
    maData: any[],
    trendline: any,
    zones: any[],
    direction: 'long' | 'short'
  ): CriteriaValidation {
    const latestCandle = candles[candles.length - 1];
    const latestMA = maData[maData.length - 1]?.value || 0;

    const criteria1 = this.macdService.validateDirection(macdData, direction);

    const criteria2 = this.maService.validatePricePosition(
      latestCandle.close,
      latestMA,
      direction
    );

    const criteria3 = this.rsiService.detectTriangle(rsiData, rsiMA, direction);

    const criteria4 = this.rsiService.validateSlope(rsiData, direction);

    const criteria5 = trendline
      ? this.trendlineService.detectBreakout(candles, trendline, direction)
      : false;

    const criteria6 = this.macdService.validateHistogramGrowth(
      macdData,
      direction,
      this.config.strategy.minHistogramGrowth
    );

    const targetZone = this.sdService.findNearestZone(
      latestCandle.close,
      zones,
      direction === 'long' ? 'supply' : 'demand'
    );

    const spaceToTarget = this.sdService.calculateSpaceToTarget(
      latestCandle.close,
      targetZone,
      direction
    );

    const stopLoss = this.calculateStopLoss(latestCandle, direction);
    const stopDistance = Math.abs(latestCandle.close - stopLoss);

    const criteria7 =
      spaceToTarget !== null &&
      spaceToTarget >= stopDistance * this.config.strategy.riskRewardRatio;

    return {
      macdDirection: criteria1,
      priceVsMA: criteria2,
      rsiTriangle: criteria3,
      rsiSlope: criteria4,
      trendlineBreakout: criteria5,
      macdHistogramGrowth: criteria6,
      spaceToTarget: criteria7,
    };
  }

  private allCriteriaMet(criteria: CriteriaValidation): boolean {
    const { mandatoryCriteria, minOptionalCriteria, minCriteriaRequired } = this.config.strategy;

    // If using mandatory+optional system
    if (mandatoryCriteria && mandatoryCriteria.length > 0) {
      // Check all mandatory criteria are met
      const mandatoryMet = mandatoryCriteria.every(
        (key) => criteria[key as keyof CriteriaValidation] === true
      );
      if (!mandatoryMet) {
        return false;
      }

      // If minOptionalCriteria specified, check optional criteria count
      if (minOptionalCriteria !== undefined) {
        const allKeys = Object.keys(criteria) as (keyof CriteriaValidation)[];
        const optionalKeys = allKeys.filter((key) => !mandatoryCriteria.includes(key));
        const optionalCount = optionalKeys.filter((key) => criteria[key] === true).length;
        return optionalCount >= minOptionalCriteria;
      }

      // If no minOptionalCriteria specified, just need mandatory ones
      return true;
    }

    // Otherwise, use simple count system
    const criteriaCount = Object.values(criteria).filter((v) => v === true).length;
    return criteriaCount >= minCriteriaRequired;
  }

  private calculateStopLoss(candle: Candle, direction: 'long' | 'short'): number {
    const stopLossPoints = this.config.strategy.stopLossPoints;

    if (direction === 'long') {
      return candle.close - stopLossPoints;
    } else {
      return candle.close + stopLossPoints;
    }
  }

  private calculateRiskReward(
    entry: number,
    stopLoss: number,
    takeProfit: number
  ): number {
    const risk = Math.abs(entry - stopLoss);
    const reward = Math.abs(takeProfit - entry);

    if (risk === 0) return 0;
    return reward / risk;
  }

  evaluateExit(candles: Candle[], direction: 'long' | 'short'): ExitSignal | null {
    if (candles.length < 30) {
      return null;
    }

    try {
      const macdData = this.macdService.calculate(candles);
      const crossover = this.macdService.detectCrossover(macdData);

      const shouldExit =
        (direction === 'long' && crossover === 'bearish') ||
        (direction === 'short' && crossover === 'bullish');

      if (shouldExit) {
        const latestCandle = candles[candles.length - 1];
        return {
          timestamp: latestCandle.timestamp,
          price: latestCandle.close,
          reason: ExitReason.MACD_CROSSOVER,
        };
      }
    } catch (error) {
      return null;
    }

    return null;
  }
}
