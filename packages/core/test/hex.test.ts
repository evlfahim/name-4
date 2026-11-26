import { describe, it, expect } from 'vitest';
import {
  hexKey, parseHexKey, hexEquals, hexAdd, hexNeighbors, hexDistance,
  hexRing, hexRange, hexLine, hexRound, hexToPixel, hexFromPixel, HEX_DIRECTIONS,
} from '@core/hex';

describe('hex model', () => {
  it('hexKey/parseHexKey round-trip', () => {
    const h = { q: -3, r: 5 };
    expect(parseHexKey(hexKey(h))).toEqual(h);
  });

  it('hexEquals compares q/r', () => {
    expect(hexEquals({ q: 1, r: 2 }, { q: 1, r: 2 })).toBe(true);
    expect(hexEquals({ q: 1, r: 2 }, { q: 2, r: 1 })).toBe(false);
  });

  it('neighbors are 6 distinct hexes at distance 1', () => {
    const n = hexNeighbors({ q: 2, r: -1 });
    expect(n).toHaveLength(6);
    const keys = new Set(n.map(hexKey));
    expect(keys.size).toBe(6);
    for (const m of n) expect(hexDistance({ q: 2, r: -1 }, m)).toBe(1);
  });

  it('distance is symmetric and zero for same hex', () => {
    const a = { q: 3, r: -2 };
    const b = { q: -4, r: 5 };
    expect(hexDistance(a, b)).toBe(hexDistance(b, a));
    expect(hexDistance(a, a)).toBe(0);
  });

  it('distance matches known values', () => {
    expect(hexDistance({ q: 0, r: 0 }, { q: 3, r: -3 })).toBe(3);
    expect(hexDistance({ q: 0, r: 0 }, { q: 2, r: 2 })).toBe(4);
  });

  it('hexRing radius 0 returns center; radius 1 returns 6 cells', () => {
    expect(hexRing({ q: 1, r: 1 }, 0)).toEqual([{ q: 1, r: 1 }]);
    const ring = hexRing({ q: 0, r: 0 }, 1);
    expect(ring).toHaveLength(6);
    for (const h of ring) expect(hexDistance({ q: 0, r: 0 }, h)).toBe(1);
  });

  it('hexRange radius n contains 1 + 3n(n+1) cells', () => {
    expect(hexRange({ q: 0, r: 0 }, 1)).toHaveLength(7);
    expect(hexRange({ q: 0, r: 0 }, 2)).toHaveLength(19);
    expect(hexRange({ q: 0, r: 0 }, 3)).toHaveLength(37);
  });

  it('hexLine endpoints match and length equals distance+1', () => {
    const a = { q: 0, r: 0 };
    const b = { q: 3, r: -2 };
    const line = hexLine(a, b);
    expect(line[0]).toEqual(a);
    expect(line[line.length - 1]).toEqual(b);
    expect(line).toHaveLength(hexDistance(a, b) + 1);
    for (const h of line) expect(hexDistance(a, h)).toBeLessThanOrEqual(hexDistance(a, b));
  });

  it('hexRound snaps fractional coords to nearest hex', () => {
    expect(hexRound({ q: 1.2, r: 0.3 })).toEqual({ q: 1, r: 0 });
    expect(hexRound({ q: 0.5, r: 0.5 })).toBeDefined();
  });

  it('pixel round-trip is stable', () => {
    const h = { q: 2, r: -3 };
    const p = hexToPixel(h, 10);
    expect(hexFromPixel(p.x, p.y, 10)).toEqual(h);
  });

  it('hexAdd is commutative', () => {
    const a = { q: 1, r: 2 };
    const b = { q: -3, r: 4 };
    expect(hexAdd(a, b)).toEqual(hexAdd(b, a));
  });

  it('HEX_DIRECTIONS has 6 entries', () => {
    expect(HEX_DIRECTIONS).toHaveLength(6);
  });
});
