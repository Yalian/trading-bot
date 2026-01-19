import { TradeDirection } from '@/core/types';
import { createLogger } from '@/utils/logger';
import { Trade, Position, BacktestConfig } from './types';

export class PositionManager {
  private logger = createLogger('PositionManager');
  private currentPosition: Position | null = null;
  private balance: number;
  private equity: number;
  private trades: Trade[] = [];
  private tradeIdCounter = 0;

  constructor(
    private config: BacktestConfig,
    initialBalance: number
  ) {
    this.balance = initialBalance;
    this.equity = initialBalance;
  }

  openPosition(
    direction: TradeDirection,
    entryPrice: number,
    stopLoss: number,
    takeProfit: number,
    size: number,
    timestamp: number,
    riskRewardRatio: number
  ): Trade {
    if (this.currentPosition) {
      throw new Error('Cannot open position: position already exists');
    }

    const priceWithSlippage = this.applySlippage(entryPrice, direction, 'entry');
    const commission = this.calculateCommission(priceWithSlippage, size);

    const trade: Trade = {
      id: `trade_${++this.tradeIdCounter}`,
      timestamp,
      direction,
      entryPrice: priceWithSlippage,
      stopLoss,
      takeProfit,
      size,
      entryTime: timestamp,
      riskRewardRatio,
    };

    this.balance -= commission;

    this.currentPosition = {
      trade,
      isOpen: true,
      currentPrice: priceWithSlippage,
      unrealizedPL: -commission,
      unrealizedPLPercent: (-commission / this.balance) * 100,
    };

    this.logger.info('Position opened', {
      tradeId: trade.id,
      direction: trade.direction,
      entryPrice: trade.entryPrice.toFixed(2),
      size: trade.size,
      stopLoss: trade.stopLoss.toFixed(2),
      takeProfit: trade.takeProfit.toFixed(2),
      commission: commission.toFixed(2),
    });

    return trade;
  }

  updatePosition(currentPrice: number): void {
    if (!this.currentPosition) {
      return;
    }

    const { trade } = this.currentPosition;
    const priceDiff =
      trade.direction === TradeDirection.LONG
        ? currentPrice - trade.entryPrice
        : trade.entryPrice - currentPrice;

    const unrealizedPL = priceDiff * trade.size;
    const unrealizedPLPercent = (unrealizedPL / this.balance) * 100;

    this.currentPosition.currentPrice = currentPrice;
    this.currentPosition.unrealizedPL = unrealizedPL;
    this.currentPosition.unrealizedPLPercent = unrealizedPLPercent;

    this.equity = this.balance + unrealizedPL;
  }

  closePosition(
    exitPrice: number,
    timestamp: number,
    reason: string
  ): Trade | null {
    if (!this.currentPosition) {
      return null;
    }

    const { trade } = this.currentPosition;
    const priceWithSlippage = this.applySlippage(exitPrice, trade.direction, 'exit');
    const commission = this.calculateCommission(priceWithSlippage, trade.size);

    const priceDiff =
      trade.direction === TradeDirection.LONG
        ? priceWithSlippage - trade.entryPrice
        : trade.entryPrice - priceWithSlippage;

    const grossPL = priceDiff * trade.size;
    const netPL = grossPL - commission;
    const netPLPercent = (netPL / this.balance) * 100;

    trade.exitPrice = priceWithSlippage;
    trade.exitTime = timestamp;
    trade.exitReason = reason;
    trade.profitLoss = netPL;
    trade.profitLossPercent = netPLPercent;
    trade.duration = timestamp - trade.entryTime;

    this.balance += grossPL - commission;
    this.equity = this.balance;

    this.trades.push(trade);
    this.currentPosition = null;

    this.logger.info('Position closed', {
      tradeId: trade.id,
      exitPrice: trade.exitPrice.toFixed(2),
      exitReason: reason,
      profitLoss: trade.profitLoss?.toFixed(2),
      duration: `${Math.floor((trade.duration || 0) / 60000)} minutes`,
      newBalance: this.balance.toFixed(2),
    });

    return trade;
  }

  checkStopLoss(currentPrice: number, timestamp: number): Trade | null {
    if (!this.currentPosition) {
      return null;
    }

    const { trade } = this.currentPosition;
    let stopHit = false;

    if (trade.direction === TradeDirection.LONG) {
      stopHit = currentPrice <= trade.stopLoss;
    } else {
      stopHit = currentPrice >= trade.stopLoss;
    }

    if (stopHit) {
      this.logger.warn('Stop loss hit', {
        tradeId: trade.id,
        stopLoss: trade.stopLoss.toFixed(2),
        currentPrice: currentPrice.toFixed(2),
      });
      return this.closePosition(trade.stopLoss, timestamp, 'Stop Loss');
    }

    return null;
  }

  checkTakeProfit(currentPrice: number, timestamp: number): Trade | null {
    if (!this.currentPosition) {
      return null;
    }

    const { trade } = this.currentPosition;
    let targetHit = false;

    if (trade.direction === TradeDirection.LONG) {
      targetHit = currentPrice >= trade.takeProfit;
    } else {
      targetHit = currentPrice <= trade.takeProfit;
    }

    if (targetHit) {
      this.logger.info('Take profit hit', {
        tradeId: trade.id,
        takeProfit: trade.takeProfit.toFixed(2),
        currentPrice: currentPrice.toFixed(2),
      });
      return this.closePosition(trade.takeProfit, timestamp, 'Take Profit');
    }

    return null;
  }

  hasOpenPosition(): boolean {
    return this.currentPosition !== null;
  }

  getCurrentPosition(): Position | null {
    return this.currentPosition ? { ...this.currentPosition } : null;
  }

  getBalance(): number {
    return this.balance;
  }

  getEquity(): number {
    return this.equity;
  }

  getTrades(): Trade[] {
    return [...this.trades];
  }

  private applySlippage(
    price: number,
    direction: TradeDirection,
    type: 'entry' | 'exit'
  ): number {
    const slippageMultiplier = 1 + this.config.slippage / 100;

    if (type === 'entry') {
      return direction === TradeDirection.LONG
        ? price * slippageMultiplier
        : price / slippageMultiplier;
    } else {
      return direction === TradeDirection.LONG
        ? price / slippageMultiplier
        : price * slippageMultiplier;
    }
  }

  private calculateCommission(price: number, size: number): number {
    return this.config.commission * size;
  }

  reset(initialBalance: number): void {
    this.balance = initialBalance;
    this.equity = initialBalance;
    this.currentPosition = null;
    this.trades = [];
    this.tradeIdCounter = 0;

    this.logger.info('Position manager reset', {
      initialBalance,
    });
  }
}
