import { defineConfig } from 'vite';
import path from 'path';

export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  build: {
    lib: {
      entry: path.resolve(__dirname, 'src/index.ts'),
      name: 'TradingBot',
      fileName: (format) => `trading-bot.${format}.js`,
    },
    rollupOptions: {
      external: ['ws', 'axios', 'winston', 'dotenv', 'technicalindicators'],
    },
  },
});
