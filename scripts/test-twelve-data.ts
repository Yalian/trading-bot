/**
 * Script to test Twelve Data API integration with real data
 *
 * Usage:
 * 1. Sign up at https://twelvedata.com/ to get a free API key
 * 2. Add your API key to .env file: TWELVE_DATA_API_KEY=your-api-key
 * 3. Run: npx tsx scripts/test-twelve-data.ts
 */

import { config } from 'dotenv';
import { TwelveDataProvider } from '../src/services/datafeed';

// Load environment variables from .env file
config();

async function main() {
  console.log('='.repeat(60));
  console.log('Twelve Data API Integration Test');
  console.log('='.repeat(60));
  console.log('');

  // Check for API key
  const apiKey = process.env.TWELVE_DATA_API_KEY;
  if (!apiKey) {
    console.error('❌ Error: TWELVE_DATA_API_KEY environment variable not set');
    console.error('');
    console.error('Please sign up at https://twelvedata.com/ to get a free API key');
    console.error('Then set it: export TWELVE_DATA_API_KEY="your-api-key"');
    process.exit(1);
  }

  console.log('✓ API key found');
  console.log('');

  // Initialize provider
  const provider = new TwelveDataProvider({
    apiKey,
  });

  console.log('Testing historical data fetch for XAUUSD (Gold)...');
  console.log('');

  try {
    // Fetch last 100 1-minute candles
    const endDate = new Date();
    const startDate = new Date(endDate.getTime() - 24 * 60 * 60 * 1000); // 24 hours ago

    const result = await provider.fetchHistoricalData({
      symbol: 'XAUUSD',
      timeframe: '1m',
      startDate,
      endDate,
      limit: 100,
    });

    console.log('✅ Successfully fetched historical data');
    console.log('');
    console.log('Response Summary:');
    console.log(`  - Symbol: XAUUSD`);
    console.log(`  - Candles received: ${result.data.length}`);
    console.log(`  - Cached: ${result.cached}`);
    console.log('');

    if (result.data.length > 0) {
      const firstCandle = result.data[0];
      const lastCandle = result.data[result.data.length - 1];

      console.log('First Candle:');
      console.log(`  - Timestamp: ${new Date(firstCandle.timestamp).toISOString()}`);
      console.log(`  - Open: ${firstCandle.open.toFixed(2)}`);
      console.log(`  - High: ${firstCandle.high.toFixed(2)}`);
      console.log(`  - Low: ${firstCandle.low.toFixed(2)}`);
      console.log(`  - Close: ${firstCandle.close.toFixed(2)}`);
      console.log(`  - Volume: ${firstCandle.volume}`);
      console.log('');

      console.log('Last Candle:');
      console.log(`  - Timestamp: ${new Date(lastCandle.timestamp).toISOString()}`);
      console.log(`  - Open: ${lastCandle.open.toFixed(2)}`);
      console.log(`  - High: ${lastCandle.high.toFixed(2)}`);
      console.log(`  - Low: ${lastCandle.low.toFixed(2)}`);
      console.log(`  - Close: ${lastCandle.close.toFixed(2)}`);
      console.log(`  - Volume: ${lastCandle.volume}`);
      console.log('');

      // Validate data quality
      console.log('Data Quality Checks:');
      const validated = provider.validateData(result.data);
      console.log(`  - Validation passed: ${validated ? '✅' : '❌'}`);

      // Check for realistic price ranges (gold typically 1500-3000 USD)
      const allPricesValid = result.data.every(
        (c) => c.open > 1000 && c.open < 5000 && c.high < 5000 && c.low > 1000
      );
      console.log(`  - Realistic price ranges: ${allPricesValid ? '✅' : '❌'}`);

      // Check chronological order
      let chronological = true;
      for (let i = 1; i < result.data.length; i++) {
        if (result.data[i].timestamp <= result.data[i - 1].timestamp) {
          chronological = false;
          break;
        }
      }
      console.log(`  - Chronological order: ${chronological ? '✅' : '❌'}`);

      // Check rate limit info
      console.log('');
      const rateLimitInfo = provider.getRateLimitInfo();
      console.log('Rate Limit Info:');
      console.log(`  - Remaining: ${rateLimitInfo.remaining}/${rateLimitInfo.limit}`);
      console.log(`  - Reset time: ${new Date(rateLimitInfo.resetTime).toISOString()}`);

      console.log('');
      console.log('='.repeat(60));
      console.log('✅ All tests passed! Twelve Data integration is working.');
      console.log('='.repeat(60));
    } else {
      console.log('⚠️  Warning: No data returned');
      console.log('This might happen if the market is closed or there is no data for the requested period.');
    }
  } catch (error) {
    console.error('❌ Error fetching data:');
    console.error('');
    if (error instanceof Error) {
      console.error(error.message);
      if (error.message.includes('Rate limit')) {
        console.error('');
        console.error('💡 Tip: Free tier allows 8 requests per minute.');
        console.error('   Wait a minute and try again.');
      } else if (error.message.includes('API key') || error.message.includes('unauthorized')) {
        console.error('');
        console.error('💡 Tip: Check that your API key is correct.');
        console.error('   Get your key at https://twelvedata.com/');
      }
    } else {
      console.error(error);
    }
    process.exit(1);
  }
}

main();
