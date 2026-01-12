# Trading Bot Design

## Context

This trading bot automates a manual trading strategy that has been refined through psychological trading coaching. The strategy combines multiple technical indicators with strict entry criteria to filter high-probability setups. The bot will initially focus on backtesting for validation before moving to live trading.

### Constraints
- Must maintain simplicity and clean code patterns
- Strategy logic must be transparent and auditable
- No over-engineering - implement only what's needed
- Start with backtesting capability before real-time trading

### Stakeholders
- Trader (primary user - strategy validation and performance tracking)
- Developer (implementation and maintenance)

## Goals / Non-Goals

### Goals
- Implement proven 7-criteria trading strategy mechanically
- Enable backtesting on historical data (2 weeks to 1 month)
- Support real-time trading with WebSocket data feed
- Provide clear performance metrics and trade logs
- Make trading pair and timeframe configurable

### Non-Goals
- Machine learning or strategy optimization (manual strategy only)
- Multi-strategy support (single strategy initially)
- Advanced portfolio management
- Mobile app or web interface (CLI/script initially)
- Live trading with actual broker integration (simulation first)

## Decisions

### 1. Technology Stack
**Decision**: TypeScript + Vite

**Rationale**:
- TypeScript provides type safety for complex strategy logic
- Vite offers fast development experience
- Modern tooling and excellent ecosystem
- Easy to test and maintain

**Alternatives considered**:
- Python: More common in trading, but requested TypeScript
- Pure JavaScript: Less type safety for critical trading logic

### 2. Architecture Pattern
**Decision**: Modular service-based architecture

**Structure**:
```
src/
├── core/
│   ├── strategy/         # Strategy engine
│   ├── indicators/       # Technical indicators (RSI, MACD, etc.)
│   └── types/            # Shared types
├── services/
│   ├── datafeed/         # TradingView API integration
│   ├── backtesting/      # Historical simulation
│   └── trading/          # Real-time execution
├── config/               # Configuration management
└── utils/                # Helpers and utilities
```

**Rationale**:
- Clear separation of concerns
- Easy to test individual components
- Scalable as complexity grows
- Follows clean code principles

### 3. Data Feed Integration
**Decision**: TradingView Charting Library Datafeed API

**Rationale**:
- Specifically requested in requirements
- Provides both historical and real-time data
- Well-documented API
- Supports multiple trading pairs and timeframes

**Implementation notes**:
- Use datafeed module for historical data (backtesting)
- WebSocket for real-time data (live trading)
- Implement caching to avoid redundant API calls

### 4. Strategy Implementation
**Decision**: Rule-based validation system with 7 mandatory criteria

**Criteria** (all must pass):
1. MACD direction alignment
2. Price position relative to MA
3. RSI triangle signal present (△ for long, ▽ for short)
4. RSI slope validation (positive for long, negative for short)
5. Trendline breakout confirmation
6. **QUALITY FILTER**: MACD histogram growing (not just crossed)
7. **QUALITY FILTER**: Space to target ≥ 2x stop loss

**Rationale**:
- Proven strategy from manual trading experience
- Filters low-quality setups that historically fail
- Strict criteria reduce false signals
- Easy to validate and debug

**Trade-offs**:
- Fewer trades (higher quality over quantity)
- May miss some profitable moves (acceptable trade-off)
- More complex logic to implement (worth it for accuracy)

### 5. Backtesting vs Live Trading
**Decision**: Two-phase implementation

**Phase 1 - Backtesting** (MVP):
- Historical data retrieval (configurable period)
- Strategy simulation without real execution
- Performance metrics and trade logs
- Validates strategy before risking capital

**Phase 2 - Live Trading**:
- Real-time WebSocket data feed
- 2-minute rolling buffer for indicator calculation
- Trade execution signals (initially simulation, later broker integration)

**Rationale**:
- De-risks implementation by validating strategy first
- Provides objective performance data
- Identifies edge cases and bugs safely
- Builds confidence before live trading

### 6. Configuration Management
**Decision**: File-based configuration with environment overrides

