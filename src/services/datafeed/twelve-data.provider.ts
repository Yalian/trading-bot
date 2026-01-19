import axios, { AxiosInstance } from 'axios';
import { Candle } from '@/core/types';
import { createLogger } from '@/utils/logger';
import {
  IDatafeedProvider,
  HistoricalDataRequest,
  DatafeedResponse,
  RateLimitInfo,
} from './types';

interface TwelveDataConfig {
  apiKey: string;
  baseUrl?: string;
  timeout?: number;
}

interface TwelveDataCandle {
  datetime: string;
  open: string;
  high: string;
  low: string;
  close: string;
  volume?: string;
}

interface TwelveDataResponse {
  meta: {
    symbol: string;
    interval: string;
    currency_base?: string;
    currency_quote?: string;
    type?: string;
  };
  values: TwelveDataCandle[];
  status: string;
}

interface TwelveDataErrorResponse {
  status: string;
  code?: number;
  message: string;
}

export class TwelveDataProvider extends IDatafeedProvider {
  private logger = createLogger('TwelveDataProvider');
  private client: AxiosInstance;
  private rateLimitInfo: RateLimitInfo = {
    remaining: 8,
    limit: 8,
    resetTime: Date.now() + 60000,
  };

  constructor(private config: TwelveDataConfig) {
    super();

    this.client = axios.create({
      baseURL: config.baseUrl || 'https://api.twelvedata.com',
      timeout: config.timeout || 30000,
      headers: {
        'Content-Type': 'application/json',
      },
    });

    this.logger.info('TwelveDataProvider initialized', {
      baseUrl: config.baseUrl || 'https://api.twelvedata.com',
    });
  }

  async fetchHistoricalData(
    request: HistoricalDataRequest
  ): Promise<DatafeedResponse<Candle[]>> {
    try {
      this.logger.info('Fetching historical data from Twelve Data', {
        symbol: request.symbol,
        timeframe: request.timeframe,
        startDate: request.startDate.toISOString(),
        endDate: request.endDate.toISOString(),
      });

      // Convert our timeframe format to Twelve Data format
      const interval = this.convertTimeframeToInterval(request.timeframe);

      // Calculate output size (number of candles to fetch)
      const outputSize = this.calculateOutputSize(request, interval);

      // Build query parameters
      const params: Record<string, string> = {
        symbol: this.convertSymbol(request.symbol),
        interval,
        apikey: this.config.apiKey,
        outputsize: outputSize.toString(),
        format: 'JSON',
        order: 'ASC', // Oldest first
      };

      // Add date range if specified
      if (request.startDate) {
        params.start_date = this.formatDate(request.startDate);
      }
      if (request.endDate) {
        params.end_date = this.formatDate(request.endDate);
      }

      // Make API request
      const response = await this.client.get<TwelveDataResponse | TwelveDataErrorResponse>(
        '/time_series',
        { params }
      );

      // Check for API errors
      if (response.data.status === 'error') {
        const errorData = response.data as TwelveDataErrorResponse;
        throw new Error(`Twelve Data API error: ${errorData.message}`);
      }

      const data = response.data as TwelveDataResponse;

      // Update rate limit info from headers if available
      this.updateRateLimitInfo(response.headers);

      // Convert Twelve Data format to our Candle format
      const candles = this.convertToCandles(data.values);

      // Validate data
      if (!this.validateData(candles)) {
        throw new Error('Invalid data received from Twelve Data API');
      }

      this.logger.info('Successfully fetched historical data', {
        symbol: request.symbol,
        candleCount: candles.length,
        firstCandle: candles[0]?.timestamp,
        lastCandle: candles[candles.length - 1]?.timestamp,
      });

      return {
        data: candles,
        timestamp: Date.now(),
        cached: false,
      };
    } catch (error) {
      this.logger.error('Failed to fetch historical data from Twelve Data', error);

      if (axios.isAxiosError(error)) {
        if (error.response?.status === 429) {
          throw new Error('Rate limit exceeded. Please wait before making more requests.');
        }
        if (error.response?.status === 401 || error.response?.status === 403) {
          throw new Error('Invalid API key or unauthorized access.');
        }
        if (error.response?.status === 404) {
          throw new Error(`Symbol ${request.symbol} not found.`);
        }
      }

      throw error;
    }
  }

