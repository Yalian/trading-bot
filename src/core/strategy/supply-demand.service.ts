import { Candle, SupplyDemandZone } from '@/core/types';
import { createLogger } from '@/utils/logger';

export class SupplyDemandService {
  private minSwingStrength: number;
  private maxTouches: number;
  private logger = createLogger('SupplyDemandService');

  constructor(minSwingStrength: number = 2, maxTouches: number = 3) {
    this.minSwingStrength = minSwingStrength;
    this.maxTouches = maxTouches;
  }

  detectZones(candles: Candle[]): SupplyDemandZone[] {
    if (candles.length < this.minSwingStrength * 2 + 1) {
      this.logger.debug('Insufficient candles for zone detection', {
        candleCount: candles.length,
        requiredMin: this.minSwingStrength * 2 + 1,
      });
      return [];
    }

    const zones: SupplyDemandZone[] = [];
    const swingHighs = this.findSwingHighs(candles);
    const swingLows = this.findSwingLows(candles);

    this.logger.debug('Swing points identified', {
      swingHighsCount: swingHighs.length,
      swingLowsCount: swingLows.length,
      totalCandles: candles.length,
    });

    for (const high of swingHighs) {
      const zone = this.createSupplyZone(candles, high);
      zones.push(zone);
      this.logger.debug('Supply zone created', {
        timestamp: new Date(zone.timestamp).toISOString(),
        top: zone.top.toFixed(2),
        bottom: zone.bottom.toFixed(2),
        height: (zone.top - zone.bottom).toFixed(2),
      });
    }

    for (const low of swingLows) {
      const zone = this.createDemandZone(candles, low);
      zones.push(zone);
      this.logger.debug('Demand zone created', {
        timestamp: new Date(zone.timestamp).toISOString(),
        top: zone.top.toFixed(2),
        bottom: zone.bottom.toFixed(2),
        height: (zone.top - zone.bottom).toFixed(2),
      });
    }

    const validatedZones = this.filterValidZones(zones, candles);
    const validCount = validatedZones.filter((z) => z.isValid).length;
    const invalidCount = validatedZones.length - validCount;

    this.logger.info('Zone detection complete', {
      totalZones: validatedZones.length,
      validZones: validCount,
      invalidZones: invalidCount,
      validZonesSummary: validatedZones
        .filter((z) => z.isValid)
        .map((z) => ({
          price: `${z.bottom.toFixed(2)}-${z.top.toFixed(2)}`,
          strength: z.strength,
          touches: z.touches,
        })),
    });

    return validatedZones;
  }

  private findSwingHighs(candles: Candle[]): number[] {
    const swingHighs: number[] = [];

    for (let i = this.minSwingStrength; i < candles.length - this.minSwingStrength; i++) {
      let isSwingHigh = true;

      for (let j = 1; j <= this.minSwingStrength; j++) {
        if (
          candles[i].high <= candles[i - j].high ||
          candles[i].high <= candles[i + j].high
        ) {
          isSwingHigh = false;
          break;
        }
      }

      if (isSwingHigh) {
        swingHighs.push(i);
      }
    }

    return swingHighs;
  }

  private findSwingLows(candles: Candle[]): number[] {
    const swingLows: number[] = [];

    for (let i = this.minSwingStrength; i < candles.length - this.minSwingStrength; i++) {
      let isSwingLow = true;

      for (let j = 1; j <= this.minSwingStrength; j++) {
        if (
          candles[i].low >= candles[i - j].low ||
          candles[i].low >= candles[i + j].low
        ) {
          isSwingLow = false;
          break;
        }
      }

      if (isSwingLow) {
        swingLows.push(i);
      }
    }

    return swingLows;
  }

  private createSupplyZone(candles: Candle[], index: number): SupplyDemandZone {
    const candle = candles[index];
    const bodySize = Math.abs(candle.close - candle.open);
    const zoneHeight = Math.max(bodySize * 0.5, candle.high - candle.low);

    return {
      top: candle.high,
      bottom: candle.high - zoneHeight,
      strength: 1,
      touches: 0,
      timestamp: candle.timestamp,
      isValid: true,
    };
  }

  private createDemandZone(candles: Candle[], index: number): SupplyDemandZone {
    const candle = candles[index];
    const bodySize = Math.abs(candle.close - candle.open);
    const zoneHeight = Math.max(bodySize * 0.5, candle.high - candle.low);

    return {
      top: candle.low + zoneHeight,
      bottom: candle.low,
      strength: 1,
      touches: 0,
      timestamp: candle.timestamp,
      isValid: true,
    };
  }

  private filterValidZones(
    zones: SupplyDemandZone[],
    candles: Candle[]
  ): SupplyDemandZone[] {
    return zones.map((zone) => {
      const touches = this.countZoneTouches(zone, candles);
      const isValid = touches < this.maxTouches;

      return {
        ...zone,
        touches,
        strength: Math.max(1, this.maxTouches - touches),
        isValid,
      };
    });
  }

  private countZoneTouches(zone: SupplyDemandZone, candles: Candle[]): number {
    let touches = 0;

    for (const candle of candles) {
      if (candle.timestamp <= zone.timestamp) continue;

      if (
        (candle.high >= zone.bottom && candle.high <= zone.top) ||
        (candle.low >= zone.bottom && candle.low <= zone.top) ||
        (candle.low < zone.bottom && candle.high > zone.top)
      ) {
        touches++;
      }
    }

    return touches;
  }

  findNearestZone(
    price: number,
    zones: SupplyDemandZone[],
    type: 'supply' | 'demand'
  ): SupplyDemandZone | null {
    const validZones = zones.filter((z) => z.isValid);

    this.logger.debug(`Finding nearest ${type} zone`, {
      currentPrice: price.toFixed(2),
      validZonesCount: validZones.length,
      type,
    });

    let nearest: SupplyDemandZone | null = null;
    let minDistance = Infinity;

    for (const zone of validZones) {
      const distance =
        type === 'supply'
          ? zone.bottom - price
          : price - zone.top;

      if (distance > 0 && distance < minDistance) {
        minDistance = distance;
        nearest = zone;
      }
    }

    if (nearest) {
      this.logger.info(`Nearest ${type} zone found`, {
        currentPrice: price.toFixed(2),
        zoneTop: nearest.top.toFixed(2),
        zoneBottom: nearest.bottom.toFixed(2),
        distance: minDistance.toFixed(2),
        strength: nearest.strength,
        touches: nearest.touches,
      });
    } else {
      this.logger.warn(`No suitable ${type} zone found`, {
        currentPrice: price.toFixed(2),
        validZonesCount: validZones.length,
      });
    }

    return nearest;
  }

  calculateSpaceToTarget(
    entryPrice: number,
    targetZone: SupplyDemandZone | null,
    direction: 'long' | 'short'
  ): number | null {
    if (!targetZone) return null;

    if (direction === 'long') {
      return targetZone.bottom - entryPrice;
    } else {
      return entryPrice - targetZone.top;
    }
  }
}
