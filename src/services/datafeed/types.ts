import { Candle } from '@/core/types';

export interface DatafeedConfig {
  apiKey?: string;
  apiSecret?: string;
  baseUrl: string;
  timeout: number;
  maxRetries: number;
  retryDelay: number;
  cacheEnabled: boolean;
  cacheTTL: number;
}

export interface HistoricalDataRequest {
  symbol: string;
  timeframe: string;
  startDate: Date;
  endDate: Date;
  limit?: number;
}

export interface DatafeedResponse<T> {
  data: T;
  timestamp: number;
  cached: boolean;
}

export interface RateLimitInfo {
  remaining: number;
  limit: number;
  resetTime: number;
}

export abstract class IDatafeedProvider {
  abstract fetchHistoricalData(
    request: HistoricalDataRequest
  ): Promise<DatafeedResponse<Candle[]>>;

  abstract validateData(candles: Candle[]): boolean;

  abstract getRateLimitInfo(): RateLimitInfo;
}
