import { createLogger } from '@/utils/logger';
import {
  ExecutionConfig,
  ExecutionOrder,
  ExecutionResult,
  AccountState,
  ExecutionLog,
  TradeExecutor,
} from './types';

export class SimulatedExecutor implements TradeExecutor {
  private logger = createLogger('SimulatedExecutor');
  private balance: number;
  private initialBalance: number;
  private totalCommission = 0;
  private totalSlippage = 0;
  private executionLogs: ExecutionLog[] = [];
  private orderIdCounter = 0;
  private currentPositionSize = 0;
  private currentPositionValue = 0;

  constructor(private config: ExecutionConfig) {
    this.balance = config.initialBalance;
    this.initialBalance = config.initialBalance;

    this.logger.info('SimulatedExecutor initialized', {
      mode: config.mode,
      initialBalance: config.initialBalance.toFixed(2),
      slippagePercentage: config.slippagePercentage,
      commissionPercentage: config.commissionPercentage,
    });
  }

  async executeMarketOrder(order: ExecutionOrder): Promise<ExecutionResult> {
    try {
      if (!order.price) {
        throw new Error('Market order requires price');
      }

      const orderId = `order_${++this.orderIdCounter}`;
      const executedPrice = this.applySlippage(order.price, order.direction, 'entry');
      const executedSize = order.size;
      const commission = this.calculateCommission(executedPrice, executedSize);
      const slippage = Math.abs(executedPrice - order.price);
      const positionValue = executedPrice * executedSize;

      if (this.balance < commission) {
        this.logger.error('Insufficient balance for commission', {
          balance: this.balance.toFixed(2),
          requiredCommission: commission.toFixed(2),
        });

        return {
          orderId,
          executedPrice: 0,
          executedSize: 0,
          commission: 0,
          slippage: 0,
          timestamp: Date.now(),
          success: false,
          message: 'Insufficient balance for commission',
        };
      }

      this.balance -= commission;
      this.totalCommission += commission;
      this.totalSlippage += slippage;
      this.currentPositionSize = executedSize;
      this.currentPositionValue = positionValue;

      const log: ExecutionLog = {
        timestamp: Date.now(),
        orderId,
        type: 'OPEN',
        direction: order.direction,
        price: executedPrice,
        size: executedSize,
        commission,
        slippage,
        balance: this.balance,
      };

      this.executionLogs.push(log);

      this.logger.info('Market order executed', {
        orderId,
        direction: order.direction,
        requestedPrice: order.price.toFixed(2),
        executedPrice: executedPrice.toFixed(2),
        size: executedSize.toFixed(4),
        commission: commission.toFixed(2),
        slippage: slippage.toFixed(4),
        balance: this.balance.toFixed(2),
      });

      return {
        orderId,
        executedPrice,
        executedSize,
        commission,
        slippage,
        timestamp: log.timestamp,
        success: true,
      };
    } catch (error) {
      this.logger.error('Failed to execute market order', error);
      throw error;
    }
  }

  async closePosition(exitPrice: number, reason: string): Promise<ExecutionResult> {
    try {
      if (this.currentPositionSize === 0) {
        throw new Error('No position to close');
      }

      const orderId = `order_${++this.orderIdCounter}`;
      const direction = this.currentPositionSize > 0 ? 'LONG' : 'SHORT';
      const executedPrice = this.applySlippage(exitPrice, direction, 'exit');
      const executedSize = Math.abs(this.currentPositionSize);
      const commission = this.calculateCommission(executedPrice, executedSize);
      const slippage = Math.abs(executedPrice - exitPrice);

      this.balance -= commission;
      this.totalCommission += commission;
      this.totalSlippage += slippage;

      const log: ExecutionLog = {
        timestamp: Date.now(),
        orderId,
        type: 'CLOSE',
        direction: direction === 'LONG' ? 'LONG' : 'SHORT',
        price: executedPrice,
        size: executedSize,
        commission,
        slippage,
        balance: this.balance,
        reason,
      };

      this.executionLogs.push(log);

      this.logger.info('Position closed', {
        orderId,
        direction,
        requestedPrice: exitPrice.toFixed(2),
        executedPrice: executedPrice.toFixed(2),
        size: executedSize.toFixed(4),
        commission: commission.toFixed(2),
        slippage: slippage.toFixed(4),
        balance: this.balance.toFixed(2),
        reason,
      });

      this.currentPositionSize = 0;
      this.currentPositionValue = 0;

      return {
        orderId,
        executedPrice,
        executedSize,
        commission,
        slippage,
        timestamp: log.timestamp,
        success: true,
      };
    } catch (error) {
      this.logger.error('Failed to close position', error);
      throw error;
    }
  }

  getAccountState(): AccountState {
    const equity = this.balance;
    const margin = 0;
    const freeMargin = this.balance;
    const marginLevel = 0;

    return {
      balance: this.balance,
      equity,
      margin,
      freeMargin,
      marginLevel,
      totalCommission: this.totalCommission,
      totalSlippage: this.totalSlippage,
    };
  }

  getExecutionLogs(): ExecutionLog[] {
    return [...this.executionLogs];
  }

  reset(): void {
    this.balance = this.initialBalance;
    this.totalCommission = 0;
    this.totalSlippage = 0;
    this.executionLogs = [];
    this.orderIdCounter = 0;
    this.currentPositionSize = 0;
    this.currentPositionValue = 0;

    this.logger.info('SimulatedExecutor reset', {
      initialBalance: this.initialBalance.toFixed(2),
    });
  }

  private applySlippage(
    price: number,
    direction: 'LONG' | 'SHORT',
    type: 'entry' | 'exit'
  ): number {
    const slippageAmount = price * (this.config.slippagePercentage / 100);

    if (type === 'entry') {
      return direction === 'LONG' ? price + slippageAmount : price - slippageAmount;
    } else {
      return direction === 'LONG' ? price - slippageAmount : price + slippageAmount;
    }
  }

  private calculateCommission(price: number, size: number): number {
    const positionValue = price * size;
    return positionValue * (this.config.commissionPercentage / 100);
  }

  getBalance(): number {
    return this.balance;
  }

  getTotalCommission(): number {
    return this.totalCommission;
  }

  getTotalSlippage(): number {
    return this.totalSlippage;
  }

  hasPosition(): boolean {
    return this.currentPositionSize !== 0;
  }
}
