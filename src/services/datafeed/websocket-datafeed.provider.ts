import WebSocket from 'ws';
import { Candle } from '@/core/types';
import { createLogger } from '@/utils/logger';

export interface WebSocketConfig {
  url: string;
  reconnectAttempts: number;
  reconnectDelay: number;
  heartbeatInterval: number;
}

export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'reconnecting';

export interface CandleUpdateHandler {
  (candle: Candle, isComplete: boolean): void;
}

export class WebSocketDatafeedProvider {
  private logger = createLogger('WebSocketDatafeed');
  private ws: WebSocket | null = null;
  private status: ConnectionStatus = 'disconnected';
  private reconnectAttempt = 0;
  private heartbeatTimer: NodeJS.Timeout | null = null;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private subscriptions: Map<string, CandleUpdateHandler[]> = new Map();
  private lastHeartbeat = 0;

  constructor(private config: WebSocketConfig) {}

  async connect(): Promise<void> {
    if (this.status === 'connected' || this.status === 'connecting') {
      this.logger.warn('Already connected or connecting');
      return;
    }

    this.status = 'connecting';
    this.logger.info('Connecting to WebSocket', { url: this.config.url });

    return new Promise((resolve, reject) => {
      try {
        this.ws = new WebSocket(this.config.url);

        this.ws.on('open', () => {
          this.status = 'connected';
          this.reconnectAttempt = 0;
          this.logger.info('WebSocket connected successfully');
          this.startHeartbeat();
          resolve();
        });

        this.ws.on('message', (data: WebSocket.Data) => {
          this.handleMessage(data);
        });

        this.ws.on('error', (error) => {
          this.logger.error('WebSocket error', error);
          if (this.status === 'connecting') {
            reject(error);
          }
        });

        this.ws.on('close', (code, reason) => {
          this.logger.warn('WebSocket closed', {
            code,
            reason: reason.toString(),
          });
          this.handleDisconnect();
        });

        this.ws.on('ping', () => {
          this.lastHeartbeat = Date.now();
          this.ws?.pong();
        });
      } catch (error) {
        this.logger.error('Failed to create WebSocket connection', error);
        this.status = 'disconnected';
        reject(error);
      }
    });
  }

  disconnect(): void {
    this.logger.info('Disconnecting WebSocket');
    this.stopHeartbeat();

    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    if (this.ws) {
      this.ws.removeAllListeners();
      this.ws.close();
      this.ws = null;
    }

    this.status = 'disconnected';
    this.subscriptions.clear();
  }

  subscribe(symbol: string, timeframe: string, handler: CandleUpdateHandler): void {
    const key = `${symbol}_${timeframe}`;
    const isFirstHandler = !this.subscriptions.has(key);

    if (!this.subscriptions.has(key)) {
      this.subscriptions.set(key, []);
    }

    this.subscriptions.get(key)!.push(handler);

    if (this.status === 'connected' && isFirstHandler) {
      this.sendSubscription(symbol, timeframe);
    }

    this.logger.info('Subscribed to candle updates', {
      symbol,
      timeframe,
      handlerCount: this.subscriptions.get(key)!.length,
    });
  }

  unsubscribe(symbol: string, timeframe: string, handler?: CandleUpdateHandler): void {
    const key = `${symbol}_${timeframe}`;

    if (handler) {
      const handlers = this.subscriptions.get(key);
      if (handlers) {
        const index = handlers.indexOf(handler);
        if (index > -1) {
          handlers.splice(index, 1);
        }

        if (handlers.length === 0) {
          this.subscriptions.delete(key);
          this.sendUnsubscription(symbol, timeframe);
        }
      }
    } else {
      this.subscriptions.delete(key);
      this.sendUnsubscription(symbol, timeframe);
    }

    this.logger.info('Unsubscribed from candle updates', {
      symbol,
      timeframe,
    });
  }

  getStatus(): ConnectionStatus {
    return this.status;
  }

  isConnected(): boolean {
    return this.status === 'connected';
  }

  private handleMessage(data: WebSocket.Data): void {
    try {
      const message = JSON.parse(data.toString());

      if (message.type === 'heartbeat') {
        this.lastHeartbeat = Date.now();
        return;
      }

      if (message.type === 'candle') {
        this.handleCandleUpdate(message.data);
      }
    } catch (error) {
      this.logger.error('Failed to parse WebSocket message', error);
    }
  }

  private handleCandleUpdate(data: any): void {
    const { symbol, timeframe, candle, isComplete } = data;
    const key = `${symbol}_${timeframe}`;

    const handlers = this.subscriptions.get(key);
    if (!handlers || handlers.length === 0) {
      return;
    }

    const candleData: Candle = {
      timestamp: candle.timestamp,
      open: candle.open,
      high: candle.high,
      low: candle.low,
      close: candle.close,
      volume: candle.volume,
    };

    handlers.forEach((handler) => {
      try {
        handler(candleData, isComplete);
      } catch (error) {
        this.logger.error('Error in candle update handler', error);
      }
    });
  }

  private handleDisconnect(): void {
    this.status = 'disconnected';
    this.stopHeartbeat();

    if (this.reconnectAttempt < this.config.reconnectAttempts) {
      this.reconnect();
    } else {
      this.logger.error('Max reconnect attempts reached', {
        attempts: this.reconnectAttempt,
      });
    }
  }

  private reconnect(): void {
    this.reconnectAttempt++;
    this.status = 'reconnecting';

    const delay = this.config.reconnectDelay * Math.pow(2, this.reconnectAttempt - 1);

    this.logger.info('Attempting to reconnect', {
      attempt: this.reconnectAttempt,
      maxAttempts: this.config.reconnectAttempts,
      delay,
    });

    this.reconnectTimer = setTimeout(() => {
      this.connect()
        .then(() => {
          this.resubscribeAll();
        })
        .catch((error) => {
          this.logger.error('Reconnection failed', error);
        });
    }, delay);
  }

  private resubscribeAll(): void {
    this.logger.info('Resubscribing to all symbols');

    this.subscriptions.forEach((handlers, key) => {
      const [symbol, timeframe] = key.split('_');
      this.sendSubscription(symbol, timeframe);
    });
  }

  private sendSubscription(symbol: string, timeframe: string): void {
    if (!this.ws || this.status !== 'connected') {
      return;
    }

    const message = JSON.stringify({
      type: 'subscribe',
      symbol,
      timeframe,
    });

    this.ws.send(message);
    this.logger.debug('Sent subscription message', { symbol, timeframe });
  }

  private sendUnsubscription(symbol: string, timeframe: string): void {
    if (!this.ws || this.status !== 'connected') {
      return;
    }

    const message = JSON.stringify({
      type: 'unsubscribe',
      symbol,
      timeframe,
    });

    this.ws.send(message);
    this.logger.debug('Sent unsubscription message', { symbol, timeframe });
  }

  private startHeartbeat(): void {
    this.lastHeartbeat = Date.now();

    this.heartbeatTimer = setInterval(() => {
      const timeSinceLastHeartbeat = Date.now() - this.lastHeartbeat;

      if (timeSinceLastHeartbeat > this.config.heartbeatInterval * 2) {
        this.logger.warn('Heartbeat timeout, reconnecting', {
          timeSinceLastHeartbeat,
        });
        this.handleDisconnect();
      } else if (this.ws && this.status === 'connected') {
        this.ws.ping();
      }
    }, this.config.heartbeatInterval);
  }

  private stopHeartbeat(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }
}
