# Twelve Data API Setup Guide

This guide explains how to set up and use the Twelve Data API for accessing real historical market data.

## Why Twelve Data?

TradingView does not offer a public API for retrieving historical market data. Their REST API is designed for brokers to **provide** data to TradingView, not for developers to **retrieve** data from TradingView.

Twelve Data provides a reliable alternative with:
- ✅ Free tier with 800 API calls per day (8 per minute)
- ✅ Support for XAUUSD (Gold) and other commodities
- ✅ OHLCV (Open, High, Low, Close, Volume) data
- ✅ Multiple timeframes (1min, 5min, 15min, 1h, etc.)
- ✅ Simple API key authentication
- ✅ JSON response format

## Getting Started

### 1. Sign Up for Twelve Data

1. Visit [https://twelvedata.com/](https://twelvedata.com/)
2. Click "Get API Key" or "Sign Up"
3. Create a free account
4. Navigate to your dashboard to get your API key

### 2. Configure Your API Key

Add your API key to your `.env` file:

```bash
# Copy the example file
cp .env.example .env

# Edit .env and add your API key
TWELVE_DATA_API_KEY=your_actual_api_key_here
```

**Important**: Never commit your `.env` file to version control. It's already in `.gitignore`.

### 3. Test the Integration

Run the test script to verify your API key works:

```bash
npx tsx scripts/test-twelve-data.ts
```

You should see output like:

```
============================================================
Twelve Data API Integration Test
============================================================

✓ API key found

Testing historical data fetch for XAUUSD (Gold)...

✅ Successfully fetched historical data

Response Summary:
  - Symbol: XAUUSD
  - Candles received: 100
  - Cached: false

First Candle:
  - Timestamp: 2024-01-14T09:00:00.000Z
  - Open: 2050.25
  - High: 2055.80
  - Low: 2048.10
  - Close: 2053.45
  - Volume: 0

...

============================================================
✅ All tests passed! Twelve Data integration is working.
============================================================
```

## Usage in Code

### Basic Example

```typescript
import { TwelveDataProvider } from './src/services/datafeed';

// Initialize the provider
const provider = new TwelveDataProvider({
  apiKey: process.env.TWELVE_DATA_API_KEY!,
});

// Fetch historical data
const result = await provider.fetchHistoricalData({
  symbol: 'XAUUSD',           // Gold in USD
  timeframe: '1m',            // 1-minute candles
  startDate: new Date('2024-01-01'),
  endDate: new Date('2024-01-02'),
  limit: 100,                 // Optional: max 5000
});

// Access the candles
console.log(`Received ${result.data.length} candles`);
result.data.forEach(candle => {
  console.log({
    time: new Date(candle.timestamp),
    open: candle.open,
    high: candle.high,
    low: candle.low,
    close: candle.close,
    volume: candle.volume,
  });
});
```

### Using with DatafeedService

```typescript
import { DatafeedService, TwelveDataProvider } from './src/services/datafeed';

const provider = new TwelveDataProvider({
  apiKey: process.env.TWELVE_DATA_API_KEY!,
});

const datafeedService = new DatafeedService(provider, {
  apiKey: process.env.TWELVE_DATA_API_KEY,
  baseUrl: 'https://api.twelvedata.com',
  timeout: 30000,
  maxRetries: 3,
  retryDelay: 1000,
  cacheEnabled: true,
  cacheTTL: 3600000, // 1 hour
});

const data = await datafeedService.fetchHistoricalData({
  symbol: 'XAUUSD',
  timeframe: '3m',
  startDate: new Date('2024-01-01'),
  endDate: new Date('2024-01-15'),
});
```

## API Limits

### Free Tier
- **8 API calls per minute**
- **800 API calls per day**
- Access to real-time and historical data
- All markets (stocks, forex, crypto, commodities)

### Paid Tiers
If you need more requests, Twelve Data offers paid plans:
- **Basic**: $79/month - 800 calls/min
- **Pro**: $159/month - 3000 calls/min
- **Ultra**: Custom pricing

See [pricing page](https://twelvedata.com/pricing) for details.

## Supported Symbols

### Commodities
- `XAU/USD` or `XAUUSD` - Gold
- `XAG/USD` - Silver
- `XPT/USD` - Platinum
- `XPD/USD` - Palladium

### Forex Pairs
- `EUR/USD`, `GBP/USD`, `USD/JPY`, etc.

### Stocks & Crypto
- US stocks: `AAPL`, `MSFT`, `TSLA`
- Cryptocurrencies: `BTC/USD`, `ETH/USD`

## Supported Timeframes

The provider supports these timeframes:
- `1m`, `5m`, `15m`, `30m`, `45m` - Minutes
- `1h`, `2h`, `4h` - Hours
- `1d` - Daily
- `1w` - Weekly
- `1mo` - Monthly

**Note**: The bot strategy uses 3-minute candles (`3m`), which Twelve Data supports.

## Error Handling

The provider handles common errors:

### Rate Limit Exceeded (429)
```
Error: Rate limit exceeded. Please wait before making more requests.
```
**Solution**: Wait 1 minute or upgrade to a paid plan.

### Invalid API Key (401/403)
```
Error: Invalid API key or unauthorized access.
```
**Solution**: Check your API key in the `.env` file.

### Symbol Not Found (404)
```
Error: Symbol XAUUSD not found.
```
**Solution**: Verify the symbol format (try `XAU/USD` instead of `XAUUSD`).

## Data Validation

The provider automatically validates all data:
- ✅ Non-empty responses
- ✅ Positive prices (open, high, low, close > 0)
- ✅ Valid OHLC relationships (high >= open, high >= close, low <= open, low <= close)
- ✅ Chronological order (timestamps increasing)

Invalid data is rejected with a clear error message.

## Best Practices

1. **Cache Aggressively**: Enable caching to reduce API calls
2. **Batch Requests**: Fetch larger date ranges when possible (up to 5000 candles)
3. **Monitor Rate Limits**: Check `getRateLimitInfo()` before making calls
4. **Handle Errors**: Always wrap API calls in try-catch blocks
5. **Use Environment Variables**: Never hardcode API keys

## Troubleshooting

### No Data Returned
Market may be closed or no trading during the requested period. Try:
- Different date range
- Different symbol
- Check [Twelve Data status](https://status.twelvedata.com/)

### Timeout Errors
Increase timeout in provider config:
```typescript
const provider = new TwelveDataProvider({
  apiKey: process.env.TWELVE_DATA_API_KEY!,
  timeout: 60000, // 60 seconds
});
```

### Connection Issues
Check your internet connection and firewall settings. Twelve Data API requires outbound HTTPS access.

## Next Steps

After setting up Twelve Data:
1. ✅ Run the test script to verify integration
2. ⏭️ Run backtesting with real historical data
3. ⏭️ Validate strategy signals against real market movements
4. ⏭️ Compare bot performance vs manual trading

See [BACKTESTING.md](./BACKTESTING.md) for running backtests with real data.

## Resources

- [Twelve Data Website](https://twelvedata.com/)
- [Twelve Data API Documentation](https://twelvedata.com/docs)
- [Twelve Data Pricing](https://twelvedata.com/pricing)
- [Twelve Data Support](https://support.twelvedata.com/)
