import { SignalDirection } from '@/services/trading/types';

export interface ExecutionConfig {
  mode: 'simulated' | 'live';
  slippagePercentage: number;
  commissionPercentage: number;
  initialBalance: number;
}

export interface ExecutionOrder {
  type: 'MARKET' | 'LIMIT';
  direction: SignalDirection;
  symbol: string;
  size: number;
  price?: number;
  stopLoss?: number;
  takeProfit?: number;
}

export interface ExecutionResult {
  orderId: string;
  executedPrice: number;
  executedSize: number;
  commission: number;
  slippage: number;
  timestamp: number;
  success: boolean;
  message?: string;
}

export interface AccountState {
  balance: number;
  equity: number;
  margin: number;
  freeMargin: number;
  marginLevel: number;
  totalCommission: number;
  totalSlippage: number;
}

export interface ExecutionLog {
  timestamp: number;
  orderId: string;
  type: 'OPEN' | 'CLOSE';
  direction: SignalDirection;
  price: number;
  size: number;
  commission: number;
  slippage: number;
  balance: number;
  reason?: string;
}

export interface TradeExecutor {
  executeMarketOrder(order: ExecutionOrder): Promise<ExecutionResult>;
  closePosition(exitPrice: number, reason: string): Promise<ExecutionResult>;
  getAccountState(): AccountState;
  getExecutionLogs(): ExecutionLog[];
  reset(): void;
}
