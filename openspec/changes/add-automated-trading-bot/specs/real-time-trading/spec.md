# Real-Time Trading Specification

## ADDED Requirements

### Requirement: WebSocket Data Feed Integration
The system SHALL establish and maintain WebSocket connection for real-time market data streaming.

#### Scenario: WebSocket Connection Establishment
- **WHEN** real-time trading mode is activated
- **AND** trading pair and timeframe are configured
- **THEN** establish WebSocket connection to data provider
- **AND** subscribe to real-time candle updates
- **AND** verify connection with heartbeat/ping mechanism
- **AND** log successful connection with timestamp

#### Scenario: Connection Health Monitoring
- **WHEN** WebSocket connection is active
- **THEN** monitor connection status continuously
- **AND** send periodic heartbeat to detect disconnection
- **AND** measure data latency (send time vs receive time)
- **AND** alert if connection degrades or fails

#### Scenario: Automatic Reconnection
- **WHEN** WebSocket connection drops unexpectedly
- **THEN** log disconnection event with reason
- **AND** pause trade signal generation
- **AND** attempt reconnection with exponential backoff (1s, 2s, 4s, 8s, max 60s)
- **AND** resubscribe to data feed on successful reconnection
- **AND** resynchronize data buffer after reconnection

### Requirement: Rolling Data Buffer Management
The system SHALL maintain 2-minute rolling buffer of recent candle data for indicator calculation.

#### Scenario: Buffer Initialization
- **WHEN** real-time mode starts
- **THEN** pre-fill buffer with most recent historical candles
- **AND** ensure buffer contains sufficient data for indicator calculation (at least 26 candles for MACD)
- **AND** mark system as ready only when buffer is complete

#### Scenario: Buffer Update on New Candle
- **WHEN** new complete candle is received
- **THEN** append new candle to buffer
- **AND** remove oldest candle to maintain 2-minute window
- **AND** recalculate all indicators with updated buffer
- **AND** trigger strategy evaluation

#### Scenario: Partial Candle Handling
- **WHEN** partial (incomplete) candle update is received
- **THEN** update current candle data in buffer
- **AND** do NOT trigger strategy evaluation until candle closes
- **AND** update visual indicators for monitoring (optional)

### Requirement: Real-Time Strategy Evaluation
The system SHALL evaluate trading strategy on each candle close in real-time.

#### Scenario: New Candle Strategy Check
- **WHEN** new candle closes and buffer is updated
- **THEN** calculate all technical indicators (RSI, MACD, MA, trendlines)
- **AND** evaluate all 7 entry criteria
- **AND** generate trade signal if criteria met
- **AND** log evaluation result (signal or no signal)

#### Scenario: Entry Signal Generation
- **WHEN** all 7 criteria pass validation
- **AND** no position is currently open
- **AND** context filters allow trading
- **THEN** generate entry signal with:
  - Direction (long/short)
  - Entry price (current market price)
  - Stop loss level
  - Take profit level (Supply/Demand zone)
  - Position size
  - Signal confidence/quality score

#### Scenario: Signal Execution Latency
- **WHEN** trade signal is generated
- **THEN** measure time from candle close to signal generation
- **AND** log execution latency
- **AND** alert if latency exceeds acceptable threshold (e.g., 500ms for 3-min timeframe)

### Requirement: Position Management
The system SHALL manage open positions and monitor exit conditions in real-time.

#### Scenario: Position Tracking
- **WHEN** trade signal results in position entry
- **THEN** track position state:
  - Entry time and price
  - Current market price
  - Unrealized P/L
  - Time in trade
  - Exit conditions status
- **AND** update position state on each new candle

#### Scenario: Exit Signal Monitoring
- **WHEN** position is open
- **AND** new candle closes
- **THEN** check exit conditions:
  - MACD crossover in opposite direction
  - Price reached target (Supply/Demand)
  - Price hit stop loss
- **AND** generate exit signal if condition met
- **AND** log exit reason and timing

#### Scenario: Stop Loss Monitoring
- **WHEN** position is open
- **THEN** monitor price tick-by-tick (if available) or per candle
- **AND** trigger exit immediately if stop loss is breached
- **AND** execute exit at stop loss price (or next available price)
- **AND** log slippage if exit price differs from stop loss

