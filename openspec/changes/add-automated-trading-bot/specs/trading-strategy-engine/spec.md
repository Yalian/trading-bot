# Trading Strategy Engine Specification

## ADDED Requirements

### Requirement: Seven-Criteria Strategy Validation
The system SHALL evaluate potential trade setups against seven mandatory criteria before generating trade signals.

#### Scenario: Valid Long Setup
- **WHEN** all seven criteria are met for a long position
  1. MACD line is above Signal line
  2. Price is above the moving average
  3. RSI shows green triangle (△) in last 1-3 candles
  4. RSI has positive slope (current > previous)
  5. Price breaks above bearish trendline with "B" confirmation
  6. MACD histogram is growing (current bar > previous bar)
  7. Distance to Supply target ≥ 2x stop loss distance
- **THEN** generate long trade signal with entry price, stop loss, and target

#### Scenario: Valid Short Setup
- **WHEN** all seven criteria are met for a short position
  1. MACD line is below Signal line
  2. Price is below the moving average
  3. RSI shows orange/red triangle (▽) in last 1-3 candles
  4. RSI has negative slope (current < previous)
  5. Price breaks below bullish trendline with "B" confirmation
  6. MACD histogram is growing in bearish direction (current bar < previous bar)
  7. Distance to Demand target ≥ 2x stop loss distance
- **THEN** generate short trade signal with entry price, stop loss, and target

#### Scenario: Incomplete Setup Rejection
- **WHEN** only 6 of 7 criteria are met
- **THEN** reject the setup and do not generate trade signal
- **AND** log which criterion failed for analysis

### Requirement: RSI Indicator with Triangle Signals
The system SHALL calculate RSI (14-period) and detect crossovers with its moving average to generate triangle signals.

#### Scenario: Bullish Triangle Detection
- **WHEN** RSI crosses above its moving average
- **AND** crossover occurred within last 3 candles
- **THEN** mark as green triangle signal (△)
- **AND** validate RSI slope is positive

#### Scenario: Bearish Triangle Detection
- **WHEN** RSI crosses below its moving average
- **AND** crossover occurred within last 3 candles
- **THEN** mark as orange triangle signal (▽)
- **AND** validate RSI slope is negative

#### Scenario: Slope Validation Failure
- **WHEN** triangle signal exists
- **BUT** RSI slope is in opposite direction
- **THEN** invalidate the triangle signal
- **AND** do not proceed with trade evaluation

### Requirement: MACD Trend Confirmation with Histogram Strength
The system SHALL calculate MACD (12, 26, 9) and validate both direction and histogram strength.

#### Scenario: Strong Bullish MACD
- **WHEN** MACD line crosses above Signal line
- **AND** histogram bars are increasing in size
- **AND** current histogram bar > previous histogram bar
- **THEN** confirm strong bullish momentum

#### Scenario: Weak MACD Crossover Rejection
- **WHEN** MACD line crosses above Signal line
- **BUT** histogram bars are decreasing or flat
- **THEN** reject setup as weak momentum
- **AND** log as quality filter failure

### Requirement: Trendline Breakout with Supply/Demand Zones
The system SHALL detect trendline breakouts and identify Supply/Demand target zones.

#### Scenario: Bullish Trendline Breakout
- **WHEN** price closes above descending trendline
- **AND** breakout confirmation "B" marker appears
- **AND** price is above moving average
- **THEN** identify next Supply zone as target
- **AND** calculate distance to target

#### Scenario: Bearish Trendline Breakout
- **WHEN** price closes below ascending trendline
- **AND** breakout confirmation "B" marker appears
- **AND** price is below moving average
- **THEN** identify next Demand zone as target
- **AND** calculate distance to target

### Requirement: Risk-Reward Ratio Validation
The system SHALL calculate and validate minimum 2:1 risk-reward ratio before accepting trade setup.

#### Scenario: Sufficient Space to Target
- **WHEN** distance from entry to target is calculated
- **AND** distance to target ≥ (2 × stop loss distance)
- **THEN** approve setup based on risk-reward criterion

#### Scenario: Insufficient Space Rejection
- **WHEN** distance from entry to target is calculated
- **AND** distance to target < (2 × stop loss distance)
- **THEN** reject setup as insufficient reward potential
- **AND** log as "compressed range" or "target too close"

### Requirement: Exit Signal Generation
The system SHALL monitor open positions and generate exit signals based on MACD crossover.

#### Scenario: Long Position Exit
- **WHEN** position is long
- **AND** MACD line crosses below Signal line
- **THEN** generate exit signal to close long position
- **AND** log exit reason as "MACD bearish crossover"

#### Scenario: Short Position Exit
- **WHEN** position is short
- **AND** MACD line crosses above Signal line
- **THEN** generate exit signal to close short position
- **AND** log exit reason as "MACD bullish crossover"

#### Scenario: Target Reached Exit
- **WHEN** price reaches Supply zone (for long) or Demand zone (for short)
- **THEN** generate exit signal to take profit
- **AND** log exit reason as "target reached"

### Requirement: Context Filters
The system SHALL reject trading during unfavorable market conditions.

#### Scenario: Market Range Too Narrow
- **WHEN** distance between Supply and Demand zones < 25 points
- **THEN** disable trading until range expands
- **AND** log as "range too compressed for trading"

#### Scenario: Consecutive Loss Limit
- **WHEN** two consecutive losses occur in same direction (long or short)
- **THEN** block additional trades in that direction for remainder of day
- **AND** allow opposite direction trades

#### Scenario: Low Volatility Period
- **WHEN** ATR (Average True Range) is below normal percentile
- **OR** holiday trading week detected
- **THEN** reduce position size or skip trading
- **AND** log as "low probability period"
