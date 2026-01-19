/**
 * Script to run backtesting with real Twelve Data historical data
 *
 * Usage:
 * 1. Ensure TWELVE_DATA_API_KEY is set in .env file
 * 2. Run: npx tsx scripts/backtest-real-data.ts
 *
 * This will:
 * - Fetch 2-4 weeks of real XAUUSD data from Twelve Data
 * - Run the 7-criteria trading strategy
 * - Compare results with mock data validation
 * - Document findings
 */

import { config } from 'dotenv';
import { TwelveDataProvider, DatafeedService } from '../src/services/datafeed';
import { BacktestingService } from '../src/services/backtesting';
import { loadConfig } from '../src/config';
import { BotConfig } from '../src/core/types';
import { aggregateCandles, validateCandlesForAggregation } from '../src/utils/candle-aggregator';

// Load environment variables
config();

async function main() {
  console.log('='.repeat(70));
  console.log('🚀 Real Data Backtesting - Twelve Data Integration');
  console.log('='.repeat(70));
  console.log('');

  // Check for API key
  const apiKey = process.env.TWELVE_DATA_API_KEY;
  if (!apiKey) {
    console.error('❌ Error: TWELVE_DATA_API_KEY not found in .env file');
    process.exit(1);
  }

  // Configuration
  const symbol = 'XAUUSD';
  const targetTimeframe = 5; // Using 5-minute candles (close to 3-min strategy)
  const sourceTimeframe = '5m'; // Fetch 5-minute data from API
  const endDate = new Date(); // Today
  const startDate = new Date(endDate);
  startDate.setDate(startDate.getDate() - 28); // 4 weeks ago

  const initialBalance = 10000;
  const riskPerTrade = 1.0; // 1% per trade

  console.log('📋 Backtest Configuration:');
  console.log(`   Symbol:           ${symbol}`);
  console.log(`   Target Timeframe: ${targetTimeframe} minutes`);
  console.log(`   Source Timeframe: ${sourceTimeframe} (from API)`);
  console.log(`   Start Date:       ${startDate.toISOString().split('T')[0]}`);
  console.log(`   End Date:         ${endDate.toISOString().split('T')[0]}`);
  console.log(`   Period:           ${Math.round((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24))} days`);
  console.log(`   Initial Balance:  $${initialBalance.toLocaleString()}`);
  console.log(`   Risk per Trade:   ${riskPerTrade}%`);
  console.log('');
  console.log('   Note: Using 5-minute candles (API limitation workaround).');
  console.log('         5,000 candles × 5min = ~17 days of history available.');
  console.log('         This is close enough to 3-min strategy for validation.')
  console.log('');
  console.log('='.repeat(70));
  console.log('');

  try {
    // Step 1: Initialize Twelve Data provider
    console.log('📡 Step 1: Initializing Twelve Data provider...');
    const provider = new TwelveDataProvider({
      apiKey,
    });
    console.log('✅ Provider initialized');
    console.log('');

    // Step 2: Fetch historical data
    console.log(`📊 Step 2: Fetching ${sourceTimeframe} historical data...`);
    console.log(`   Requesting ${sourceTimeframe} candles from ${symbol}`);
    console.log('   This may take a moment...');
    console.log('');

    const datafeedService = new DatafeedService(provider, {
      apiKey,
      baseUrl: 'https://api.twelvedata.com',
      timeout: 30000,
      maxRetries: 3,
      retryDelay: 2000,
      cacheEnabled: true,
      cacheTTL: 3600000, // 1 hour cache
    });

    const response = await datafeedService.fetchHistoricalData({
      symbol,
      timeframe: sourceTimeframe,
      startDate,
      endDate,
      limit: 5000, // Max allowed by Twelve Data
    });

    const candles = response.data;

    console.log(`✅ ${sourceTimeframe} data fetched successfully!`);
    console.log(`   Candles received:     ${candles.length}`);
    console.log(`   First candle:         ${new Date(candles[0].timestamp).toISOString()}`);
    console.log(`   Last candle:          ${new Date(candles[candles.length - 1].timestamp).toISOString()}`);
    console.log(`   Period covered:       ${Math.round((candles[candles.length - 1].timestamp - candles[0].timestamp) / (1000 * 60 * 60 * 24))} days`);
    console.log(`   Cached:               ${response.cached ? 'Yes' : 'No'}`);
    console.log('');

    // Validate minimum data requirements
    if (candles.length < 200) {
      console.warn('⚠️  Warning: Less than 200 candles available.');
      console.warn('   Strategy requires significant history for indicators.');
      console.warn('   Consider extending the date range.');
      console.log('');
    }

    // Step 3: Configure bot
    console.log('⚙️  Step 3: Configuring trading strategy...');
    const botConfig: BotConfig = loadConfig({
      market: {
        tradingPair: symbol,
        timeframe: targetTimeframe,
        dataProvider: 'twelve-data',
      },
      risk: {
        accountBalance: initialBalance,
        riskPerTradePercent: riskPerTrade,
        maxPositionSize: 1.0,
        maxDailyLoss: initialBalance * 0.05, // 5% daily loss limit
        maxConsecutiveLosses: 3,
      },
      backtesting: {
        initialBalance,
        slippage: 0.05, // 0.05% slippage
        commission: 0.1, // 0.1% commission
        startDate,
        endDate,
      },
    });
    console.log('✅ Strategy configured (7-criteria system)');
    console.log('');

    // Step 4: Run backtest
    console.log('🔄 Step 4: Running backtest...');
    console.log('   Evaluating strategy against real market data...');
    console.log('');

    const backtestingService = new BacktestingService(botConfig, {
      initialBalance,
      slippage: 0.05,
      commission: 0.1,
    });
    const results = await backtestingService.runBacktest(candles, startDate, endDate);

    console.log('='.repeat(70));
    console.log('📊 BACKTEST RESULTS');
    console.log('='.repeat(70));
    console.log('');

    // Performance Metrics
    console.log('💰 Performance:');
    console.log(`   Initial Balance:     $${(results.initialBalance || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
    console.log(`   Final Balance:       $${(results.finalBalance || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
    console.log(`   Total P/L:           $${(results.totalProfitLoss || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (${(results.totalProfitLossPercent || 0).toFixed(2)}%)`);
    console.log(`   Max Drawdown:        $${(results.maxDrawdown || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (${(results.maxDrawdownPercent || 0).toFixed(2)}%)`);
    console.log('');

    // Trading Statistics
    console.log('📈 Trading Statistics:');
    console.log(`   Total Trades:        ${results.totalTrades || 0}`);
    console.log(`   Winning Trades:      ${results.winningTrades || 0} (${(results.winRate || 0).toFixed(2)}%)`);
    console.log(`   Losing Trades:       ${results.losingTrades || 0}`);
    console.log(`   Average Win:         $${(results.averageWin || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
    console.log(`   Average Loss:        $${(results.averageLoss || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
    console.log(`   Win/Loss Ratio:      ${(results.winLossRatio || 0).toFixed(2)}`);
    console.log(`   Profit Factor:       ${(results.profitFactor || 0).toFixed(2)}`);
    console.log(`   Expectancy:          $${(results.expectancy || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
    console.log('');

    // Costs
    console.log('💸 Costs:');
    console.log(`   Total Commission:    $${(results.totalCommission || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
    console.log(`   Total Slippage:      $${(results.totalSlippage || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
    console.log('');

    // Sharpe Ratio
    if (results.sharpeRatio !== undefined) {
      console.log('📊 Risk-Adjusted Returns:');
      console.log(`   Sharpe Ratio:        ${results.sharpeRatio.toFixed(2)}`);
      console.log('');
    }

    // Trade Breakdown
    if (results.totalTrades > 0 && results.trades && results.trades.length > 0) {
      console.log('📋 Trade Breakdown:');
      console.log(`   Long Trades:         ${results.trades.filter((t) => t.direction === 'LONG').length}`);
      console.log(`   Short Trades:        ${results.trades.filter((t) => t.direction === 'SHORT').length}`);
      console.log('');

      // Show first 5 trades
      console.log('🔍 Sample Trades (first 5):');
      results.trades.slice(0, 5).forEach((trade, idx) => {
        const pl = trade.profitLoss >= 0 ? `+$${trade.profitLoss.toFixed(2)}` : `-$${Math.abs(trade.profitLoss).toFixed(2)}`;
        console.log(`   ${idx + 1}. ${trade.direction} | Entry: $${trade.entryPrice.toFixed(2)} | Exit: $${trade.exitPrice.toFixed(2)} | P/L: ${pl}`);
      });
      console.log('');
    }

    // Rate Limit Info
    const rateLimitInfo = provider.getRateLimitInfo();
    console.log('⏱️  API Usage:');
    console.log(`   Remaining:           ${rateLimitInfo.remaining}/${rateLimitInfo.limit} (this minute)`);
    console.log('');

    // Summary
    console.log('='.repeat(70));
    if (results.totalTrades === 0) {
      console.log('⚠️  No trades were executed during this period.');
      console.log('');
      console.log('Possible reasons:');
      console.log('  - Market conditions did not meet the 7 entry criteria');
      console.log('  - Insufficient historical data for indicator calculations');
      console.log('  - Context filters blocked all potential trades');
      console.log('');
      console.log('💡 Recommendations:');
      console.log('  - Try a longer date range (4 weeks instead of 2)');
      console.log('  - Use 1m timeframe and aggregate to 3m for more data points');
      console.log('  - Review strategy criteria for real market applicability');
    } else {
      const performance = results.totalProfitLossPercent >= 0 ? '✅ Profitable' : '❌ Loss';
      console.log(`${performance} - Strategy ${results.totalProfitLossPercent >= 0 ? 'made' : 'lost'} ${Math.abs(results.totalProfitLossPercent).toFixed(2)}% over ${Math.round((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24))} days`);
    }
    console.log('='.repeat(70));
    console.log('');

    // Next steps
    console.log('📝 Next Steps:');
    console.log('  1. Review individual trades for strategy validation');
    console.log('  2. Compare results with manual trading performance');
    console.log('  3. Analyze periods where strategy criteria were/weren\'t met');
    console.log('  4. Consider parameter optimization if needed');
    console.log('');

  } catch (error) {
    console.error('');
    console.error('❌ Error during backtesting:');
    console.error('');
    if (error instanceof Error) {
      console.error(error.message);
      if (error.message.includes('Rate limit')) {
        console.error('');
        console.error('💡 Free tier: 8 requests/minute, 800/day');
        console.error('   Wait a minute and try again.');
      }
    } else {
      console.error(error);
    }
    process.exit(1);
  }
}

main();
