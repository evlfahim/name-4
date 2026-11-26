import { describe, it, expect } from 'vitest';
import { createRng } from '@core/prng';

describe('createRng', () => {
  it('is deterministic for the same numeric seed', () => {
    const a = createRng(42);
    const b = createRng(42);
    for (let i = 0; i < 100; i++) expect(a.nextUint32()).toBe(b.nextUint32());
  });

  it('is deterministic for the same string seed', () => {
    const a = createRng('island-7');
    const b = createRng('island-7');
    for (let i = 0; i < 50; i++) expect(a.nextFloat()).toBe(b.nextFloat());
  });

  it('differs across seeds', () => {
    const a = createRng(1);
    const b = createRng(2);
    const seqA = Array.from({ length: 10 }, () => a.nextUint32());
    const seqB = Array.from({ length: 10 }, () => b.nextUint32());
    expect(seqA).not.toEqual(seqB);
  });

  it('nextFloat stays in [0,1)', () => {
    const r = createRng(99);
    for (let i = 0; i < 1000; i++) {
      const v = r.nextFloat();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  it('rangeInt stays within inclusive bounds', () => {
    const r = createRng(7);
    for (let i = 0; i < 500; i++) {
      const v = r.rangeInt(3, 9);
      expect(v).toBeGreaterThanOrEqual(3);
      expect(v).toBeLessThanOrEqual(9);
      expect(Number.isInteger(v)).toBe(true);
    }
  });

  it('shuffle preserves elements and is deterministic', () => {
    const arr = [1, 2, 3, 4, 5, 6, 7, 8];
    const a = createRng(5).shuffle(arr);
    const b = createRng(5).shuffle(arr);
    expect(a).toEqual(b);
    expect([...a].sort((x, y) => x - y)).toEqual(arr);
    expect(arr).toEqual([1, 2, 3, 4, 5, 6, 7, 8]); // input not mutated
  });

  it('fork produces independent deterministic streams', () => {
    const parent = createRng(123);
    const f1 = parent.fork('a');
    const f2 = parent.fork('b');
    const f1b = createRng(123).fork('a');
    expect(f1.nextUint32()).toBe(f1b.nextUint32());
    expect(f1.nextUint32()).not.toBe(f2.nextUint32());
  });
});
