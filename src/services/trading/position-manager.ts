import { Candle } from '@/core/types';
import { createLogger } from '@/utils/logger';
import { SignalDirection } from './types';

export interface Position {
  id: string;
  direction: SignalDirection;
  entryPrice: number;
  entryTime: number;
  size: number;
  stopLoss: number;
  takeProfit: number;
  currentPrice: number;
  unrealizedPL: number;
  unrealizedPLPercent: number;
  duration: number;
  riskRewardRatio: number;
}

export interface PositionUpdate {
  currentPrice: number;
  unrealizedPL: number;
  unrealizedPLPercent: number;
  duration: number;
  stopLossHit: boolean;
  takeProfitHit: boolean;
}

export class PositionManager {
  private logger = createLogger('PositionManager');
  private currentPosition: Position | null = null;
  private positionIdCounter = 0;

  hasPosition(): boolean {
    return this.currentPosition !== null;
  }

  getCurrentPosition(): Position | null {
    return this.currentPosition ? { ...this.currentPosition } : null;
  }

  openPosition(
    direction: SignalDirection,
    entryPrice: number,
    size: number,
    stopLoss: number,
    takeProfit: number,
    riskRewardRatio: number
  ): Position {
    if (this.currentPosition) {
      throw new Error('Cannot open position: position already exists');
    }

    const position: Position = {
      id: `pos_${++this.positionIdCounter}`,
      direction,
      entryPrice,
      entryTime: Date.now(),
      size,
      stopLoss,
      takeProfit,
      currentPrice: entryPrice,
      unrealizedPL: 0,
      unrealizedPLPercent: 0,
      duration: 0,
      riskRewardRatio,
    };

    this.currentPosition = position;

    this.logger.info('Position opened', {
      id: position.id,
      direction,
      entryPrice: entryPrice.toFixed(2),
      size: size.toFixed(4),
      stopLoss: stopLoss.toFixed(2),
      takeProfit: takeProfit.toFixed(2),
      riskRewardRatio: riskRewardRatio.toFixed(2),
    });

    return { ...position };
  }

  updatePosition(currentCandle: Candle): PositionUpdate {
    if (!this.currentPosition) {
      throw new Error('Cannot update position: no position exists');
    }

    const currentPrice = currentCandle.close;
    const duration = Date.now() - this.currentPosition.entryTime;

    let unrealizedPL: number;
    let stopLossHit = false;
    let takeProfitHit = false;

    if (this.currentPosition.direction === 'LONG') {
      unrealizedPL = (currentPrice - this.currentPosition.entryPrice) * this.currentPosition.size;
      stopLossHit = currentCandle.low <= this.currentPosition.stopLoss;
      takeProfitHit = currentCandle.high >= this.currentPosition.takeProfit;
    } else {
      unrealizedPL = (this.currentPosition.entryPrice - currentPrice) * this.currentPosition.size;
      stopLossHit = currentCandle.high >= this.currentPosition.stopLoss;
      takeProfitHit = currentCandle.low <= this.currentPosition.takeProfit;
    }

    const unrealizedPLPercent = (unrealizedPL / (this.currentPosition.entryPrice * this.currentPosition.size)) * 100;

    this.currentPosition.currentPrice = currentPrice;
    this.currentPosition.unrealizedPL = unrealizedPL;
    this.currentPosition.unrealizedPLPercent = unrealizedPLPercent;
    this.currentPosition.duration = duration;

    this.logger.debug('Position updated', {
      id: this.currentPosition.id,
      currentPrice: currentPrice.toFixed(2),
      unrealizedPL: unrealizedPL.toFixed(2),
      unrealizedPLPercent: unrealizedPLPercent.toFixed(2),
      duration: `${Math.floor(duration / 1000)}s`,
    });

    return {
      currentPrice,
      unrealizedPL,
      unrealizedPLPercent,
      duration,
      stopLossHit,
      takeProfitHit,
    };
  }

  closePosition(exitPrice: number, reason: string): {
    position: Position;
    realizedPL: number;
    realizedPLPercent: number;
  } {
    if (!this.currentPosition) {
      throw new Error('Cannot close position: no position exists');
    }

    const position = { ...this.currentPosition };
    let realizedPL: number;

    if (position.direction === 'LONG') {
      realizedPL = (exitPrice - position.entryPrice) * position.size;
    } else {
      realizedPL = (position.entryPrice - exitPrice) * position.size;
    }

    const realizedPLPercent = (realizedPL / (position.entryPrice * position.size)) * 100;

    this.logger.info('Position closed', {
      id: position.id,
      direction: position.direction,
      entryPrice: position.entryPrice.toFixed(2),
      exitPrice: exitPrice.toFixed(2),
      realizedPL: realizedPL.toFixed(2),
      realizedPLPercent: realizedPLPercent.toFixed(2),
      duration: `${Math.floor(position.duration / 1000)}s`,
      reason,
    });

    this.currentPosition = null;

    return {
      position,
      realizedPL,
      realizedPLPercent,
    };
  }

  checkStopLoss(candle: Candle): boolean {
    if (!this.currentPosition) {
      return false;
    }

    if (this.currentPosition.direction === 'LONG') {
      return candle.low <= this.currentPosition.stopLoss;
    } else {
      return candle.high >= this.currentPosition.stopLoss;
    }
  }

  checkTakeProfit(candle: Candle): boolean {
    if (!this.currentPosition) {
      return false;
    }

    if (this.currentPosition.direction === 'LONG') {
      return candle.high >= this.currentPosition.takeProfit;
    } else {
      return candle.low <= this.currentPosition.takeProfit;
    }
  }

  reset(): void {
    this.currentPosition = null;
    this.logger.info('Position manager reset');
  }
}
