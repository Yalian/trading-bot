import { Candle } from '@/core/types';

/**
 * Aggregates smaller timeframe candles into larger timeframe candles
 *
 * @param candles - Array of candles to aggregate (must be in chronological order)
 * @param targetMinutes - Target timeframe in minutes (e.g., 3, 15, 30)
 * @param sourceMinutes - Source timeframe in minutes (e.g., 1, 5)
 * @returns Array of aggregated candles
 */
export function aggregateCandles(
  candles: Candle[],
  targetMinutes: number,
  sourceMinutes: number = 1
): Candle[] {
  if (candles.length === 0) {
    return [];
  }

  if (targetMinutes <= sourceMinutes) {
    throw new Error('Target timeframe must be larger than source timeframe');
  }

  if (targetMinutes % sourceMinutes !== 0) {
    throw new Error('Target timeframe must be a multiple of source timeframe');
  }

  const aggregationFactor = targetMinutes / sourceMinutes;
  const aggregated: Candle[] = [];

  for (let i = 0; i < candles.length; i += aggregationFactor) {
    const group = candles.slice(i, i + aggregationFactor);

    // Skip incomplete groups at the end
    if (group.length < aggregationFactor) {
      break;
    }

    // Aggregate the group into a single candle
    const aggregatedCandle: Candle = {
      timestamp: group[0].timestamp, // Use timestamp of first candle in group
      open: group[0].open,           // Open of first candle
      high: Math.max(...group.map(c => c.high)),  // Highest high
      low: Math.min(...group.map(c => c.low)),    // Lowest low
      close: group[group.length - 1].close,       // Close of last candle
      volume: group.reduce((sum, c) => sum + c.volume, 0), // Sum of volumes
    };

    aggregated.push(aggregatedCandle);
  }

  return aggregated;
}

/**
 * Validates that candles are suitable for aggregation
 */
export function validateCandlesForAggregation(candles: Candle[], sourceMinutes: number): {
  valid: boolean;
  reason?: string;
} {
  if (candles.length === 0) {
    return { valid: false, reason: 'Empty candles array' };
  }

  // Check chronological order
  for (let i = 1; i < candles.length; i++) {
    if (candles[i].timestamp <= candles[i - 1].timestamp) {
      return { valid: false, reason: 'Candles not in chronological order' };
    }
  }

  // Check for reasonable gaps (allowing for some market hours gaps)
  const expectedInterval = sourceMinutes * 60 * 1000; // in milliseconds
  const maxGap = expectedInterval * 10; // Allow gaps up to 10x the interval

  for (let i = 1; i < candles.length; i++) {
    const gap = candles[i].timestamp - candles[i - 1].timestamp;
    if (gap > maxGap) {
      return {
        valid: false,
        reason: `Large gap detected between candles (${Math.round(gap / 60000)} minutes)`,
      };
    }
  }

  return { valid: true };
}
