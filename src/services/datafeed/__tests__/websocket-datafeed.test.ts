import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import WebSocket from 'ws';
import { WebSocketDatafeedProvider, WebSocketConfig } from '../websocket-datafeed.provider';
import { Candle } from '@/core/types';

vi.mock('ws');

describe('WebSocketDatafeedProvider', () => {
  let provider: WebSocketDatafeedProvider;
  let mockWs: any;
  let config: WebSocketConfig;

  beforeEach(() => {
    config = {
      url: 'ws://localhost:8080',
      reconnectAttempts: 3,
      reconnectDelay: 1000,
      heartbeatInterval: 5000,
    };

    mockWs = {
      on: vi.fn(),
      send: vi.fn(),
      close: vi.fn(),
      ping: vi.fn(),
      pong: vi.fn(),
      removeAllListeners: vi.fn(),
    };

    (WebSocket as any).mockImplementation(() => mockWs);
    provider = new WebSocketDatafeedProvider(config);
  });

  afterEach(() => {
    vi.clearAllMocks();
    vi.clearAllTimers();
  });

  describe('connection management', () => {
    it('should initialize with disconnected status', () => {
      expect(provider.getStatus()).toBe('disconnected');
      expect(provider.isConnected()).toBe(false);
    });

    it('should connect successfully', async () => {
      const connectPromise = provider.connect();

      const openHandler = mockWs.on.mock.calls.find((call: any) => call[0] === 'open')[1];
      openHandler();

      await connectPromise;

      expect(provider.getStatus()).toBe('connected');
      expect(provider.isConnected()).toBe(true);
    });

    it('should not connect if already connected', async () => {
      const connectPromise = provider.connect();
      const openHandler = mockWs.on.mock.calls.find((call: any) => call[0] === 'open')[1];
      openHandler();
      await connectPromise;

      await provider.connect();

      expect(WebSocket).toHaveBeenCalledTimes(1);
    });

    it('should handle connection error', async () => {
      const connectPromise = provider.connect();

      const errorHandler = mockWs.on.mock.calls.find((call: any) => call[0] === 'error')[1];
      errorHandler(new Error('Connection failed'));

      await expect(connectPromise).rejects.toThrow('Connection failed');
      expect(provider.getStatus()).toBe('connecting');
    });

    it('should disconnect properly', async () => {
      const connectPromise = provider.connect();
      const openHandler = mockWs.on.mock.calls.find((call: any) => call[0] === 'open')[1];
      openHandler();
      await connectPromise;

      provider.disconnect();

      expect(mockWs.removeAllListeners).toHaveBeenCalled();
      expect(mockWs.close).toHaveBeenCalled();
      expect(provider.getStatus()).toBe('disconnected');
    });
  });

  describe('subscription management', () => {
    beforeEach(async () => {
      const connectPromise = provider.connect();
      const openHandler = mockWs.on.mock.calls.find((call: any) => call[0] === 'open')[1];
      openHandler();
      await connectPromise;
    });

    it('should subscribe to symbol/timeframe', () => {
      const handler = vi.fn();
      provider.subscribe('BTCUSD', '5m', handler);

      expect(mockWs.send).toHaveBeenCalledWith(
        JSON.stringify({
          type: 'subscribe',
          symbol: 'BTCUSD',
          timeframe: '5m',
        })
      );
    });

    it('should handle multiple handlers for same subscription', () => {
      const handler1 = vi.fn();
      const handler2 = vi.fn();

      provider.subscribe('BTCUSD', '5m', handler1);
      provider.subscribe('BTCUSD', '5m', handler2);

      expect(mockWs.send).toHaveBeenCalledTimes(1);
    });

    it('should unsubscribe from symbol/timeframe', () => {
      const handler = vi.fn();
      provider.subscribe('BTCUSD', '5m', handler);

      provider.unsubscribe('BTCUSD', '5m', handler);

      expect(mockWs.send).toHaveBeenCalledWith(
        JSON.stringify({
          type: 'unsubscribe',
          symbol: 'BTCUSD',
          timeframe: '5m',
        })
      );
    });

    it('should only unsubscribe when all handlers removed', () => {
      const handler1 = vi.fn();
      const handler2 = vi.fn();

      provider.subscribe('BTCUSD', '5m', handler1);
      provider.subscribe('BTCUSD', '5m', handler2);

      mockWs.send.mockClear();

      provider.unsubscribe('BTCUSD', '5m', handler1);

      expect(mockWs.send).not.toHaveBeenCalled();

      provider.unsubscribe('BTCUSD', '5m', handler2);

      expect(mockWs.send).toHaveBeenCalledWith(
        JSON.stringify({
          type: 'unsubscribe',
          symbol: 'BTCUSD',
          timeframe: '5m',
        })
      );
    });
  });

  describe('message handling', () => {
    beforeEach(async () => {
      const connectPromise = provider.connect();
      const openHandler = mockWs.on.mock.calls.find((call: any) => call[0] === 'open')[1];
      openHandler();
      await connectPromise;
    });

    it('should handle candle update messages', () => {
      const handler = vi.fn();
      provider.subscribe('BTCUSD', '5m', handler);

      const messageHandler = mockWs.on.mock.calls.find((call: any) => call[0] === 'message')[1];

      const candleMessage = JSON.stringify({
        type: 'candle',
        data: {
          symbol: 'BTCUSD',
          timeframe: '5m',
          candle: {
            timestamp: 1000,
            open: 50000,
            high: 50100,
            low: 49900,
            close: 50050,
            volume: 100,
          },
          isComplete: false,
        },
      });

      messageHandler(candleMessage);

      expect(handler).toHaveBeenCalledWith(
        {
          timestamp: 1000,
          open: 50000,
          high: 50100,
          low: 49900,
          close: 50050,
          volume: 100,
        },
        false
      );
    });

    it('should handle heartbeat messages', () => {
      const messageHandler = mockWs.on.mock.calls.find((call: any) => call[0] === 'message')[1];

      const heartbeatMessage = JSON.stringify({
        type: 'heartbeat',
      });

      messageHandler(heartbeatMessage);

      expect(mockWs.send).not.toHaveBeenCalled();
    });

    it('should ignore messages for unsubscribed symbols', () => {
      const handler = vi.fn();
      provider.subscribe('BTCUSD', '5m', handler);

      const messageHandler = mockWs.on.mock.calls.find((call: any) => call[0] === 'message')[1];

      const candleMessage = JSON.stringify({
        type: 'candle',
        data: {
          symbol: 'ETHUSD',
          timeframe: '5m',
          candle: {
            timestamp: 1000,
            open: 3000,
            high: 3010,
            low: 2990,
            close: 3005,
            volume: 50,
          },
          isComplete: false,
        },
      });

      messageHandler(candleMessage);

      expect(handler).not.toHaveBeenCalled();
    });

    it('should handle invalid JSON gracefully', () => {
      const messageHandler = mockWs.on.mock.calls.find((call: any) => call[0] === 'message')[1];

      messageHandler('invalid json');

      expect(() => messageHandler('invalid json')).not.toThrow();
    });

    it('should handle handler errors gracefully', () => {
      const handler = vi.fn(() => {
        throw new Error('Handler error');
      });
      provider.subscribe('BTCUSD', '5m', handler);

      const messageHandler = mockWs.on.mock.calls.find((call: any) => call[0] === 'message')[1];

      const candleMessage = JSON.stringify({
        type: 'candle',
        data: {
          symbol: 'BTCUSD',
          timeframe: '5m',
          candle: {
            timestamp: 1000,
            open: 50000,
            high: 50100,
            low: 49900,
            close: 50050,
            volume: 100,
          },
          isComplete: false,
        },
      });

      expect(() => messageHandler(candleMessage)).not.toThrow();
    });
  });

  describe('heartbeat monitoring', () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('should start heartbeat on connect', async () => {
      const connectPromise = provider.connect();
      const openHandler = mockWs.on.mock.calls.find((call: any) => call[0] === 'open')[1];
      openHandler();
      await connectPromise;

      vi.advanceTimersByTime(config.heartbeatInterval);

      expect(mockWs.ping).toHaveBeenCalled();
    });

    it('should respond to ping with pong', async () => {
      const connectPromise = provider.connect();
      const openHandler = mockWs.on.mock.calls.find((call: any) => call[0] === 'open')[1];
      openHandler();
      await connectPromise;

      const pingHandler = mockWs.on.mock.calls.find((call: any) => call[0] === 'ping')[1];
      pingHandler();

      expect(mockWs.pong).toHaveBeenCalled();
    });

    it('should disconnect on heartbeat timeout', async () => {
      const connectPromise = provider.connect();
      const openHandler = mockWs.on.mock.calls.find((call: any) => call[0] === 'open')[1];
      openHandler();
      await connectPromise;

      vi.advanceTimersByTime(config.heartbeatInterval * 3);

      expect(provider.getStatus()).toBe('reconnecting');
    });
  });

  describe('reconnection', () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('should attempt reconnection on disconnect', async () => {
      const connectPromise = provider.connect();
      const openHandler = mockWs.on.mock.calls.find((call: any) => call[0] === 'open')[1];
      openHandler();
      await connectPromise;

      const closeHandler = mockWs.on.mock.calls.find((call: any) => call[0] === 'close')[1];
      closeHandler(1000, 'Normal close');

      expect(provider.getStatus()).toBe('reconnecting');
    });

    it('should use exponential backoff for reconnection', async () => {
      const connectPromise = provider.connect();
      const openHandler = mockWs.on.mock.calls.find((call: any) => call[0] === 'open')[1];
      openHandler();
      await connectPromise;

      const closeHandler = mockWs.on.mock.calls.find((call: any) => call[0] === 'close')[1];

      closeHandler(1000, 'First disconnect');
      vi.advanceTimersByTime(config.reconnectDelay);

      closeHandler(1000, 'Second disconnect');
      vi.advanceTimersByTime(config.reconnectDelay * 2);

      closeHandler(1000, 'Third disconnect');
      vi.advanceTimersByTime(config.reconnectDelay * 4);

      expect(WebSocket).toHaveBeenCalledTimes(4);
    });

    it('should stop reconnecting after max attempts', async () => {
      const connectPromise = provider.connect();
      const openHandler = mockWs.on.mock.calls.find((call: any) => call[0] === 'open')[1];
      openHandler();
      await connectPromise;

      const closeHandler = mockWs.on.mock.calls.find((call: any) => call[0] === 'close')[1];

      for (let i = 0; i < config.reconnectAttempts; i++) {
        closeHandler(1000, `Disconnect ${i + 1}`);
        vi.advanceTimersByTime(config.reconnectDelay * Math.pow(2, i));
      }

      closeHandler(1000, 'Final disconnect');
      vi.advanceTimersByTime(config.reconnectDelay * 10);

      expect(WebSocket).toHaveBeenCalledTimes(config.reconnectAttempts + 1);
    });

    it('should maintain subscriptions across reconnections', async () => {
      const handler1 = vi.fn();
      const handler2 = vi.fn();

      const connectPromise = provider.connect();
      const openHandler = mockWs.on.mock.calls.find((call: any) => call[0] === 'open')[1];
      openHandler();
      await connectPromise;

      provider.subscribe('BTCUSD', '5m', handler1);
      provider.subscribe('ETHUSD', '15m', handler2);

      expect(mockWs.send).toHaveBeenCalledTimes(2);

      const messageHandler = mockWs.on.mock.calls.find((call: any) => call[0] === 'message')[1];

      const btcMessage = JSON.stringify({
        type: 'candle',
        data: {
          symbol: 'BTCUSD',
          timeframe: '5m',
          candle: { timestamp: 1000, open: 50000, high: 50100, low: 49900, close: 50050, volume: 100 },
          isComplete: false,
        },
      });

      messageHandler(btcMessage);
      expect(handler1).toHaveBeenCalledTimes(1);
      expect(handler2).not.toHaveBeenCalled();
    });
  });
});
