import { describe, it, expect, beforeEach } from 'vitest';
import { RollingBuffer } from '../rolling-buffer';
import { Candle } from '@/core/types';

describe('RollingBuffer', () => {
  let buffer: RollingBuffer;
  const bufferSizeMinutes = 6;
  const timeframeMinutes = 3;

  beforeEach(() => {
    buffer = new RollingBuffer(bufferSizeMinutes, timeframeMinutes);
  });

  const createCandle = (timestamp: number, close: number): Candle => ({
    timestamp,
    open: close - 1,
    high: close + 2,
    low: close - 2,
    close,
    volume: 1000,
  });

  describe('initialization', () => {
    it('should initialize with correct max size', () => {
      expect(buffer.getMaxSize()).toBe(2);
      expect(buffer.getSize()).toBe(0);
      expect(buffer.isFull()).toBe(false);
    });

    it('should initialize with historical data', () => {
      const historicalCandles = [
        createCandle(1000, 100),
        createCandle(2000, 101),
        createCandle(3000, 102),
        createCandle(4000, 103),
      ];

      buffer.initialize(historicalCandles);

      expect(buffer.getSize()).toBe(2);
      expect(buffer.getBuffer()[0].timestamp).toBe(3000);
      expect(buffer.getBuffer()[1].timestamp).toBe(4000);
    });
  });

  describe('push operations', () => {
    it('should push candles to buffer', () => {
      const candle = createCandle(1000, 100);
      buffer.push(candle);

      expect(buffer.getSize()).toBe(1);
      expect(buffer.getLatest()).toEqual(candle);
    });

    it('should maintain max buffer size', () => {
      buffer.push(createCandle(1000, 100));
      buffer.push(createCandle(2000, 101));
      buffer.push(createCandle(3000, 102));

      expect(buffer.getSize()).toBe(2);
      expect(buffer.getBuffer()[0].timestamp).toBe(2000);
      expect(buffer.getBuffer()[1].timestamp).toBe(3000);
    });

    it('should mark buffer as full when at max size', () => {
      expect(buffer.isFull()).toBe(false);

      buffer.push(createCandle(1000, 100));
      expect(buffer.isFull()).toBe(false);

      buffer.push(createCandle(2000, 101));
      expect(buffer.isFull()).toBe(true);
    });
  });

  describe('update operations', () => {
    it('should update existing candle', () => {
      buffer.push(createCandle(1000, 100));

      const updatedCandle = createCandle(1000, 105);
      buffer.update(updatedCandle);

      expect(buffer.getSize()).toBe(1);
      expect(buffer.getLatest()?.close).toBe(105);
    });

    it('should push new candle if timestamp is newer', () => {
      buffer.push(createCandle(1000, 100));

      const newCandle = createCandle(2000, 101);
      buffer.update(newCandle);

      expect(buffer.getSize()).toBe(2);
      expect(buffer.getLatest()?.timestamp).toBe(2000);
    });

    it('should handle update on empty buffer', () => {
      const candle = createCandle(1000, 100);
      buffer.update(candle);

      expect(buffer.getSize()).toBe(1);
      expect(buffer.getLatest()).toEqual(candle);
    });

    it('should warn on out-of-order candle', () => {
      buffer.push(createCandle(2000, 100));

      const oldCandle = createCandle(1000, 99);
      buffer.update(oldCandle);

      expect(buffer.getSize()).toBe(1);
      expect(buffer.getLatest()?.timestamp).toBe(2000);
    });
  });

  describe('getters', () => {
    it('should get buffer copy', () => {
      buffer.push(createCandle(1000, 100));
      buffer.push(createCandle(2000, 101));

      const bufferCopy = buffer.getBuffer();
      expect(bufferCopy.length).toBe(2);

      bufferCopy.push(createCandle(3000, 102));
      expect(buffer.getSize()).toBe(2);
    });

    it('should get latest candle', () => {
      buffer.push(createCandle(1000, 100));
      buffer.push(createCandle(2000, 101));

      const latest = buffer.getLatest();
      expect(latest?.timestamp).toBe(2000);
      expect(latest?.close).toBe(101);
    });

    it('should return null for latest when buffer is empty', () => {
      expect(buffer.getLatest()).toBeNull();
    });

    it('should get buffer size', () => {
      expect(buffer.getSize()).toBe(0);

      buffer.push(createCandle(1000, 100));
      expect(buffer.getSize()).toBe(1);

      buffer.push(createCandle(2000, 101));
      expect(buffer.getSize()).toBe(2);
    });

    it('should get time range', () => {
      buffer.push(createCandle(1000, 100));
      buffer.push(createCandle(2000, 101));

      const range = buffer.getTimeRange();
      expect(range).toEqual({ start: 1000, end: 2000 });
    });

    it('should return null for time range when buffer is empty', () => {
      expect(buffer.getTimeRange()).toBeNull();
    });
  });

  describe('validation', () => {
    it('should validate correct buffer', () => {
      buffer.push(createCandle(1000, 100));
      buffer.push(createCandle(2000, 101));

      expect(buffer.validate()).toBe(true);
    });

    it('should validate empty buffer', () => {
      expect(buffer.validate()).toBe(true);
    });

    it('should check minimum data requirement', () => {
      expect(buffer.hasMinimumData(2)).toBe(false);

      buffer.push(createCandle(1000, 100));
      expect(buffer.hasMinimumData(2)).toBe(false);

      buffer.push(createCandle(2000, 101));
      expect(buffer.hasMinimumData(2)).toBe(true);

      expect(buffer.hasMinimumData(3)).toBe(false);
    });
  });

  describe('clear operations', () => {
    it('should clear buffer', () => {
      buffer.push(createCandle(1000, 100));
      buffer.push(createCandle(2000, 101));

      expect(buffer.getSize()).toBe(2);

      buffer.clear();

      expect(buffer.getSize()).toBe(0);
      expect(buffer.getLatest()).toBeNull();
    });
  });

  describe('edge cases', () => {
    it('should handle single candle buffer', () => {
      const singleBuffer = new RollingBuffer(3, 3);
      expect(singleBuffer.getMaxSize()).toBe(1);

      singleBuffer.push(createCandle(1000, 100));
      expect(singleBuffer.isFull()).toBe(true);

      singleBuffer.push(createCandle(2000, 101));
      expect(singleBuffer.getSize()).toBe(1);
      expect(singleBuffer.getLatest()?.timestamp).toBe(2000);
    });

    it('should handle large buffer', () => {
      const largeBuffer = new RollingBuffer(120, 1);
      expect(largeBuffer.getMaxSize()).toBe(120);

      for (let i = 0; i < 150; i++) {
        largeBuffer.push(createCandle(i * 60000, 100 + i));
      }

      expect(largeBuffer.getSize()).toBe(120);
      expect(largeBuffer.isFull()).toBe(true);
    });

    it('should handle rapid updates to same candle', () => {
      buffer.push(createCandle(1000, 100));

      buffer.update(createCandle(1000, 101));
      buffer.update(createCandle(1000, 102));
      buffer.update(createCandle(1000, 103));

      expect(buffer.getSize()).toBe(1);
      expect(buffer.getLatest()?.close).toBe(103);
    });

    it('should handle fractional buffer sizes', () => {
      const fractionalBuffer = new RollingBuffer(5, 3);
      expect(fractionalBuffer.getMaxSize()).toBe(2);
    });
  });
});
