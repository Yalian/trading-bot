import { Candle } from '@/core/types';
import { createLogger } from '@/utils/logger';
import {
  HistoricalDataRequest,
  DatafeedResponse,
  RateLimitInfo,
  IDatafeedProvider,
} from './types';

export class MockDatafeedProvider extends IDatafeedProvider {
  private logger = createLogger('MockDatafeedProvider');
  private rateLimitInfo: RateLimitInfo = {
    remaining: 100,
    limit: 100,
    resetTime: Date.now() + 60000,
  };

  async fetchHistoricalData(
    request: HistoricalDataRequest
  ): Promise<DatafeedResponse<Candle[]>> {
    this.logger.info('Generating mock historical data', {
      symbol: request.symbol,
      timeframe: request.timeframe,
      startDate: request.startDate.toISOString(),
      endDate: request.endDate.toISOString(),
    });

    const candles = this.generateMockCandles(request);

    await new Promise((resolve) => setTimeout(resolve, 100));

    return {
      data: candles,
      timestamp: Date.now(),
      cached: false,
    };
  }

  validateData(candles: Candle[]): boolean {
    return candles && candles.length > 0;
  }

  getRateLimitInfo(): RateLimitInfo {
    return { ...this.rateLimitInfo };
  }

  private generateMockCandles(request: HistoricalDataRequest): Candle[] {
    const candles: Candle[] = [];
    const timeframeMinutes = parseInt(request.timeframe, 10);
    const intervalMs = timeframeMinutes * 60 * 1000;

    let currentTime = request.startDate.getTime();
    const endTime = request.endDate.getTime();
    let basePrice = 2000;

    let trendDirection = Math.random() > 0.5 ? 1 : -1;
    let trendCounter = 0;
    const trendChangeInterval = 20;

    while (currentTime < endTime) {
      if (request.limit && candles.length >= request.limit) {
        break;
      }

      trendCounter++;
      if (trendCounter >= trendChangeInterval) {
        trendDirection *= -1;
        trendCounter = 0;
      }

      const trend = trendDirection * (Math.random() * 2 + 0.5);
      const volatility = Math.random() * 10;

      basePrice += trend;

      const open = basePrice + (Math.random() - 0.5) * 5;
      const close = open + trend + (Math.random() - 0.5) * 10;

      const high = Math.max(open, close) + Math.random() * volatility;
      const low = Math.min(open, close) - Math.random() * volatility;

      candles.push({
        timestamp: currentTime,
        open: Math.max(0.01, open),
        high: Math.max(0.01, high),
        low: Math.max(0.01, low),
        close: Math.max(0.01, close),
        volume: Math.floor(Math.random() * 10000) + 1000,
      });

      currentTime += intervalMs;
    }

    this.logger.debug('Mock candles generated', {
      count: candles.length,
      firstTimestamp: new Date(candles[0]?.timestamp).toISOString(),
      lastTimestamp: new Date(candles[candles.length - 1]?.timestamp).toISOString(),
    });

    return candles;
  }
}
