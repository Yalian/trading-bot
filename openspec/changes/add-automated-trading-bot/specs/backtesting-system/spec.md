# Backtesting System Specification

## ADDED Requirements

### Requirement: Historical Period Configuration
The system SHALL allow configuration of backtesting period for strategy validation.

#### Scenario: Configurable Date Range
- **WHEN** user specifies start and end dates for backtesting
- **AND** trading pair and timeframe are configured
- **THEN** retrieve historical data for specified period
- **AND** validate date range is reasonable (not exceeding available data)
- **AND** log backtesting period for result context

#### Scenario: Preset Period Selection
- **WHEN** user selects preset period (e.g., "last 2 weeks", "last month")
- **THEN** calculate date range relative to current date
- **AND** fetch corresponding historical data
- **AND** handle partial periods if current date falls mid-period

### Requirement: Trade Simulation Engine
The system SHALL simulate trade execution without actual market orders during backtesting.

#### Scenario: Simulated Trade Entry
- **WHEN** strategy generates trade signal during backtest
- **AND** all 7 entry criteria are validated
- **THEN** create simulated position at signal candle close price
- **AND** set stop loss based on configuration
- **AND** set take profit at identified Supply/Demand target
- **AND** record entry timestamp, price, and setup criteria

#### Scenario: Simulated Trade Exit
- **WHEN** simulated position is open
- **AND** exit condition is met (MACD crossover, target reached, or stop hit)
- **THEN** close simulated position at condition trigger price
- **AND** calculate profit/loss in points and percentage
- **AND** record exit timestamp, price, and exit reason
- **AND** update cumulative performance metrics

#### Scenario: Stop Loss Execution
- **WHEN** simulated position is open
- **AND** price reaches or crosses stop loss level
- **THEN** close position at stop loss price
- **AND** record as losing trade
- **AND** log trade details for analysis

#### Scenario: Take Profit Execution
- **WHEN** simulated position is open
- **AND** price reaches Supply zone (long) or Demand zone (short)
- **THEN** close position at target price
- **AND** record as winning trade
- **AND** log trade details for analysis

### Requirement: Performance Metrics Calculation
The system SHALL calculate and report comprehensive performance statistics from backtesting results.

#### Scenario: Win Rate Calculation
- **WHEN** backtest completes
- **THEN** calculate win rate = (winning trades / total trades) × 100
- **AND** report win rate percentage
- **AND** compare against minimum viable threshold (e.g., 40% for 2:1 R/R)

#### Scenario: Risk-Reward Analysis
- **WHEN** backtest completes
- **THEN** calculate average risk-reward ratio = (average win size / average loss size)
- **AND** report realized R/R vs target R/R (2:1)
- **AND** identify variance from expected performance

#### Scenario: Expectancy Calculation
- **WHEN** backtest completes
- **THEN** calculate expectancy = (win rate × avg win) - (loss rate × avg loss)
- **AND** report expectancy per trade
- **AND** flag if expectancy is negative or below threshold

#### Scenario: Drawdown Analysis
- **WHEN** backtest completes
- **THEN** calculate maximum drawdown (largest peak-to-trough decline)
- **AND** identify drawdown periods (start/end dates)
- **AND** calculate average drawdown duration
- **AND** report current drawdown from peak

### Requirement: Trade Log and Audit Trail
The system SHALL maintain detailed logs of all simulated trades for analysis and review.

#### Scenario: Trade Entry Logging
- **WHEN** simulated trade is entered
- **THEN** log complete entry details:
  - Timestamp and price
  - Trading pair and direction (long/short)
  - All 7 criterion states (pass/fail)
  - Stop loss and take profit levels
  - Position size
  - Account balance before trade

#### Scenario: Trade Exit Logging
- **WHEN** simulated trade is exited
- **THEN** log complete exit details:
  - Timestamp and price
  - Exit reason (MACD cross, target, stop)
  - Profit/loss in points and percentage
  - Trade duration
  - Account balance after trade
  - Cumulative P/L

#### Scenario: Setup Rejection Logging
- **WHEN** potential setup fails validation
- **THEN** log rejection with details:
  - Timestamp
  - Which criterion failed
  - Indicator values at time
  - Reason for rejection (e.g., "histogram not growing")

### Requirement: Visual Results Reporting
The system SHALL generate human-readable reports of backtesting results.

#### Scenario: Summary Report Generation
- **WHEN** backtest completes
- **THEN** generate summary report including:
  - Backtesting period (start/end dates)
  - Total trades executed
  - Win rate and loss rate
  - Average win and average loss
  - Risk-reward ratio (average)
  - Total profit/loss (points and percentage)
  - Maximum drawdown
  - Expectancy per trade
  - Longest winning/losing streaks

#### Scenario: Trade-by-Trade Export
- **WHEN** user requests detailed trade log
- **THEN** export all trades to CSV format with columns:
  - Entry date/time, exit date/time
  - Direction, entry price, exit price
  - Stop loss, take profit
  - Profit/loss
  - Exit reason
  - Trade duration

#### Scenario: Equity Curve Generation
- **WHEN** backtest completes
- **THEN** generate equity curve data (timestamp vs cumulative P/L)
- **AND** identify drawdown periods visually
- **AND** export for charting/visualization

### Requirement: Strategy Parameter Validation
The system SHALL validate that backtesting uses same parameters as intended for live trading.

#### Scenario: Configuration Consistency Check
- **WHEN** backtest is initiated
- **THEN** verify indicator parameters match strategy specification:
  - RSI period = 14
  - MACD = (12, 26, 9)
  - Stop loss points configured
  - Risk-reward minimum = 2.0
- **AND** warn if parameters differ from strategy standard
- **AND** log all parameters used in backtest

### Requirement: Market Condition Analysis
The system SHALL analyze and report market conditions during backtesting period.

#### Scenario: Range vs Trend Identification
- **WHEN** backtest completes
- **THEN** analyze market behavior:
  - Percentage of time in trending market
  - Percentage of time in ranging market
  - Average range size (Supply-Demand distance)
- **AND** correlate performance with market condition
- **AND** report if strategy performed better in trends vs ranges

#### Scenario: Volatility Analysis
- **WHEN** backtest completes
- **THEN** calculate average ATR (Average True Range) during period
- **AND** identify high/low volatility periods
- **AND** report trade performance correlation with volatility

### Requirement: Comparison with Manual Trading
The system SHALL enable comparison of backtesting results with historical manual trading performance.

#### Scenario: Manual vs Bot Performance Comparison
- **WHEN** manual trading results are available for same period
- **THEN** compare key metrics:
  - Win rate (manual vs bot)
  - Average R/R (manual vs bot)
  - Total P/L (manual vs bot)
  - Number of trades (manual vs bot)
- **AND** identify where bot differs from manual execution
- **AND** validate bot correctly implements manual strategy
