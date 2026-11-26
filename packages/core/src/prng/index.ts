// Deterministic seeded PRNG (mulberry32 + splitmix32 seed expansion).

export type Rng = {
  nextUint32(): number;
  nextFloat(): number; // [0, 1)
  rangeInt(min: number, max: number): number; // inclusive
  pick<T>(arr: readonly T[]): T;
  shuffle<T>(arr: readonly T[]): T[];
  fork(label: string): Rng;
};

function hash32(x: number): number {
  // splitmix32 finalizer
  let h = x >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x21f0aaad) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x735a2d97) >>> 0;
  h = (h ^ (h >>> 15)) >>> 0;
  return h >>> 0;
}

function hashString(s: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

export function createRng(seed: number | string): Rng {
  let state = (typeof seed === 'string' ? hashString(seed) : seed >>> 0) >>> 0;
  // splitmix32 to expand the seed
  state = (state + 0x9e3779b9) >>> 0;
  state = hash32(state);

  function nextUint32(): number {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1) >>> 0;
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61) >>> 0;
    return ((t ^ (t >>> 14)) >>> 0);
  }

  function nextFloat(): number {
    return nextUint32() / 0x100000000;
  }

  function rangeInt(min: number, max: number): number {
    if (max < min) throw new RangeError('rangeInt: max < min');
    const span = max - min + 1;
    return min + (nextUint32() % span);
  }

  function pick<T>(arr: readonly T[]): T {
    if (arr.length === 0) throw new RangeError('pick: empty array');
    return arr[nextUint32() % arr.length] as T;
  }

  function shuffle<T>(arr: readonly T[]): T[] {
    const out = arr.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = nextUint32() % (i + 1);
      const tmp = out[i] as T;
      out[i] = out[j] as T;
      out[j] = tmp;
    }
    return out;
  }

  function fork(label: string): Rng {
    return createRng(hash32((hashString(label) ^ state) >>> 0));
  }

  return { nextUint32, nextFloat, rangeInt, pick, shuffle, fork };
}