### Requirement: Trade Execution Interface
The system SHALL provide interface for trade execution (initially simulation, later broker integration).

#### Scenario: Simulated Order Execution
- **WHEN** entry or exit signal is generated
- **AND** system is in simulation mode
- **THEN** simulate order execution at current market price
- **AND** apply realistic slippage (e.g., 1-2 pips)
- **AND** log simulated execution with timestamp
- **AND** update simulated account balance

#### Scenario: Broker Order Submission (Future)
- **WHEN** entry or exit signal is generated
- **AND** system is in live mode with broker integration
- **THEN** submit market order to broker API
- **AND** include stop loss and take profit in order
- **AND** wait for order confirmation
- **AND** handle order rejection scenarios
- **AND** log actual execution price and time

### Requirement: Risk Management Controls
The system SHALL enforce risk management rules to protect capital.

#### Scenario: Maximum Position Size Limit
- **WHEN** entry signal is generated
- **THEN** calculate position size based on:
  - Account balance
  - Risk percentage per trade (e.g., 1%)
  - Stop loss distance
- **AND** ensure position size does not exceed maximum allowed
- **AND** reject trade if position size would be too large

#### Scenario: Daily Loss Limit
- **WHEN** cumulative daily loss reaches threshold (e.g., -3% of account)
- **THEN** disable trading for remainder of day
- **AND** close any open positions
- **AND** log circuit breaker activation
- **AND** alert user of trading halt

#### Scenario: Consecutive Loss Circuit Breaker
- **WHEN** two consecutive losses occur in same direction
- **THEN** block additional trades in that direction for remainder of day
- **AND** allow opposite direction trades
- **AND** log circuit breaker activation

### Requirement: Monitoring and Alerts
The system SHALL provide real-time monitoring and alert capabilities.

#### Scenario: Trade Execution Alert
- **WHEN** trade signal is generated and executed
- **THEN** send alert notification with:
  - Trade direction and pair
  - Entry price and time
  - Stop loss and take profit levels
  - Reason/setup details

#### Scenario: Exit Execution Alert
- **WHEN** position is closed
- **THEN** send alert notification with:
  - Exit reason (target, stop, MACD)
  - Exit price and time
  - Profit/loss in points and percentage
  - Trade duration

#### Scenario: Error and Connection Alerts
- **WHEN** critical error occurs (connection loss, data error, execution failure)
- **THEN** send high-priority alert
- **AND** log error details
- **AND** take defensive action (close positions if necessary)

### Requirement: Performance Logging
The system SHALL log all real-time operations for audit and analysis.

#### Scenario: Continuous Performance Log
- **WHEN** system is running
- **THEN** log at regular intervals (e.g., every 5 minutes):
  - System status (connected, trading, paused)
  - Current market price
  - Indicator values (RSI, MACD)
  - Open position details (if any)
  - Cumulative P/L for session

#### Scenario: Daily Summary Generation
- **WHEN** trading day ends
- **THEN** generate daily summary:
  - Total trades executed
  - Win/loss count and rate
  - Total P/L (points and percentage)
  - Largest win and loss
  - Average trade duration
  - System uptime percentage
  - Data quality metrics

### Requirement: Emergency Controls
The system SHALL provide emergency stop and position management capabilities.

#### Scenario: Emergency Stop All Trading
- **WHEN** user activates emergency stop
- **THEN** immediately stop generating new signals
- **AND** close all open positions at market price
- **AND** disconnect from data feed
- **AND** log emergency stop event with reason

#### Scenario: Pause Trading Temporarily
- **WHEN** user pauses trading
- **THEN** stop generating new entry signals
- **AND** continue monitoring existing positions for exits
- **AND** allow manual resumption of trading
- **AND** log pause/resume events

### Requirement: Configuration Hot Reload
The system SHALL support configuration changes without system restart.

#### Scenario: Parameter Update During Operation
- **WHEN** user updates configuration parameter (e.g., stop loss distance)
- **AND** system is running
- **THEN** reload configuration without interrupting data feed
- **AND** apply new parameters to future trades only
- **AND** do not modify existing open positions
- **AND** log configuration change with timestamp