**Configuration items**:
```typescript
interface BotConfig {
  // Market data
  tradingPair: string;        // e.g., "XAUUSD", "BTCUSD"
  timeframe: string;          // e.g., "3", "5", "15" (minutes)

  // Backtesting
  historicalPeriod: {
    start: Date;
    end: Date;
  };

  // Strategy parameters
  rsi: {
    period: number;           // default: 14
    overbought: number;       // default: 70
    oversold: number;         // default: 30
  };
  macd: {
    fastLength: number;       // default: 12
    slowLength: number;       // default: 26
    signalLength: number;     // default: 9
  };

  // Risk management
  riskRewardRatio: number;    // minimum 2.0
  stopLossPoints: number;     // configurable per pair

  // Real-time (Phase 2)
  bufferMinutes: number;      // default: 2
}
```

**Rationale**:
- Flexible without code changes
- Easy to test different parameters
- Environment-specific overrides (dev/prod)
- Type-safe configuration with TypeScript

### 7. Indicator Calculation
**Decision**: Use `technicalindicators` npm package for indicator calculations

**Rationale**:
- Pure TypeScript implementation (type-safe)
- No native compilation required (portable and easy deployment)
- Works seamlessly with Vite
- Well-tested and accurate calculations
- Provides RSI, MACD, SMA, EMA, ATR out of the box
- Transparent source code available for debugging
- Focus implementation effort on strategy logic rather than indicator math

**Trade-offs**:
- External dependency vs full control
- Library is mature and well-maintained (good enough for production)
- Can be validated against known test data
- Easier to maintain than custom implementation

**Alternative**: Custom implementation if library proves insufficient (unlikely)

## Risks / Trade-offs

### Risk 1: TradingView API Rate Limits
**Mitigation**:
- Implement caching layer for historical data
- Respect API rate limits with request throttling
- Store processed data locally to minimize API calls

### Risk 2: Data Quality and Gaps
**Mitigation**:
- Implement data validation on ingestion
- Handle missing candles gracefully
- Log data quality issues for review
- Don't trade during gaps or anomalies

### Risk 3: Strategy Complexity
**Mitigation**:
- Start simple, add complexity gradually
- Comprehensive unit tests for each criterion
- Detailed logging for debugging
- Visual validation against manual charts

### Risk 4: Over-optimization
**Mitigation**:
- Stick to proven manual strategy initially
- No parameter optimization without extensive testing
- Track performance metrics to detect degradation
- Regular review with trader for alignment

## Migration Plan

### Phase 1: Setup & Backtesting (MVP)
1. Initialize TypeScript + Vite project
2. Implement core indicator calculations (RSI, MACD, MA)
3. Build strategy validation engine (7 criteria)
4. Integrate TradingView datafeed for historical data
5. Create backtesting simulation engine
6. Add performance metrics and logging
7. Test against known scenarios from manual trading

### Phase 2: Real-time Trading
1. Implement WebSocket datafeed integration
2. Build rolling buffer system (2-minute window)
3. Add real-time strategy evaluation
4. Create trade signal generation
5. Implement execution simulation
6. Add monitoring and alerts
7. Validate against live market before actual trading

### Rollback Plan
- Phase 1: No rollback needed (no live trading)
- Phase 2: Maintain manual trading capability as fallback
- All configurations stored in git for version control
- Can revert to any previous strategy version

## Open Questions

1. **Data Provider**: Which specific TradingView plan/API tier is needed?
   - Need to verify API access and pricing
   - Confirm data availability for target pairs

2. **Broker Integration**: How will Phase 2 connect to actual trading platform?
   - Paper trading first, then live integration
   - Which broker API to use?

3. **Performance Requirements**: What latency is acceptable for real-time signals?
   - 3-minute timeframe allows some lag
   - Define acceptable signal delay threshold

4. **Monitoring**: What alerts/notifications are needed during live trading?
   - Trade execution notifications
   - Error alerts
   - Daily performance summary

5. **Testing Data**: Do we have historical data for backtesting validation?
   - Need sample data matching manual trading period
   - Verify strategy performance matches expected results