  validateData(candles: Candle[]): boolean {
    if (!Array.isArray(candles) || candles.length === 0) {
      this.logger.warn('Data validation failed: empty or invalid array');
      return false;
    }

    // Check that all candles have required fields and valid values
    for (const candle of candles) {
      if (
        !candle.timestamp ||
        typeof candle.open !== 'number' ||
        typeof candle.high !== 'number' ||
        typeof candle.low !== 'number' ||
        typeof candle.close !== 'number' ||
        candle.open <= 0 ||
        candle.high <= 0 ||
        candle.low <= 0 ||
        candle.close <= 0 ||
        candle.high < candle.low ||
        candle.high < candle.open ||
        candle.high < candle.close ||
        candle.low > candle.open ||
        candle.low > candle.close
      ) {
        this.logger.warn('Data validation failed: invalid candle data', { candle });
        return false;
      }
    }

    // Check that candles are in chronological order
    for (let i = 1; i < candles.length; i++) {
      if (candles[i].timestamp <= candles[i - 1].timestamp) {
        this.logger.warn('Data validation failed: candles not in chronological order');
        return false;
      }
    }

    return true;
  }

  getRateLimitInfo(): RateLimitInfo {
    return { ...this.rateLimitInfo };
  }

  /**
   * Convert our symbol format to Twelve Data format
   */
  private convertSymbol(symbol: string): string {
    // Convert formats like XAUUSD, XAU-USD to XAU/USD
    const normalized = symbol.replace('-', '/').toUpperCase();

    // If no slash, try to infer (e.g., XAUUSD -> XAU/USD)
    if (!normalized.includes('/')) {
      // Common commodity pairs
      if (normalized.startsWith('XAU')) return 'XAU/USD';
      if (normalized.startsWith('XAG')) return 'XAG/USD';

      // For other pairs, assume last 3 chars are quote currency
      const base = normalized.slice(0, -3);
      const quote = normalized.slice(-3);
      return `${base}/${quote}`;
    }

    return normalized;
  }

  /**
   * Convert our timeframe format (e.g., "3m", "5m", "1h") to Twelve Data interval
   */
  private convertTimeframeToInterval(timeframe: string): string {
    const match = timeframe.match(/^(\d+)([mhd])$/i);
    if (!match) {
      throw new Error(`Invalid timeframe format: ${timeframe}`);
    }

    const [, value, unit] = match;
    const unitMap: Record<string, string> = {
      m: 'min',
      h: 'h',
      d: 'day',
    };

    return `${value}${unitMap[unit.toLowerCase()]}`;
  }

  /**
   * Calculate how many candles to request based on date range
   */
  private calculateOutputSize(request: HistoricalDataRequest, interval: string): number {
    if (request.limit) {
      return Math.min(request.limit, 5000); // Twelve Data max is 5000
    }

    // Calculate based on date range
    const diffMs = request.endDate.getTime() - request.startDate.getTime();
    const intervalMinutes = this.parseIntervalToMinutes(interval);
    const estimatedCandles = Math.ceil(diffMs / (intervalMinutes * 60 * 1000));

    // Cap at 5000 (Twelve Data limit)
    return Math.min(estimatedCandles, 5000);
  }

  /**
   * Parse interval string to minutes
   */
  private parseIntervalToMinutes(interval: string): number {
    const match = interval.match(/^(\d+)(min|h|day)$/);
    if (!match) return 1;

    const [, value, unit] = match;
    const num = parseInt(value, 10);

    switch (unit) {
      case 'min':
        return num;
      case 'h':
        return num * 60;
      case 'day':
        return num * 24 * 60;
      default:
        return 1;
    }
  }

  /**
   * Format date for Twelve Data API (YYYY-MM-DD HH:mm:ss or YYYY-MM-DD)
   */
  private formatDate(date: Date): string {
    return date.toISOString().split('T')[0]; // Just YYYY-MM-DD
  }

  /**
   * Convert Twelve Data candle format to our Candle type
   */
  private convertToCandles(values: TwelveDataCandle[]): Candle[] {
    return values.map((value) => ({
      timestamp: new Date(value.datetime).getTime(),
      open: parseFloat(value.open),
      high: parseFloat(value.high),
      low: parseFloat(value.low),
      close: parseFloat(value.close),
      volume: value.volume ? parseFloat(value.volume) : 0,
    }));
  }

  /**
   * Update rate limit info from response headers
   */
  private updateRateLimitInfo(headers: Record<string, string>): void {
    // Twelve Data doesn't provide rate limit headers in the standard way
    // We'll track it based on our known limits (8 per minute for free tier)

    // Decrement remaining
    this.rateLimitInfo.remaining = Math.max(0, this.rateLimitInfo.remaining - 1);

    // Reset if past reset time
    if (Date.now() >= this.rateLimitInfo.resetTime) {
      this.rateLimitInfo.remaining = this.rateLimitInfo.limit;
      this.rateLimitInfo.resetTime = Date.now() + 60000; // Reset in 1 minute
    }

    this.logger.debug('Rate limit info updated', {
      remaining: this.rateLimitInfo.remaining,
      limit: this.rateLimitInfo.limit,
      resetTime: new Date(this.rateLimitInfo.resetTime).toISOString(),
    });
  }
}
