import { Candle, Trendline } from '@/core/types';
import { createLogger } from '@/utils/logger';

export class TrendlineService {
  private minTouchPoints: number;
  private touchTolerance: number;
  private logger = createLogger('TrendlineService');

  constructor(minTouchPoints: number = 3, touchTolerance: number = 0.002) {
    this.minTouchPoints = minTouchPoints;
    this.touchTolerance = touchTolerance;
  }

  detectAscendingTrendline(candles: Candle[]): Trendline | null {
    if (candles.length < this.minTouchPoints) {
      return null;
    }

    const lows = this.findSignificantLows(candles);

    if (lows.length < this.minTouchPoints) {
      return null;
    }

    const points = lows.slice(-this.minTouchPoints);
    const { slope, intercept } = this.calculateLinearRegression(points);

    if (slope <= 0) {
      return null;
    }

    return {
      slope,
      intercept,
      points: points.map((p) => ({
        timestamp: candles[p].timestamp,
        price: candles[p].low,
      })),
      isValid: true,
      direction: 'ascending',
    };
  }

  detectDescendingTrendline(candles: Candle[]): Trendline | null {
    if (candles.length < this.minTouchPoints) {
      return null;
    }

    const highs = this.findSignificantHighs(candles);

    if (highs.length < this.minTouchPoints) {
      return null;
    }

    const points = highs.slice(-this.minTouchPoints);
    const { slope, intercept } = this.calculateLinearRegression(points);

    if (slope >= 0) {
      return null;
    }

    return {
      slope,
      intercept,
      points: points.map((p) => ({
        timestamp: candles[p].timestamp,
        price: candles[p].high,
      })),
      isValid: true,
      direction: 'descending',
    };
  }

  private findSignificantLows(candles: Candle[]): number[] {
    const lows: number[] = [];
    const lookback = 5;

    for (let i = lookback; i < candles.length - lookback; i++) {
      let isLow = true;

      for (let j = 1; j <= lookback; j++) {
        if (
          candles[i].low >= candles[i - j].low ||
          candles[i].low >= candles[i + j].low
        ) {
          isLow = false;
          break;
        }
      }

      if (isLow) {
        lows.push(i);
      }
    }

    return lows;
  }

  private findSignificantHighs(candles: Candle[]): number[] {
    const highs: number[] = [];
    const lookback = 5;

    for (let i = lookback; i < candles.length - lookback; i++) {
      let isHigh = true;

      for (let j = 1; j <= lookback; j++) {
        if (
          candles[i].high <= candles[i - j].high ||
          candles[i].high <= candles[i + j].high
        ) {
          isHigh = false;
          break;
        }
      }

      if (isHigh) {
        highs.push(i);
      }
    }

    return highs;
  }

  private calculateLinearRegression(points: number[]): {
    slope: number;
    intercept: number;
  } {
    const n = points.length;
    let sumX = 0;
    let sumY = 0;
    let sumXY = 0;
    let sumXX = 0;

    for (let i = 0; i < n; i++) {
      sumX += i;
      sumY += points[i];
      sumXY += i * points[i];
      sumXX += i * i;
    }

    const slope = (n * sumXY - sumX * sumY) / (n * sumXX - sumX * sumX);
    const intercept = (sumY - slope * sumX) / n;

    return { slope, intercept };
  }

  detectBreakout(
    candles: Candle[],
    trendline: Trendline | null,
    direction: 'long' | 'short'
  ): boolean {
    if (!trendline || candles.length === 0) {
      return false;
    }

    const latestCandle = candles[candles.length - 1];
    const trendlineValue = this.getTrendlineValue(
      trendline,
      candles.length - 1
    );

    let isBreakout = false;

    if (direction === 'long' && trendline.direction === 'ascending') {
      isBreakout = latestCandle.close > trendlineValue * (1 + this.touchTolerance);
    } else if (direction === 'short' && trendline.direction === 'descending') {
      isBreakout = latestCandle.close < trendlineValue * (1 - this.touchTolerance);
    }

    if (isBreakout) {
      this.logger.info('Trendline breakout detected', {
        direction,
        trendlineDirection: trendline.direction,
        breakoutPrice: latestCandle.close.toFixed(2),
        trendlineValue: trendlineValue.toFixed(2),
        timestamp: new Date(latestCandle.timestamp).toISOString(),
      });
    }

    return isBreakout;
  }

