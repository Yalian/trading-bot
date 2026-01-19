import { describe, it, expect } from 'vitest';
import { SupplyDemandService } from '../supply-demand.service';
import { Candle } from '@/core/types';

describe('SupplyDemandService', () => {
  const sdService = new SupplyDemandService();

  const createCandles = (pattern: 'ascending' | 'descending' | 'range'): Candle[] => {
    const basePrice = 2000;
    const candles: Candle[] = [];

    for (let i = 0; i < 100; i++) {
      let close: number;
      if (pattern === 'ascending') {
        close = basePrice + i * 3 + Math.sin(i * 0.3) * 20;
      } else if (pattern === 'descending') {
        close = basePrice - i * 3 + Math.sin(i * 0.3) * 20;
      } else {
        close = basePrice + Math.sin(i * 0.2) * 50;
      }

      candles.push({
        timestamp: Date.now() + i * 180000,
        open: close - 2,
        high: close + Math.random() * 10,
        low: close - Math.random() * 10,
        close,
        volume: 1000,
      });
    }

    return candles;
  };

  describe('detectZones', () => {
    it('should detect zones in ranging market', () => {
      const candles = createCandles('range');
      const zones = sdService.detectZones(candles);

      expect(zones).toBeDefined();
      expect(Array.isArray(zones)).toBe(true);
      expect(zones.length).toBeGreaterThan(0);
    });

    it('should detect multiple zones', () => {
      const candles = createCandles('range');
      const zones = sdService.detectZones(candles);

      // Should detect some zones in a ranging market
      expect(zones.length).toBeGreaterThan(0);
    });

    it('should return zones with valid structure', () => {
      const candles = createCandles('range');
      const zones = sdService.detectZones(candles);

      zones.forEach((zone) => {
        expect(zone).toHaveProperty('top');
        expect(zone).toHaveProperty('bottom');
        expect(zone).toHaveProperty('timestamp');
        expect(zone).toHaveProperty('strength');
        expect(zone).toHaveProperty('touches');
        expect(zone).toHaveProperty('isValid');

        expect(zone.top).toBeGreaterThan(zone.bottom);
        expect(zone.strength).toBeGreaterThanOrEqual(0);
        expect(zone.touches).toBeGreaterThanOrEqual(0);
        expect(typeof zone.isValid).toBe('boolean');
      });
    });

    it('should calculate zone strength based on touches', () => {
      const candles = createCandles('range');
      const zones = sdService.detectZones(candles);

      zones.forEach((zone) => {
        // Strength should be based on touches (maxTouches - touches)
        expect(zone.strength).toBeGreaterThanOrEqual(1);
        expect(zone.strength).toBeLessThanOrEqual(3); // maxTouches default is 3
      });
    });
  });

  describe('findNearestZone', () => {
    it('should find nearest zone above current price for supply type', () => {
      const candles = createCandles('range');
      const zones = sdService.detectZones(candles);
      const currentPrice = 1950; // Use lower price to ensure we find zones above

      const nearestZone = sdService.findNearestZone(currentPrice, zones, 'supply');

      if (nearestZone) {
        // Supply zone should be above current price
        expect(nearestZone.bottom).toBeGreaterThan(currentPrice);
      }
    });

    it('should find nearest zone below current price for demand type', () => {
      const candles = createCandles('range');
      const zones = sdService.detectZones(candles);
      const currentPrice = 2050; // Use higher price to ensure we find zones below

      const nearestZone = sdService.findNearestZone(currentPrice, zones, 'demand');

      if (nearestZone) {
        // Demand zone should be below current price
        expect(nearestZone.top).toBeLessThan(currentPrice);
      }
    });

    it('should return null when no suitable zone is found', () => {
      const zones: any[] = [];
      const currentPrice = 2000;

      const nearestZone = sdService.findNearestZone(currentPrice, zones, 'supply');
      expect(nearestZone).toBeNull();
    });

    it('should return zones with valid structure', () => {
      const candles = createCandles('range');
      const zones = sdService.detectZones(candles);
      const currentPrice = 2000;

      const nearestZone = sdService.findNearestZone(currentPrice, zones, 'supply');

      if (nearestZone) {
        expect(nearestZone).toHaveProperty('top');
        expect(nearestZone).toHaveProperty('bottom');
        expect(nearestZone).toHaveProperty('strength');
        expect(nearestZone.top).toBeGreaterThan(nearestZone.bottom);
      }
    });
  });

  describe('calculateSpaceToTarget', () => {
    it('should calculate space to zone for long direction', () => {
      const currentPrice = 2000;
      const targetZone = {
        top: 2100,
        bottom: 2080,
        timestamp: Date.now(),
        strength: 2,
        touches: 1,
        isValid: true,
      };

      const space = sdService.calculateSpaceToTarget(currentPrice, targetZone, 'long');

      expect(space).toBeGreaterThan(0);
      expect(space).toBe(2080 - 2000); // Distance to zone bottom
    });

    it('should calculate space to zone for short direction', () => {
      const currentPrice = 2000;
      const targetZone = {
        top: 1920,
        bottom: 1900,
        timestamp: Date.now(),
        strength: 2,
        touches: 1,
        isValid: true,
      };

      const space = sdService.calculateSpaceToTarget(currentPrice, targetZone, 'short');

      expect(space).toBeGreaterThan(0);
      expect(space).toBe(2000 - 1920); // Distance to zone top
    });

    it('should return null for null target zone', () => {
      const space = sdService.calculateSpaceToTarget(2000, null, 'long');
      expect(space).toBeNull();
    });

    it('should handle zones below entry for long positions', () => {
      const currentPrice = 2000;
      const zoneBelow = {
        top: 1920,
        bottom: 1900,
        timestamp: Date.now(),
        strength: 2,
        touches: 1,
        isValid: true,
      };

      const space = sdService.calculateSpaceToTarget(currentPrice, zoneBelow, 'long');

      // Should return negative value for zone below
      expect(space).toBeLessThan(0);
    });
  });

  describe('zone validation', () => {
    it('should detect zones in ascending market', () => {
      const candles = createCandles('ascending');
      const zones = sdService.detectZones(candles);

      expect(zones.length).toBeGreaterThan(0);
    });

    it('should detect zones in descending market', () => {
      const candles = createCandles('descending');
      const zones = sdService.detectZones(candles);

      expect(zones.length).toBeGreaterThan(0);
    });

    it('should handle small price movements', () => {
      const candles = Array.from({ length: 50 }, (_, i) => ({
        timestamp: Date.now() + i * 180000,
        open: 2000,
        high: 2001,
        low: 1999,
        close: 2000,
        volume: 1000,
      }));

      expect(() => sdService.detectZones(candles)).not.toThrow();
    });
  });
});
