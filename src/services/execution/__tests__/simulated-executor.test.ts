import { describe, it, expect, beforeEach } from 'vitest';
import { SimulatedExecutor } from '../simulated-executor';
import { ExecutionConfig, ExecutionOrder } from '../types';

describe('SimulatedExecutor', () => {
  let executor: SimulatedExecutor;
  let config: ExecutionConfig;

  beforeEach(() => {
    config = {
      mode: 'simulated',
      slippagePercentage: 0.05,
      commissionPercentage: 0.1,
      initialBalance: 10000,
    };

    executor = new SimulatedExecutor(config);
  });

  describe('initialization', () => {
    it('should initialize with correct configuration', () => {
      const state = executor.getAccountState();

      expect(state.balance).toBe(10000);
      expect(state.totalCommission).toBe(0);
      expect(state.totalSlippage).toBe(0);
      expect(executor.hasPosition()).toBe(false);
    });

    it('should start with empty execution logs', () => {
      expect(executor.getExecutionLogs()).toHaveLength(0);
    });
  });

  describe('executeMarketOrder', () => {
    it('should execute LONG market order successfully', async () => {
      const order: ExecutionOrder = {
        type: 'MARKET',
        direction: 'LONG',
        symbol: 'BTCUSD',
        size: 0.1,
        price: 2000,
      };

      const result = await executor.executeMarketOrder(order);

      expect(result.success).toBe(true);
      expect(result.orderId).toBeDefined();
      expect(result.executedPrice).toBeGreaterThan(2000);
      expect(result.executedSize).toBe(0.1);
      expect(result.commission).toBeGreaterThan(0);
      expect(result.slippage).toBeGreaterThan(0);
    });

    it('should execute SHORT market order successfully', async () => {
      const order: ExecutionOrder = {
        type: 'MARKET',
        direction: 'SHORT',
        symbol: 'BTCUSD',
        size: 0.1,
        price: 2000,
      };

      const result = await executor.executeMarketOrder(order);

      expect(result.success).toBe(true);
      expect(result.executedPrice).toBeLessThan(2000);
      expect(result.executedSize).toBe(0.1);
    });

    it('should apply slippage correctly for LONG entry', async () => {
      const order: ExecutionOrder = {
        type: 'MARKET',
        direction: 'LONG',
        symbol: 'BTCUSD',
        size: 0.1,
        price: 2000,
      };

      const result = await executor.executeMarketOrder(order);
      const expectedSlippage = 2000 * 0.0005;

      expect(result.executedPrice).toBe(2000 + expectedSlippage);
      expect(result.slippage).toBeCloseTo(expectedSlippage, 2);
    });

    it('should apply slippage correctly for SHORT entry', async () => {
      const order: ExecutionOrder = {
        type: 'MARKET',
        direction: 'SHORT',
        symbol: 'BTCUSD',
        size: 0.1,
        price: 2000,
      };

      const result = await executor.executeMarketOrder(order);
      const expectedSlippage = 2000 * 0.0005;

      expect(result.executedPrice).toBe(2000 - expectedSlippage);
      expect(result.slippage).toBeCloseTo(expectedSlippage, 2);
    });

    it('should calculate commission correctly', async () => {
      const order: ExecutionOrder = {
        type: 'MARKET',
        direction: 'LONG',
        symbol: 'BTCUSD',
        size: 0.1,
        price: 2000,
      };

      const result = await executor.executeMarketOrder(order);
      const positionValue = result.executedPrice * 0.1;
      const expectedCommission = positionValue * 0.001;

      expect(result.commission).toBeCloseTo(expectedCommission, 4);
    });

    it('should deduct commission from balance', async () => {
      const order: ExecutionOrder = {
        type: 'MARKET',
        direction: 'LONG',
        symbol: 'BTCUSD',
        size: 0.1,
        price: 2000,
      };

      const initialBalance = executor.getBalance();
      const result = await executor.executeMarketOrder(order);
      const newBalance = executor.getBalance();

      expect(newBalance).toBe(initialBalance - result.commission);
    });

    it('should update total commission', async () => {
      const order: ExecutionOrder = {
        type: 'MARKET',
        direction: 'LONG',
        symbol: 'BTCUSD',
        size: 0.1,
        price: 2000,
      };

      const result = await executor.executeMarketOrder(order);
      const state = executor.getAccountState();

      expect(state.totalCommission).toBe(result.commission);
    });

    it('should update total slippage', async () => {
      const order: ExecutionOrder = {
        type: 'MARKET',
        direction: 'LONG',
        symbol: 'BTCUSD',
        size: 0.1,
        price: 2000,
      };

      const result = await executor.executeMarketOrder(order);
      const state = executor.getAccountState();

      expect(state.totalSlippage).toBe(result.slippage);
    });

    it('should create execution log entry', async () => {
      const order: ExecutionOrder = {
        type: 'MARKET',
        direction: 'LONG',
        symbol: 'BTCUSD',
        size: 0.1,
        price: 2000,
      };

      await executor.executeMarketOrder(order);
      const logs = executor.getExecutionLogs();

      expect(logs).toHaveLength(1);
      expect(logs[0].type).toBe('OPEN');
      expect(logs[0].direction).toBe('LONG');
      expect(logs[0].orderId).toBeDefined();
      expect(logs[0].timestamp).toBeDefined();
    });

    it('should throw error if price not provided', async () => {
      const order: ExecutionOrder = {
        type: 'MARKET',
        direction: 'LONG',
        symbol: 'BTCUSD',
        size: 0.1,
      };

      await expect(executor.executeMarketOrder(order)).rejects.toThrow(
        'Market order requires price'
      );
    });

    it('should fail if insufficient balance for commission', async () => {
      const smallBalance = new SimulatedExecutor({
        ...config,
        initialBalance: 0.1,
      });

      const order: ExecutionOrder = {
        type: 'MARKET',
        direction: 'LONG',
        symbol: 'BTCUSD',
        size: 0.1,
        price: 2000,
      };

      const result = await smallBalance.executeMarketOrder(order);

      expect(result.success).toBe(false);
      expect(result.message).toContain('Insufficient balance');
    });

    it('should assign unique order IDs', async () => {
      const order: ExecutionOrder = {
        type: 'MARKET',
        direction: 'LONG',
        symbol: 'BTCUSD',
        size: 0.1,
        price: 2000,
      };

      const result1 = await executor.executeMarketOrder(order);
      await executor.closePosition(2010, 'Close first');
      const result2 = await executor.executeMarketOrder(order);

      expect(result1.orderId).not.toBe(result2.orderId);
    });
  });

  describe('closePosition', () => {
    beforeEach(async () => {
      const order: ExecutionOrder = {
        type: 'MARKET',
        direction: 'LONG',
        symbol: 'BTCUSD',
        size: 0.1,
        price: 2000,
      };
      await executor.executeMarketOrder(order);
    });

    it('should close LONG position successfully', async () => {
      const result = await executor.closePosition(2100, 'Take profit');

      expect(result.success).toBe(true);
      expect(result.orderId).toBeDefined();
      expect(result.executedPrice).toBeLessThan(2100);
      expect(result.executedSize).toBe(0.1);
      expect(executor.hasPosition()).toBe(false);
    });

    it('should apply slippage on exit for LONG position', async () => {
      const result = await executor.closePosition(2100, 'Exit');
      const expectedSlippage = 2100 * 0.0005;

      expect(result.executedPrice).toBe(2100 - expectedSlippage);
      expect(result.slippage).toBeCloseTo(expectedSlippage, 2);
    });

    it('should calculate commission on close', async () => {
      const result = await executor.closePosition(2100, 'Exit');
      const positionValue = result.executedPrice * 0.1;
      const expectedCommission = positionValue * 0.001;

      expect(result.commission).toBeCloseTo(expectedCommission, 4);
    });

    it('should deduct commission on close', async () => {
      const balanceBeforeClose = executor.getBalance();
      const result = await executor.closePosition(2100, 'Exit');
      const balanceAfterClose = executor.getBalance();

      expect(balanceAfterClose).toBe(balanceBeforeClose - result.commission);
    });

    it('should create execution log for close', async () => {
      await executor.closePosition(2100, 'Take profit');
      const logs = executor.getExecutionLogs();

      expect(logs).toHaveLength(2);
      expect(logs[1].type).toBe('CLOSE');
      expect(logs[1].reason).toBe('Take profit');
    });

    it('should throw error if no position to close', async () => {
      await executor.closePosition(2100, 'Close first');

      await expect(executor.closePosition(2100, 'Close again')).rejects.toThrow(
        'No position to close'
      );
    });

    it('should accumulate commission from open and close', async () => {
      const stateAfterOpen = executor.getAccountState();
      const commissionAfterOpen = stateAfterOpen.totalCommission;

      await executor.closePosition(2100, 'Exit');
      const stateAfterClose = executor.getAccountState();

      expect(stateAfterClose.totalCommission).toBeGreaterThan(commissionAfterOpen);
    });
  });

  describe('account state', () => {
    it('should return correct account state', () => {
      const state = executor.getAccountState();

      expect(state).toHaveProperty('balance');
      expect(state).toHaveProperty('equity');
      expect(state).toHaveProperty('margin');
      expect(state).toHaveProperty('freeMargin');
      expect(state).toHaveProperty('marginLevel');
      expect(state).toHaveProperty('totalCommission');
      expect(state).toHaveProperty('totalSlippage');
    });

    it('should update balance after trades', async () => {
      const initialState = executor.getAccountState();

      const order: ExecutionOrder = {
        type: 'MARKET',
        direction: 'LONG',
        symbol: 'BTCUSD',
        size: 0.1,
        price: 2000,
      };

      await executor.executeMarketOrder(order);
      await executor.closePosition(2100, 'Exit');

      const finalState = executor.getAccountState();

      expect(finalState.balance).not.toBe(initialState.balance);
      expect(finalState.totalCommission).toBeGreaterThan(0);
      expect(finalState.totalSlippage).toBeGreaterThan(0);
    });
  });

  describe('execution logs', () => {
    it('should return copy of logs', async () => {
      const order: ExecutionOrder = {
        type: 'MARKET',
        direction: 'LONG',
        symbol: 'BTCUSD',
        size: 0.1,
        price: 2000,
      };

      await executor.executeMarketOrder(order);

      const logs1 = executor.getExecutionLogs();
      const logs2 = executor.getExecutionLogs();

      expect(logs1).toEqual(logs2);
      expect(logs1).not.toBe(logs2);
    });

    it('should track all executions in order', async () => {
      const order1: ExecutionOrder = {
        type: 'MARKET',
        direction: 'LONG',
        symbol: 'BTCUSD',
        size: 0.1,
        price: 2000,
      };

      await executor.executeMarketOrder(order1);
      await executor.closePosition(2100, 'First exit');

      const order2: ExecutionOrder = {
        type: 'MARKET',
        direction: 'SHORT',
        symbol: 'BTCUSD',
        size: 0.1,
        price: 2050,
      };

      await executor.executeMarketOrder(order2);
      await executor.closePosition(2000, 'Second exit');

      const logs = executor.getExecutionLogs();

      expect(logs).toHaveLength(4);
      expect(logs[0].type).toBe('OPEN');
      expect(logs[0].direction).toBe('LONG');
      expect(logs[1].type).toBe('CLOSE');
      expect(logs[2].type).toBe('OPEN');
      expect(logs[2].direction).toBe('SHORT');
      expect(logs[3].type).toBe('CLOSE');
    });
  });

  describe('reset', () => {
    it('should reset to initial state', async () => {
      const order: ExecutionOrder = {
        type: 'MARKET',
        direction: 'LONG',
        symbol: 'BTCUSD',
        size: 0.1,
        price: 2000,
      };

      await executor.executeMarketOrder(order);
      await executor.closePosition(2100, 'Exit');

      executor.reset();

      const state = executor.getAccountState();
      const logs = executor.getExecutionLogs();

      expect(state.balance).toBe(config.initialBalance);
      expect(state.totalCommission).toBe(0);
      expect(state.totalSlippage).toBe(0);
      expect(logs).toHaveLength(0);
      expect(executor.hasPosition()).toBe(false);
    });
  });

  describe('edge cases', () => {
    it('should handle very small position sizes', async () => {
      const order: ExecutionOrder = {
        type: 'MARKET',
        direction: 'LONG',
        symbol: 'BTCUSD',
        size: 0.001,
        price: 2000,
      };

      const result = await executor.executeMarketOrder(order);

      expect(result.success).toBe(true);
      expect(result.commission).toBeGreaterThan(0);
    });

    it('should handle large position sizes', async () => {
      const largeBalance = new SimulatedExecutor({
        ...config,
        initialBalance: 1000000,
      });

      const order: ExecutionOrder = {
        type: 'MARKET',
        direction: 'LONG',
        symbol: 'BTCUSD',
        size: 10,
        price: 2000,
      };

      const result = await largeBalance.executeMarketOrder(order);

      expect(result.success).toBe(true);
      expect(result.executedSize).toBe(10);
    });

    it('should handle zero slippage configuration', async () => {
      const noSlippage = new SimulatedExecutor({
        ...config,
        slippagePercentage: 0,
      });

      const order: ExecutionOrder = {
        type: 'MARKET',
        direction: 'LONG',
        symbol: 'BTCUSD',
        size: 0.1,
        price: 2000,
      };

      const result = await noSlippage.executeMarketOrder(order);

      expect(result.executedPrice).toBe(2000);
      expect(result.slippage).toBe(0);
    });

    it('should handle zero commission configuration', async () => {
      const noCommission = new SimulatedExecutor({
        ...config,
        commissionPercentage: 0,
      });

      const order: ExecutionOrder = {
        type: 'MARKET',
        direction: 'LONG',
        symbol: 'BTCUSD',
        size: 0.1,
        price: 2000,
      };

      const result = await noCommission.executeMarketOrder(order);

      expect(result.commission).toBe(0);
    });

    it('should handle multiple consecutive opens and closes', async () => {
      for (let i = 0; i < 5; i++) {
        const order: ExecutionOrder = {
          type: 'MARKET',
          direction: i % 2 === 0 ? 'LONG' : 'SHORT',
          symbol: 'BTCUSD',
          size: 0.1,
          price: 2000 + i * 10,
        };

        await executor.executeMarketOrder(order);
        await executor.closePosition(2000 + i * 10 + 50, `Exit ${i + 1}`);
      }

      const logs = executor.getExecutionLogs();
      expect(logs).toHaveLength(10);
    });
  });
});
