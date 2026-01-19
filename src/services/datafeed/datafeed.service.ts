import { Candle } from '@/core/types';
import { createLogger } from '@/utils/logger';
import {
  DatafeedConfig,
  HistoricalDataRequest,
  DatafeedResponse,
  RateLimitInfo,
  IDatafeedProvider,
} from './types';

export class DatafeedService {
  private logger = createLogger('DatafeedService');
  private cache: Map<string, { data: Candle[]; timestamp: number }> = new Map();
  private rateLimitInfo: RateLimitInfo = {
    remaining: 100,
    limit: 100,
    resetTime: Date.now() + 60000,
  };

  constructor(
    private provider: IDatafeedProvider,
    private config: DatafeedConfig
  ) {}

  async fetchHistoricalData(
    request: HistoricalDataRequest
  ): Promise<DatafeedResponse<Candle[]>> {
    const cacheKey = this.generateCacheKey(request);

    if (this.config.cacheEnabled) {
      const cachedData = this.getFromCache(cacheKey);
      if (cachedData) {
        this.logger.debug('Returning cached historical data', {
          symbol: request.symbol,
          timeframe: request.timeframe,
          candleCount: cachedData.length,
        });

        return {
          data: cachedData,
          timestamp: Date.now(),
          cached: true,
        };
      }
    }

    this.logger.info('Fetching historical data from provider', {
      symbol: request.symbol,
      timeframe: request.timeframe,
      startDate: request.startDate.toISOString(),
      endDate: request.endDate.toISOString(),
    });

    await this.checkRateLimit();

    const response = await this.provider.fetchHistoricalData(request);

    if (!this.validateData(response.data)) {
      this.logger.error('Data validation failed', {
        symbol: request.symbol,
        candleCount: response.data.length,
      });
      throw new Error('Invalid data received from provider');
    }

    if (this.config.cacheEnabled) {
      this.saveToCache(cacheKey, response.data);
    }

    this.updateRateLimit();

    this.logger.info('Historical data fetched successfully', {
      symbol: request.symbol,
      candleCount: response.data.length,
      cached: false,
    });

    return response;
  }

  validateData(candles: Candle[]): boolean {
    if (!candles || candles.length === 0) {
      this.logger.warn('Empty candle data received');
      return false;
    }

    for (let i = 0; i < candles.length; i++) {
      const candle = candles[i];

      if (!this.isValidCandle(candle)) {
        this.logger.error('Invalid candle detected', {
          index: i,
          candle,
        });
        return false;
      }

      if (i > 0) {
        const prevCandle = candles[i - 1];
        if (candle.timestamp <= prevCandle.timestamp) {
          this.logger.error('Candles not in chronological order', {
            index: i,
            currentTimestamp: candle.timestamp,
            previousTimestamp: prevCandle.timestamp,
          });
          return false;
        }
      }
    }

    this.logger.debug('Data validation passed', {
      candleCount: candles.length,
    });

    return true;
  }

  private isValidCandle(candle: Candle): boolean {
    if (!candle) return false;

    if (
      typeof candle.timestamp !== 'number' ||
      candle.timestamp <= 0
    ) {
      return false;
    }

    if (
      typeof candle.open !== 'number' ||
      typeof candle.high !== 'number' ||
      typeof candle.low !== 'number' ||
      typeof candle.close !== 'number' ||
      typeof candle.volume !== 'number'
    ) {
      return false;
    }

    if (
      candle.open <= 0 ||
      candle.high <= 0 ||
      candle.low <= 0 ||
      candle.close <= 0 ||
      candle.volume < 0
    ) {
      return false;
    }

    if (candle.high < candle.low) {
      return false;
    }

    if (
      candle.high < candle.open ||
      candle.high < candle.close ||
      candle.low > candle.open ||
      candle.low > candle.close
    ) {
      return false;
    }

    return true;
  }

  private generateCacheKey(request: HistoricalDataRequest): string {
    return `${request.symbol}_${request.timeframe}_${request.startDate.getTime()}_${request.endDate.getTime()}`;
  }

  private getFromCache(key: string): Candle[] | null {
    const cached = this.cache.get(key);
    if (!cached) return null;

    const age = Date.now() - cached.timestamp;
    if (age > this.config.cacheTTL) {
      this.cache.delete(key);
      this.logger.debug('Cache entry expired', { key });
      return null;
    }

    return cached.data;
  }

  private saveToCache(key: string, data: Candle[]): void {
    this.cache.set(key, {
      data: [...data],
      timestamp: Date.now(),
    });

    this.logger.debug('Data saved to cache', {
      key,
      candleCount: data.length,
    });
  }

  clearCache(): void {
    const size = this.cache.size;
    this.cache.clear();
    this.logger.info('Cache cleared', { entriesCleared: size });
  }

  getCacheSize(): number {
    return this.cache.size;
  }

  private async checkRateLimit(): Promise<void> {
    const now = Date.now();

    if (now >= this.rateLimitInfo.resetTime) {
      this.rateLimitInfo.remaining = this.rateLimitInfo.limit;
      this.rateLimitInfo.resetTime = now + 60000;
    }

    if (this.rateLimitInfo.remaining <= 0) {
      const waitTime = this.rateLimitInfo.resetTime - now;
      this.logger.warn('Rate limit reached, waiting', {
        waitTimeMs: waitTime,
      });

      await new Promise((resolve) => setTimeout(resolve, waitTime));
      this.rateLimitInfo.remaining = this.rateLimitInfo.limit;
      this.rateLimitInfo.resetTime = Date.now() + 60000;
    }
  }

  private updateRateLimit(): void {
    this.rateLimitInfo.remaining = Math.max(
      0,
      this.rateLimitInfo.remaining - 1
    );

    this.logger.debug('Rate limit updated', {
      remaining: this.rateLimitInfo.remaining,
      limit: this.rateLimitInfo.limit,
    });
  }

  getRateLimitInfo(): RateLimitInfo {
    return { ...this.rateLimitInfo };
  }

  setRateLimit(limit: number, resetTime: number): void {
    this.rateLimitInfo.limit = limit;
    this.rateLimitInfo.remaining = limit;
    this.rateLimitInfo.resetTime = resetTime;

    this.logger.info('Rate limit configured', {
      limit,
      resetTime: new Date(resetTime).toISOString(),
    });
  }
}
