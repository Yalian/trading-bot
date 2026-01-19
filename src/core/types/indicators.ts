export interface RSIData {
  value: number;
  timestamp: number;
}

export interface MACDData {
  macd: number;
  signal: number;
  histogram: number;
  timestamp: number;
}

export interface MAData {
  value: number;
  timestamp: number;
}

export interface ATRData {
  value: number;
  timestamp: number;
}

export interface IndicatorConfig {
  rsi: {
    period: number;
    overbought: number;
    oversold: number;
    maPeriod: number;
  };
  macd: {
    fastLength: number;
    slowLength: number;
    signalLength: number;
  };
  ma: {
    period: number;
    type: 'SMA' | 'EMA';
  };
  atr: {
    period: number;
  };
}
