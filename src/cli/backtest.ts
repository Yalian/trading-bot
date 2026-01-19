#!/usr/bin/env node

import { Command } from 'commander';
import { loadConfig } from '@/config';
import { DatafeedService, MockDatafeedProvider } from '@/services/datafeed';
import { BacktestingService } from '@/services/backtesting';
import { ReportGenerator } from './report-generator';
import { ProgressBar } from './progress-bar';
import { BotConfig } from '@/core/types';

const program = new Command();

program
  .name('backtest')
  .description('Run backtesting on historical data')
  .version('1.0.0')
  .requiredOption('-s, --symbol <symbol>', 'Trading symbol (e.g., XAUUSD)')
  .requiredOption('-t, --timeframe <timeframe>', 'Timeframe in minutes (e.g., 3, 5, 15)')
  .requiredOption('--start <date>', 'Start date (YYYY-MM-DD)')
  .requiredOption('--end <date>', 'End date (YYYY-MM-DD)')
  .option('-b, --balance <amount>', 'Initial balance', '10000')
  .option('-r, --risk <percent>', 'Risk per trade percentage', '1.0')
  .option('--slippage <percent>', 'Slippage percentage', '0.1')
  .option('--commission <amount>', 'Commission per trade', '5')
  .option('-o, --output <directory>', 'Output directory for reports', './reports')
  .option('--export', 'Export detailed reports (CSV)', false)
  .option('--verbose', 'Show verbose logging', false);

program.parse(process.argv);

const options = program.opts();

async function runBacktest() {
  console.log('\n🤖 Trading Bot Backtesting Tool\n');
  console.log('═'.repeat(60));

  const startDate = new Date(options.start);
  const endDate = new Date(options.end);

  if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) {
    console.error('❌ Invalid date format. Use YYYY-MM-DD');
    process.exit(1);
  }

  if (startDate >= endDate) {
    console.error('❌ Start date must be before end date');
    process.exit(1);
  }

  console.log(`\n📋 Configuration:`);
  console.log(`   Symbol:           ${options.symbol}`);
  console.log(`   Timeframe:        ${options.timeframe} minutes`);
  console.log(`   Period:           ${options.start} to ${options.end}`);
  console.log(`   Initial Balance:  $${options.balance}`);
  console.log(`   Risk per Trade:   ${options.risk}%`);
  console.log(`   Slippage:         ${options.slippage}%`);
  console.log(`   Commission:       $${options.commission}`);
  console.log('\n' + '═'.repeat(60));

  try {
    const config: BotConfig = loadConfig({
      market: {
        tradingPair: options.symbol,
        timeframe: options.timeframe,
        dataProvider: 'mock',
      },
      risk: {
        accountBalance: parseFloat(options.balance),
        riskPerTradePercent: parseFloat(options.risk),
        maxPositionSize: 1.0,
        maxDailyLoss: 500,
        maxConsecutiveLosses: 3,
      },
      backtesting: {
        initialBalance: parseFloat(options.balance),
        slippage: parseFloat(options.slippage),
        commission: parseFloat(options.commission),
        startDate,
        endDate,
      },
    });

    console.log('\n📡 Fetching historical data...');

    const datafeedConfig = {
      baseUrl: 'mock',
      timeout: 5000,
      maxRetries: 3,
      retryDelay: 1000,
      cacheEnabled: true,
      cacheTTL: 60000,
    };

    const mockProvider = new MockDatafeedProvider();
    const datafeedService = new DatafeedService(mockProvider, datafeedConfig);

    const response = await datafeedService.fetchHistoricalData({
      symbol: options.symbol,
      timeframe: options.timeframe,
      startDate,
      endDate,
    });

    console.log(`✅ Fetched ${response.data.length} candles`);

    const backtestConfig = {
      initialBalance: parseFloat(options.balance),
      slippage: parseFloat(options.slippage),
      commission: parseFloat(options.commission),
    };

    const backtestingService = new BacktestingService(config, backtestConfig);

    console.log('\n🔄 Running backtest...\n');

    const progressBar = new ProgressBar(response.data.length);

    const originalLog = console.log;
    if (!options.verbose) {
      console.log = () => {};
    }

    const intervalId = setInterval(() => {
      const position = backtestingService.getPositionManager().getCurrentPosition();
      const balance = backtestingService.getPositionManager().getBalance();
      const trades = backtestingService.getPositionManager().getTrades().length;

      progressBar.update(
        Math.min(response.data.length, trades * 10),
        `Balance: $${balance.toFixed(2)} | Trades: ${trades} | Open: ${position ? 'Yes' : 'No'}`
      );
    }, 100);

    const result = await backtestingService.runBacktest(
      response.data,
      startDate,
      endDate
    );

    clearInterval(intervalId);
    progressBar.complete();

    console.log = originalLog;

    console.log('\n✅ Backtest completed!\n');
    console.log('═'.repeat(60));

    const reportGenerator = new ReportGenerator();
    const summary = reportGenerator.generateSummaryReport(result);
    console.log(summary);

    if (result.trades.length > 0) {
      console.log('\n📈 Recent Trades (Last 5):');
      console.log('─'.repeat(60));

      const recentTrades = result.trades.slice(-5);
      recentTrades.forEach((trade, idx) => {
        const plSign = (trade.profitLoss || 0) >= 0 ? '+' : '';
        const plColor = (trade.profitLoss || 0) >= 0 ? '🟢' : '🔴';

        console.log(
          `${plColor} Trade #${result.trades.length - recentTrades.length + idx + 1}: ` +
            `${trade.direction} @ $${trade.entryPrice.toFixed(2)} → ` +
            `$${trade.exitPrice?.toFixed(2)} | ` +
            `${plSign}$${trade.profitLoss?.toFixed(2)} (${plSign}${trade.profitLossPercent?.toFixed(2)}%)`
        );
      });
    }

    if (options.export) {
      console.log('\n📁 Exporting reports...');
      reportGenerator.exportFullReport(result, options.output);
    }

    console.log('\n' + '═'.repeat(60));

    const returnPercent = result.metrics.netProfitPercent;
    if (returnPercent > 0) {
      console.log(`\n✅ Strategy is profitable: +${returnPercent.toFixed(2)}%`);
    } else if (returnPercent < 0) {
      console.log(`\n❌ Strategy is not profitable: ${returnPercent.toFixed(2)}%`);
    } else {
      console.log(`\n⚖️  Strategy broke even: ${returnPercent.toFixed(2)}%`);
    }

    console.log('\n');
  } catch (error) {
    console.error('\n❌ Error running backtest:', error);
    process.exit(1);
  }
}

runBacktest();
