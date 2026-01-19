import { BacktestResult, Trade, EquityPoint } from '@/services/backtesting';
import { writeFileSync } from 'fs';
import { join } from 'path';

export class ReportGenerator {
  generateSummaryReport(result: BacktestResult): string {
    const { metrics, trades, startDate, endDate, initialBalance, finalBalance, duration } =
      result;

    const durationInDays = Math.ceil(
      (endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24)
    );

    const report = `
╔════════════════════════════════════════════════════════════════╗
║               BACKTESTING SUMMARY REPORT                       ║
╚════════════════════════════════════════════════════════════════╝

PERIOD INFORMATION
  Start Date:           ${startDate.toISOString().split('T')[0]}
  End Date:             ${endDate.toISOString().split('T')[0]}
  Duration:             ${durationInDays} days
  Processing Time:      ${duration}ms

ACCOUNT PERFORMANCE
  Initial Balance:      $${initialBalance.toFixed(2)}
  Final Balance:        $${finalBalance.toFixed(2)}
  Net Profit:           $${metrics.netProfit.toFixed(2)}
  Net Profit %:         ${metrics.netProfitPercent.toFixed(2)}%
  Total Commission:     $${metrics.totalCommission.toFixed(2)}

TRADE STATISTICS
  Total Trades:         ${metrics.totalTrades}
  Winning Trades:       ${metrics.winningTrades}
  Losing Trades:        ${metrics.losingTrades}
  Win Rate:             ${metrics.winRate.toFixed(2)}%

PROFIT & LOSS
  Total Profit:         $${metrics.totalProfit.toFixed(2)}
  Total Loss:           $${metrics.totalLoss.toFixed(2)}
  Average Win:          $${metrics.averageWin.toFixed(2)}
  Average Loss:         $${metrics.averageLoss.toFixed(2)}
  Largest Win:          $${metrics.largestWin.toFixed(2)}
  Largest Loss:         $${metrics.largestLoss.toFixed(2)}

RISK METRICS
  Profit Factor:        ${metrics.profitFactor.toFixed(2)}
  Expectancy:           $${metrics.expectancy.toFixed(2)}
  Avg R/R Ratio:        ${metrics.averageRiskRewardRatio.toFixed(2)}
  Max Drawdown:         $${metrics.maxDrawdown.toFixed(2)}
  Max Drawdown %:       ${metrics.maxDrawdownPercent.toFixed(2)}%
  Sharpe Ratio:         ${metrics.sharpeRatio.toFixed(2)}

═══════════════════════════════════════════════════════════════════
`;

    return report;
  }

  generateTradeLog(trades: Trade[]): string {
    let log = `
TRADE LOG
═══════════════════════════════════════════════════════════════════
`;

    trades.forEach((trade, index) => {
      const entryDate = new Date(trade.entryTime).toISOString();
      const exitDate = trade.exitTime
        ? new Date(trade.exitTime).toISOString()
        : 'N/A';
      const durationMin = trade.duration
        ? Math.floor(trade.duration / 60000)
        : 0;

      log += `
Trade #${index + 1} (${trade.id})
  Direction:        ${trade.direction}
  Entry Time:       ${entryDate}
  Exit Time:        ${exitDate}
  Duration:         ${durationMin} minutes
  Entry Price:      $${trade.entryPrice.toFixed(2)}
  Exit Price:       $${trade.exitPrice?.toFixed(2) || 'N/A'}
  Stop Loss:        $${trade.stopLoss.toFixed(2)}
  Take Profit:      $${trade.takeProfit.toFixed(2)}
  Size:             ${trade.size.toFixed(2)}
  P/L:              $${trade.profitLoss?.toFixed(2) || 'N/A'}
  P/L %:            ${trade.profitLossPercent?.toFixed(2) || 'N/A'}%
  Exit Reason:      ${trade.exitReason || 'N/A'}
  R/R Ratio:        ${trade.riskRewardRatio.toFixed(2)}
───────────────────────────────────────────────────────────────────
`;
    });

    return log;
  }

  exportTradeLogToCsv(trades: Trade[], outputPath: string): void {
    const headers = [
      'Trade ID',
      'Direction',
      'Entry Time',
      'Exit Time',
      'Duration (min)',
      'Entry Price',
      'Exit Price',
      'Stop Loss',
      'Take Profit',
      'Size',
      'P/L ($)',
      'P/L (%)',
      'Exit Reason',
      'R/R Ratio',
    ];

    const rows = trades.map((trade) => [
      trade.id,
      trade.direction,
      new Date(trade.entryTime).toISOString(),
      trade.exitTime ? new Date(trade.exitTime).toISOString() : '',
      trade.duration ? Math.floor(trade.duration / 60000).toString() : '0',
      trade.entryPrice.toFixed(2),
      trade.exitPrice?.toFixed(2) || '',
      trade.stopLoss.toFixed(2),
      trade.takeProfit.toFixed(2),
      trade.size.toFixed(2),
      trade.profitLoss?.toFixed(2) || '',
      trade.profitLossPercent?.toFixed(2) || '',
      trade.exitReason || '',
      trade.riskRewardRatio.toFixed(2),
    ]);

    const csv = [headers, ...rows].map((row) => row.join(',')).join('\n');

    writeFileSync(outputPath, csv, 'utf-8');
  }

  exportEquityCurveToCsv(equityCurve: EquityPoint[], outputPath: string): void {
    const headers = [
      'Timestamp',
      'Date',
      'Balance ($)',
      'Equity ($)',
      'Drawdown ($)',
      'Drawdown (%)',
    ];

    const rows = equityCurve.map((point) => [
      point.timestamp.toString(),
      new Date(point.timestamp).toISOString(),
      point.balance.toFixed(2),
      point.equity.toFixed(2),
      point.drawdown.toFixed(2),
      point.drawdownPercent.toFixed(2),
    ]);

    const csv = [headers, ...rows].map((row) => row.join(',')).join('\n');

    writeFileSync(outputPath, csv, 'utf-8');
  }

  exportFullReport(result: BacktestResult, baseOutputPath: string): void {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const summaryPath = join(baseOutputPath, `backtest-summary-${timestamp}.txt`);
    const tradeLogPath = join(baseOutputPath, `trade-log-${timestamp}.csv`);
    const equityCurvePath = join(baseOutputPath, `equity-curve-${timestamp}.csv`);

    const summary = this.generateSummaryReport(result);
    writeFileSync(summaryPath, summary, 'utf-8');

    this.exportTradeLogToCsv(result.trades, tradeLogPath);
    this.exportEquityCurveToCsv(result.equityCurve, equityCurvePath);

    console.log('\n📊 Reports exported:');
    console.log(`   Summary:      ${summaryPath}`);
    console.log(`   Trade Log:    ${tradeLogPath}`);
    console.log(`   Equity Curve: ${equityCurvePath}`);
  }
}