  markBreakoutConfirmation(
    trendline: Trendline,
    candle: Candle,
    candleIndex: number
  ): Trendline {
    const trendlineWithConfirmation = {
      ...trendline,
      breakoutConfirmation: {
        timestamp: candle.timestamp,
        price: candle.close,
        candleIndex,
      },
    };

    this.logger.info('Breakout confirmation "B" marker added', {
      timestamp: new Date(candle.timestamp).toISOString(),
      price: candle.close.toFixed(2),
      candleIndex,
      trendlineDirection: trendline.direction,
    });

    return trendlineWithConfirmation;
  }

  detectAndConfirmBreakout(
    candles: Candle[],
    trendline: Trendline | null,
    direction: 'long' | 'short'
  ): Trendline | null {
    if (!trendline || candles.length === 0) {
      return null;
    }

    const latestCandle = candles[candles.length - 1];
    const isBreakout = this.detectBreakout(candles, trendline, direction);

    if (isBreakout && !trendline.breakoutConfirmation) {
      return this.markBreakoutConfirmation(
        trendline,
        latestCandle,
        candles.length - 1
      );
    }

    return trendline;
  }

  private getTrendlineValue(trendline: Trendline, index: number): number {
    return trendline.slope * index + trendline.intercept;
  }

  validateTrendline(trendline: Trendline, candles: Candle[]): boolean {
    if (!trendline || candles.length === 0) {
      return false;
    }

    let touchCount = 0;

    for (let i = 0; i < candles.length; i++) {
      const trendlineValue = this.getTrendlineValue(trendline, i);
      const price =
        trendline.direction === 'ascending' ? candles[i].low : candles[i].high;

      const tolerance = trendlineValue * this.touchTolerance;

      if (Math.abs(price - trendlineValue) <= tolerance) {
        touchCount++;
      }
    }

    return touchCount >= this.minTouchPoints;
  }

  checkTrendlineInvalidation(
    trendline: Trendline,
    candles: Candle[],
    startIndex: number = 0
  ): boolean {
    if (!trendline || candles.length === 0) {
      return false;
    }

    for (let i = startIndex; i < candles.length; i++) {
      const trendlineValue = this.getTrendlineValue(trendline, i);
      const candle = candles[i];

      if (trendline.direction === 'ascending') {
        if (candle.close < trendlineValue * (1 - this.touchTolerance * 2)) {
          this.logger.warn('Ascending trendline invalidated - price broke below', {
            timestamp: new Date(candle.timestamp).toISOString(),
            closePrice: candle.close.toFixed(2),
            trendlineValue: trendlineValue.toFixed(2),
            candleIndex: i,
          });
          return true;
        }
      } else if (trendline.direction === 'descending') {
        if (candle.close > trendlineValue * (1 + this.touchTolerance * 2)) {
          this.logger.warn('Descending trendline invalidated - price broke above', {
            timestamp: new Date(candle.timestamp).toISOString(),
            closePrice: candle.close.toFixed(2),
            trendlineValue: trendlineValue.toFixed(2),
            candleIndex: i,
          });
          return true;
        }
      }
    }

    return false;
  }

  invalidateTrendline(trendline: Trendline): Trendline {
    const invalidated = {
      ...trendline,
      isValid: false,
    };

    this.logger.info('Trendline marked as invalid', {
      direction: trendline.direction,
      slope: trendline.slope,
      pointsCount: trendline.points.length,
    });

    return invalidated;
  }

  redrawTrendline(
    candles: Candle[],
    direction: 'ascending' | 'descending'
  ): Trendline | null {
    this.logger.info('Attempting to redraw trendline', {
      direction,
      candlesCount: candles.length,
    });

    const newTrendline =
      direction === 'ascending'
        ? this.detectAscendingTrendline(candles)
        : this.detectDescendingTrendline(candles);

    if (newTrendline) {
      this.logger.info('New trendline drawn successfully', {
        direction: newTrendline.direction,
        slope: newTrendline.slope.toFixed(4),
        pointsCount: newTrendline.points.length,
      });
    } else {
      this.logger.debug('Could not redraw trendline', {
        direction,
        reason: 'Insufficient valid points',
      });
    }

    return newTrendline;
  }

  updateTrendline(
    trendline: Trendline | null,
    candles: Candle[],
    checkFrom: number = 0
  ): Trendline | null {
    if (!trendline) {
      return null;
    }

    if (!trendline.isValid) {
      return trendline;
    }

    const isInvalidated = this.checkTrendlineInvalidation(
      trendline,
      candles,
      checkFrom
    );

    if (isInvalidated) {
      const invalidatedTrendline = this.invalidateTrendline(trendline);
      const newTrendline = this.redrawTrendline(candles, trendline.direction);
      return newTrendline || invalidatedTrendline;
    }

    return trendline;
  }
}
