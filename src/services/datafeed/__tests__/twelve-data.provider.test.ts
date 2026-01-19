import { describe, it, expect, beforeEach, vi } from 'vitest';
import axios from 'axios';
import { TwelveDataProvider } from '../twelve-data.provider';
import { HistoricalDataRequest } from '../types';

vi.mock('axios');

describe('TwelveDataProvider', () => {
  let provider: TwelveDataProvider;
  let mockAxiosCreate: ReturnType<typeof vi.fn>;
  let mockGet: ReturnType<typeof vi.fn>;

  const mockCandle = {
    datetime: '2024-01-01 10:00:00',
    open: '2050.00',
    high: '2055.00',
    low: '2048.00',
    close: '2053.00',
  };

  beforeEach(() => {
    vi.clearAllMocks();

    mockGet = vi.fn();
    mockAxiosCreate = {
      get: mockGet,
    };

    (axios.create as ReturnType<typeof vi.fn>).mockReturnValue(mockAxiosCreate);

    provider = new TwelveDataProvider({
      apiKey: 'test-api-key',
    });
  });

  describe('initialization', () => {
    it('should initialize with correct configuration', () => {
      expect(axios.create).toHaveBeenCalledWith({
        baseURL: 'https://api.twelvedata.com',
        timeout: 30000,
        headers: {
          'Content-Type': 'application/json',
        },
      });
    });

    it('should use custom baseUrl if provided', () => {
      new TwelveDataProvider({
        apiKey: 'test-key',
        baseUrl: 'https://custom.api.com',
      });

      expect(axios.create).toHaveBeenCalledWith(
        expect.objectContaining({
          baseURL: 'https://custom.api.com',
        })
      );
    });
  });

  describe('fetchHistoricalData', () => {
    it('should fetch historical data successfully', async () => {
      const mockResponse = {
        data: {
          meta: {
            symbol: 'XAU/USD',
            interval: '1min',
          },
          values: [
            {
              datetime: '2024-01-01 10:00:00',
              open: '2050.00',
              high: '2055.00',
              low: '2048.00',
              close: '2053.00',
              volume: '1000',
            },
            {
              datetime: '2024-01-01 10:01:00',
              open: '2053.00',
              high: '2058.00',
              low: '2052.00',
              close: '2056.00',
              volume: '1200',
            },
          ],
          status: 'ok',
        },
        headers: {},
      };

      mockGet.mockResolvedValue(mockResponse);

      const request: HistoricalDataRequest = {
        symbol: 'XAUUSD',
        timeframe: '1m',
        startDate: new Date('2024-01-01'),
        endDate: new Date('2024-01-02'),
      };

      const result = await provider.fetchHistoricalData(request);

      expect(result.data).toHaveLength(2);
      expect(result.data[0]).toEqual({
        timestamp: new Date('2024-01-01 10:00:00').getTime(),
        open: 2050.0,
        high: 2055.0,
        low: 2048.0,
        close: 2053.0,
        volume: 1000,
      });
      expect(result.cached).toBe(false);
    });

    it('should convert symbol format correctly', async () => {
      mockGet.mockResolvedValue({
        data: {
          meta: { symbol: 'XAU/USD', interval: '1min' },
          values: [
            {
              datetime: '2024-01-01 10:00:00',
              open: '2050.00',
              high: '2055.00',
              low: '2048.00',
              close: '2053.00',
            },
          ],
          status: 'ok',
        },
        headers: {},
      });

      await provider.fetchHistoricalData({
        symbol: 'XAUUSD',
        timeframe: '1m',
        startDate: new Date('2024-01-01'),
        endDate: new Date('2024-01-02'),
      });

      expect(mockGet).toHaveBeenCalledWith(
        '/time_series',
        expect.objectContaining({
          params: expect.objectContaining({
            symbol: 'XAU/USD',
          }),
        })
      );
    });

    it('should convert timeframe to interval correctly', async () => {
      mockGet.mockResolvedValue({
        data: {
          meta: { symbol: 'XAU/USD', interval: '5min' },
          values: [mockCandle],
          status: 'ok',
        },
        headers: {},
      });

      await provider.fetchHistoricalData({
        symbol: 'XAUUSD',
        timeframe: '5m',
        startDate: new Date('2024-01-01'),
        endDate: new Date('2024-01-02'),
      });

      expect(mockGet).toHaveBeenCalledWith(
        '/time_series',
        expect.objectContaining({
          params: expect.objectContaining({
            interval: '5min',
          }),
        })
      );
    });

    it('should include API key in request', async () => {
      mockGet.mockResolvedValue({
        data: {
          meta: { symbol: 'XAU/USD', interval: '1min' },
          values: [mockCandle],
          status: 'ok',
        },
        headers: {},
      });

      await provider.fetchHistoricalData({
        symbol: 'XAUUSD',
        timeframe: '1m',
        startDate: new Date('2024-01-01'),
        endDate: new Date('2024-01-02'),
      });

      expect(mockGet).toHaveBeenCalledWith(
        '/time_series',
        expect.objectContaining({
          params: expect.objectContaining({
            apikey: 'test-api-key',
          }),
        })
      );
    });

    it('should handle API error responses', async () => {
      mockGet.mockResolvedValue({
        data: {
          status: 'error',
          message: 'Invalid API key',
        },
        headers: {},
      });

      await expect(
        provider.fetchHistoricalData({
          symbol: 'XAUUSD',
          timeframe: '1m',
          startDate: new Date('2024-01-01'),
          endDate: new Date('2024-01-02'),
        })
      ).rejects.toThrow('Twelve Data API error: Invalid API key');
    });

    it('should handle rate limit errors (429)', async () => {
      const error = {
        response: {
          status: 429,
        },
        isAxiosError: true,
      };

      mockGet.mockRejectedValue(error);
      (axios.isAxiosError as ReturnType<typeof vi.fn>).mockReturnValue(true);

      await expect(
        provider.fetchHistoricalData({
          symbol: 'XAUUSD',
          timeframe: '1m',
          startDate: new Date('2024-01-01'),
          endDate: new Date('2024-01-02'),
        })
      ).rejects.toThrow('Rate limit exceeded');
    });

    it('should handle unauthorized errors (401)', async () => {
      const error = {
        response: {
          status: 401,
        },
        isAxiosError: true,
      };

      mockGet.mockRejectedValue(error);
      (axios.isAxiosError as ReturnType<typeof vi.fn>).mockReturnValue(true);

      await expect(
        provider.fetchHistoricalData({
          symbol: 'XAUUSD',
          timeframe: '1m',
          startDate: new Date('2024-01-01'),
          endDate: new Date('2024-01-02'),
        })
      ).rejects.toThrow('Invalid API key or unauthorized access');
    });

    it('should handle not found errors (404)', async () => {
      const error = {
        response: {
          status: 404,
        },
        isAxiosError: true,
      };

      mockGet.mockRejectedValue(error);
      (axios.isAxiosError as ReturnType<typeof vi.fn>).mockReturnValue(true);

      await expect(
        provider.fetchHistoricalData({
          symbol: 'XAUUSD',
          timeframe: '1m',
          startDate: new Date('2024-01-01'),
          endDate: new Date('2024-01-02'),
        })
      ).rejects.toThrow('Symbol XAUUSD not found');
    });

    it('should respect limit parameter', async () => {
      mockGet.mockResolvedValue({
        data: {
          meta: { symbol: 'XAU/USD', interval: '1min' },
          values: [mockCandle],
          status: 'ok',
        },
        headers: {},
      });

      await provider.fetchHistoricalData({
        symbol: 'XAUUSD',
        timeframe: '1m',
        startDate: new Date('2024-01-01'),
        endDate: new Date('2024-01-02'),
        limit: 100,
      });

      expect(mockGet).toHaveBeenCalledWith(
        '/time_series',
        expect.objectContaining({
          params: expect.objectContaining({
            outputsize: '100',
          }),
        })
      );
    });

    it('should cap limit at 5000', async () => {
      mockGet.mockResolvedValue({
        data: {
          meta: { symbol: 'XAU/USD', interval: '1min' },
          values: [mockCandle],
          status: 'ok',
        },
        headers: {},
      });

      await provider.fetchHistoricalData({
        symbol: 'XAUUSD',
        timeframe: '1m',
        startDate: new Date('2024-01-01'),
        endDate: new Date('2024-01-02'),
        limit: 10000,
      });

      expect(mockGet).toHaveBeenCalledWith(
        '/time_series',
        expect.objectContaining({
          params: expect.objectContaining({
            outputsize: '5000',
          }),
        })
      );
    });
  });

  describe('validateData', () => {
    it('should validate correct data', () => {
      const validData = [
        {
          timestamp: 1000,
          open: 2050,
          high: 2055,
          low: 2048,
          close: 2053,
          volume: 1000,
        },
        {
          timestamp: 2000,
          open: 2053,
          high: 2058,
          low: 2052,
          close: 2056,
          volume: 1200,
        },
      ];

      expect(provider.validateData(validData)).toBe(true);
    });

    it('should reject empty array', () => {
      expect(provider.validateData([])).toBe(false);
    });

    it('should reject invalid high/low relationship', () => {
      const invalidData = [
        {
          timestamp: 1000,
          open: 2050,
          high: 2045, // High less than low
          low: 2048,
          close: 2053,
          volume: 1000,
        },
      ];

      expect(provider.validateData(invalidData)).toBe(false);
    });

    it('should reject negative prices', () => {
      const invalidData = [
        {
          timestamp: 1000,
          open: -2050,
          high: 2055,
          low: 2048,
          close: 2053,
          volume: 1000,
        },
      ];

      expect(provider.validateData(invalidData)).toBe(false);
    });

    it('should reject zero prices', () => {
      const invalidData = [
        {
          timestamp: 1000,
          open: 0,
          high: 2055,
          low: 2048,
          close: 2053,
          volume: 1000,
        },
      ];

      expect(provider.validateData(invalidData)).toBe(false);
    });

    it('should reject out-of-order timestamps', () => {
      const invalidData = [
        {
          timestamp: 2000,
          open: 2050,
          high: 2055,
          low: 2048,
          close: 2053,
          volume: 1000,
        },
        {
          timestamp: 1000, // Earlier than previous
          open: 2053,
          high: 2058,
          low: 2052,
          close: 2056,
          volume: 1200,
        },
      ];

      expect(provider.validateData(invalidData)).toBe(false);
    });

    it('should reject high below open', () => {
      const invalidData = [
        {
          timestamp: 1000,
          open: 2055,
          high: 2050, // High below open
          low: 2045,
          close: 2053,
          volume: 1000,
        },
      ];

      expect(provider.validateData(invalidData)).toBe(false);
    });

    it('should reject low above close', () => {
      const invalidData = [
        {
          timestamp: 1000,
          open: 2050,
          high: 2055,
          low: 2054, // Low above close
          close: 2053,
          volume: 1000,
        },
      ];

      expect(provider.validateData(invalidData)).toBe(false);
    });
  });

  describe('getRateLimitInfo', () => {
    it('should return rate limit info', () => {
      const info = provider.getRateLimitInfo();

      expect(info).toHaveProperty('remaining');
      expect(info).toHaveProperty('limit');
      expect(info).toHaveProperty('resetTime');
      expect(info.limit).toBe(8); // Free tier limit
    });

    it('should return a copy of rate limit info', () => {
      const info1 = provider.getRateLimitInfo();
      const info2 = provider.getRateLimitInfo();

      expect(info1).not.toBe(info2);
      expect(info1).toEqual(info2);
    });
  });

  describe('symbol conversion', () => {
    it('should handle XAU/USD format', async () => {
      mockGet.mockResolvedValue({
        data: {
          meta: { symbol: 'XAU/USD', interval: '1min' },
          values: [mockCandle],
          status: 'ok',
        },
        headers: {},
      });

      await provider.fetchHistoricalData({
        symbol: 'XAU/USD',
        timeframe: '1m',
        startDate: new Date('2024-01-01'),
        endDate: new Date('2024-01-02'),
      });

      expect(mockGet).toHaveBeenCalledWith(
        '/time_series',
        expect.objectContaining({
          params: expect.objectContaining({
            symbol: 'XAU/USD',
          }),
        })
      );
    });

    it('should convert XAU-USD to XAU/USD', async () => {
      mockGet.mockResolvedValue({
        data: {
          meta: { symbol: 'XAU/USD', interval: '1min' },
          values: [mockCandle],
          status: 'ok',
        },
        headers: {},
      });

      await provider.fetchHistoricalData({
        symbol: 'XAU-USD',
        timeframe: '1m',
        startDate: new Date('2024-01-01'),
        endDate: new Date('2024-01-02'),
      });

      expect(mockGet).toHaveBeenCalledWith(
        '/time_series',
        expect.objectContaining({
          params: expect.objectContaining({
            symbol: 'XAU/USD',
          }),
        })
      );
    });
  });

  describe('timeframe conversion', () => {
    it('should convert 3m to 3min', async () => {
      mockGet.mockResolvedValue({
        data: {
          meta: { symbol: 'XAU/USD', interval: '3min' },
          values: [mockCandle],
          status: 'ok',
        },
        headers: {},
      });

      await provider.fetchHistoricalData({
        symbol: 'XAUUSD',
        timeframe: '3m',
        startDate: new Date('2024-01-01'),
        endDate: new Date('2024-01-02'),
      });

      expect(mockGet).toHaveBeenCalledWith(
        '/time_series',
        expect.objectContaining({
          params: expect.objectContaining({
            interval: '3min',
          }),
        })
      );
    });

    it('should convert 1h to 1h', async () => {
      mockGet.mockResolvedValue({
        data: {
          meta: { symbol: 'XAU/USD', interval: '1h' },
          values: [mockCandle],
          status: 'ok',
        },
        headers: {},
      });

      await provider.fetchHistoricalData({
        symbol: 'XAUUSD',
        timeframe: '1h',
        startDate: new Date('2024-01-01'),
        endDate: new Date('2024-01-02'),
      });

      expect(mockGet).toHaveBeenCalledWith(
        '/time_series',
        expect.objectContaining({
          params: expect.objectContaining({
            interval: '1h',
          }),
        })
      );
    });
  });
});
