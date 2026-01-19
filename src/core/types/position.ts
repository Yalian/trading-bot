import { TradeDirection, OrderStatus } from './market';
import { ExitReason } from './strategy';

export interface Position {
  id: string;
  direction: TradeDirection;
  entryPrice: number;
  entryTimestamp: number;
  stopLoss: number;
  takeProfit: number;
  positionSize: number;
  status: PositionStatus;
  exitPrice?: number;
  exitTimestamp?: number;
  exitReason?: ExitReason;
  realizedPnL?: number;
  unrealizedPnL?: number;
}

export enum PositionStatus {
  OPEN = 'OPEN',
  CLOSED = 'CLOSED',
}

export interface Trade {
  id: string;
  pair: string;
  direction: TradeDirection;
  entryPrice: number;
  entryTimestamp: number;
  exitPrice: number;
  exitTimestamp: number;
  stopLoss: number;
  takeProfit: number;
  positionSize: number;
  realizedPnL: number;
  riskRewardRatio: number;
  exitReason: ExitReason;
  duration: number;
}

export interface Order {
  id: string;
  pair: string;
  direction: TradeDirection;
  type: string;
  price: number;
  size: number;
  stopLoss?: number;
  takeProfit?: number;
  status: OrderStatus;
  timestamp: number;
}
