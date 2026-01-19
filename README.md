# Automated Trading Bot

A TypeScript-based automated trading bot implementing a 7-criteria strategy validation system for mechanical trade execution.

## Features

- **7-Criteria Strategy Validation**
  - MACD direction alignment
  - Price position relative to moving average
  - RSI triangle signal detection
  - RSI slope validation
  - Trendline breakout confirmation
  - MACD histogram growth filter
  - Risk/reward ratio validation (minimum 2:1)

- **Technical Analysis**
  - RSI (Relative Strength Index)
  - MACD (Moving Average Convergence Divergence)
  - Moving Averages (SMA/EMA)
  - ATR (Average True Range)
  - Supply/Demand zone detection
  - Trendline detection and breakout analysis

- **Backtesting System** (Planned)
  - Historical data simulation
  - Performance metrics tracking
  - Trade log analysis

- **Real-time Trading** (Planned)
  - WebSocket data feed integration
  - Live market monitoring
  - Automated signal generation

## Project Structure

```
src/
├── core/
│   ├── indicators/       # Technical indicator services (RSI, MACD, MA, ATR)
│   ├── strategy/         # Strategy engine and zone detection
│   └── types/            # TypeScript type definitions
├── services/
│   ├── backtesting/      # Historical simulation (TODO)
│   ├── datafeed/         # Market data integration (TODO)
│   └── trading/          # Real-time execution (TODO)
├── config/               # Configuration management
├── utils/                # Helper functions and logging
└── cli/                  # Command-line interfaces (TODO)
```

## Installation

```bash
npm install
```

## Configuration

The bot uses a default configuration in `src/config/default.config.ts`. You can customize:

- Trading pair (e.g., XAUUSD, BTCUSD)
- Timeframe (e.g., 3-minute candles)
- Indicator parameters (RSI, MACD, MA, ATR)
- Strategy parameters (risk/reward ratio, stop loss points)
- Risk management settings

## Development

```bash
# Run tests
npm test

# Run tests with coverage
npm run test:coverage

# Lint code
npm run lint

# Format code
npm run format

# Build
npm run build
```

## Current Status

### Completed
- ✅ Project setup (TypeScript + Vite + Vitest)
- ✅ Core type definitions
- ✅ Configuration management
- ✅ Technical indicator services (RSI, MACD, MA, ATR)
- ✅ Supply/Demand zone detection
- ✅ Trendline detection
- ✅ Strategy engine with 7-criteria validation
- ✅ Logging infrastructure

### In Progress
- 🚧 TradingView datafeed integration
- 🚧 Backtesting engine
- 🚧 CLI interfaces
- 🚧 Unit and integration tests

### Planned
- 📋 Real-time WebSocket data feed
- 📋 Position management
- 📋 Risk management controls
- 📋 Performance metrics and reporting
- 📋 Trade execution interface

## Testing

The project uses Vitest for testing. Test coverage target is >80% for core logic.

```bash
npm test
```

## License

ISC
