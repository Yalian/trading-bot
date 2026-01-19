import { describe, it, expect, beforeEach } from 'vitest';
import { DatafeedService } from '../datafeed.service';
import { MockDatafeedProvider } from '../mock-datafeed.provider';
import { DatafeedConfig, HistoricalDataRequest } from '../types';
import { Candle } from '@/core/types';

describe('DatafeedService', () => {
  let datafeedService: DatafeedService;
  let mockProvider: MockDatafeedProvider;
  let config: DatafeedConfig;

  beforeEach(() => {
    config = {
      baseUrl: 'https://mock.api.com',
      timeout: 5000,
      maxRetries: 3,
      retryDelay: 1000,
      cacheEnabled: true,
      cacheTTL: 60000,
    };

    mockProvider = new MockDatafeedProvider();
    datafeedService = new DatafeedService(mockProvider, config);
  });

  describe('fetchHistoricalData', () => {
    it('should fetch historical data successfully', async () => {
      const request: HistoricalDataRequest = {
        symbol: 'XAUUSD',
        timeframe: '3',
        startDate: new Date('2026-01-01'),
        endDate: new Date('2026-01-02'),
      };

      const response = await datafeedService.fetchHistoricalData(request);

      expect(response).toBeDefined();
      expect(response.data).toBeDefined();
      expect(Array.isArray(response.data)).toBe(true);
      expect(response.data.length).toBeGreaterThan(0);
      expect(response.timestamp).toBeGreaterThan(0);
      expect(typeof response.cached).toBe('boolean');
    });

    it('should return candles with valid OHLCV data', async () => {
      const request: HistoricalDataRequest = {
        symbol: 'BTCUSD',
        timeframe: '5',
        startDate: new Date('2026-01-01'),
        endDate: new Date('2026-01-02'),
      };

      const response = await datafeedService.fetchHistoricalData(request);

      response.data.forEach((candle) => {
        expect(candle).toHaveProperty('timestamp');
        expect(candle).toHaveProperty('open');
        expect(candle).toHaveProperty('high');
        expect(candle).toHaveProperty('low');
        expect(candle).toHaveProperty('close');
        expect(candle).toHaveProperty('volume');

        expect(candle.timestamp).toBeGreaterThan(0);
        expect(candle.open).toBeGreaterThan(0);
        expect(candle.high).toBeGreaterThan(0);
        expect(candle.low).toBeGreaterThan(0);
        expect(candle.close).toBeGreaterThan(0);
        expect(candle.volume).toBeGreaterThanOrEqual(0);

        expect(candle.high).toBeGreaterThanOrEqual(candle.low);
        expect(candle.high).toBeGreaterThanOrEqual(candle.open);
        expect(candle.high).toBeGreaterThanOrEqual(candle.close);
        expect(candle.low).toBeLessThanOrEqual(candle.open);
        expect(candle.low).toBeLessThanOrEqual(candle.close);
      });
    });

    it('should respect limit parameter', async () => {
      const request: HistoricalDataRequest = {
        symbol: 'ETHUSD',
        timeframe: '3',
        startDate: new Date('2026-01-01'),
        endDate: new Date('2026-01-10'),
        limit: 50,
      };

      const response = await datafeedService.fetchHistoricalData(request);

      expect(response.data.length).toBeLessThanOrEqual(50);
    });

    it('should return candles in chronological order', async () => {
      const request: HistoricalDataRequest = {
        symbol: 'XAUUSD',
        timeframe: '3',
        startDate: new Date('2026-01-01'),
        endDate: new Date('2026-01-02'),
      };

      const response = await datafeedService.fetchHistoricalData(request);

      for (let i = 1; i < response.data.length; i++) {
        expect(response.data[i].timestamp).toBeGreaterThan(
          response.data[i - 1].timestamp
        );
      }
    });
  });

  describe('caching', () => {
    it('should cache data when caching is enabled', async () => {
      const request: HistoricalDataRequest = {
        symbol: 'XAUUSD',
        timeframe: '3',
        startDate: new Date('2026-01-01'),
        endDate: new Date('2026-01-02'),
      };

      const response1 = await datafeedService.fetchHistoricalData(request);
      expect(response1.cached).toBe(false);

      const response2 = await datafeedService.fetchHistoricalData(request);
      expect(response2.cached).toBe(true);

      expect(response1.data.length).toBe(response2.data.length);
    });

    it('should not cache when caching is disabled', async () => {
      const noCacheConfig: DatafeedConfig = {
        ...config,
        cacheEnabled: false,
      };

      const serviceNoCaching = new DatafeedService(mockProvider, noCacheConfig);

      const request: HistoricalDataRequest = {
        symbol: 'XAUUSD',
        timeframe: '3',
        startDate: new Date('2026-01-01'),
        endDate: new Date('2026-01-02'),
      };

      const response1 = await serviceNoCaching.fetchHistoricalData(request);
      expect(response1.cached).toBe(false);

      const response2 = await serviceNoCaching.fetchHistoricalData(request);
      expect(response2.cached).toBe(false);
    });

    it('should clear cache', async () => {
      const request: HistoricalDataRequest = {
        symbol: 'XAUUSD',
        timeframe: '3',
        startDate: new Date('2026-01-01'),
        endDate: new Date('2026-01-02'),
      };

      await datafeedService.fetchHistoricalData(request);
      expect(datafeedService.getCacheSize()).toBe(1);

      datafeedService.clearCache();
      expect(datafeedService.getCacheSize()).toBe(0);

      const response = await datafeedService.fetchHistoricalData(request);
      expect(response.cached).toBe(false);
    });

    it('should cache different requests separately', async () => {
      const request1: HistoricalDataRequest = {
        symbol: 'XAUUSD',
        timeframe: '3',
        startDate: new Date('2026-01-01'),
        endDate: new Date('2026-01-02'),
      };

      const request2: HistoricalDataRequest = {
        symbol: 'BTCUSD',
        timeframe: '5',
        startDate: new Date('2026-01-01'),
        endDate: new Date('2026-01-02'),
      };

      await datafeedService.fetchHistoricalData(request1);
      await datafeedService.fetchHistoricalData(request2);

      expect(datafeedService.getCacheSize()).toBe(2);
    });
  });

  describe('data validation', () => {
    it('should validate correct candle data', () => {
      const validCandles: Candle[] = [
        {
          timestamp: Date.now(),
          open: 2000,
          high: 2010,
          low: 1990,
          close: 2005,
          volume: 1000,
        },
        {
          timestamp: Date.now() + 180000,
          open: 2005,
          high: 2015,
          low: 2000,
          close: 2010,
          volume: 1500,
        },
      ];

      const isValid = datafeedService.validateData(validCandles);
      expect(isValid).toBe(true);
    });

    it('should reject empty candle array', () => {
      const isValid = datafeedService.validateData([]);
      expect(isValid).toBe(false);
    });

    it('should reject candles with high < low', () => {
      const invalidCandles: Candle[] = [
        {
          timestamp: Date.now(),
          open: 2000,
          high: 1990,
          low: 2010,
          close: 2005,
          volume: 1000,
        },
      ];

      const isValid = datafeedService.validateData(invalidCandles);
      expect(isValid).toBe(false);
    });

    it('should reject candles with negative values', () => {
      const invalidCandles: Candle[] = [
        {
          timestamp: Date.now(),
          open: -2000,
          high: 2010,
          low: 1990,
          close: 2005,
          volume: 1000,
        },
      ];

      const isValid = datafeedService.validateData(invalidCandles);
      expect(isValid).toBe(false);
    });

    it('should reject candles not in chronological order', () => {
      const invalidCandles: Candle[] = [
        {
          timestamp: Date.now() + 180000,
          open: 2005,
          high: 2015,
          low: 2000,
          close: 2010,
          volume: 1500,
        },
        {
          timestamp: Date.now(),
          open: 2000,
          high: 2010,
          low: 1990,
          close: 2005,
          volume: 1000,
        },
      ];

      const isValid = datafeedService.validateData(invalidCandles);
      expect(isValid).toBe(false);
    });

    it('should reject candles with open/close outside high/low range', () => {
      const invalidCandles: Candle[] = [
        {
          timestamp: Date.now(),
          open: 2020,
          high: 2010,
          low: 1990,
          close: 2005,
          volume: 1000,
        },
      ];

      const isValid = datafeedService.validateData(invalidCandles);
      expect(isValid).toBe(false);
    });

    it('should reject candles with missing properties', () => {
      const invalidCandles: any[] = [
        {
          timestamp: Date.now(),
          open: 2000,
          high: 2010,
          volume: 1000,
        },
      ];

      const isValid = datafeedService.validateData(invalidCandles);
      expect(isValid).toBe(false);
    });
  });

  describe('rate limiting', () => {
    it('should track rate limit info', () => {
      const rateLimitInfo = datafeedService.getRateLimitInfo();

      expect(rateLimitInfo).toHaveProperty('remaining');
      expect(rateLimitInfo).toHaveProperty('limit');
      expect(rateLimitInfo).toHaveProperty('resetTime');
      expect(rateLimitInfo.remaining).toBeGreaterThanOrEqual(0);
      expect(rateLimitInfo.limit).toBeGreaterThan(0);
    });

    it('should update rate limit after requests', async () => {
      const initialInfo = datafeedService.getRateLimitInfo();
      const initialRemaining = initialInfo.remaining;

      const request: HistoricalDataRequest = {
        symbol: 'XAUUSD',
        timeframe: '3',
        startDate: new Date('2026-01-01'),
        endDate: new Date('2026-01-02'),
      };

      await datafeedService.fetchHistoricalData(request);

      const updatedInfo = datafeedService.getRateLimitInfo();
      expect(updatedInfo.remaining).toBeLessThan(initialRemaining);
    });

    it('should allow setting custom rate limits', () => {
      const newLimit = 50;
      const resetTime = Date.now() + 120000;

      datafeedService.setRateLimit(newLimit, resetTime);

      const rateLimitInfo = datafeedService.getRateLimitInfo();
      expect(rateLimitInfo.limit).toBe(newLimit);
      expect(rateLimitInfo.remaining).toBe(newLimit);
      expect(rateLimitInfo.resetTime).toBe(resetTime);
    });
  });

  describe('MockDatafeedProvider', () => {
    it('should generate mock data', async () => {
      const request: HistoricalDataRequest = {
        symbol: 'XAUUSD',
        timeframe: '3',
        startDate: new Date('2026-01-01'),
        endDate: new Date('2026-01-02'),
      };

      const response = await mockProvider.fetchHistoricalData(request);

      expect(response.data).toBeDefined();
      expect(response.data.length).toBeGreaterThan(0);
      expect(response.timestamp).toBeGreaterThan(0);
    });

    it('should generate realistic price movements', async () => {
      const request: HistoricalDataRequest = {
        symbol: 'XAUUSD',
        timeframe: '3',
        startDate: new Date('2026-01-01'),
        endDate: new Date('2026-01-02'),
      };

      const response = await mockProvider.fetchHistoricalData(request);

      response.data.forEach((candle, index) => {
        if (index > 0) {
          const prevClose = response.data[index - 1].close;
          const priceDiff = Math.abs(candle.open - prevClose);
          expect(priceDiff).toBeLessThan(100);
        }
      });
    });

    it('should validate mock data', () => {
      const candles: Candle[] = [
        {
          timestamp: Date.now(),
          open: 2000,
          high: 2010,
          low: 1990,
          close: 2005,
          volume: 1000,
        },
      ];

      const isValid = mockProvider.validateData(candles);
      expect(isValid).toBe(true);
    });
  });
});
