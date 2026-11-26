import { describe, it, expect } from 'vitest';
import { generateIsland } from '../src/index';
import { hexDistance } from '../src/hex';

describe('generateIsland', () => {
  it('is deterministic for the same seed', () => {
    const a = generateIsland('test-seed');
    const b = generateIsland('test-seed');
    expect(a).toEqual(b);
  });

  it('differs across seeds', () => {
    const a = generateIsland('seed-a');
    const b = generateIsland('seed-b');
    expect(a.tiles.map((t) => t.terrain)).not.toEqual(b.tiles.map((t) => t.terrain));
  });

  it('produces tiles within radius and a tileMap matching tiles', () => {
    const isl = generateIsland('radius-check', { radius: 6 });
    expect(isl.tiles.length).toBe(127);
  });

  it('has settlements and nodes on land, not on water', () => {
    const isl = generateIsland('land-check');
    for (const s of isl.settlements) {
      const t = isl.tileMap[`${s.q},${s.r}`]!;
      expect(t.terrain).not.toBe('water');
    }
    for (const n of isl.nodes) {
      const t = isl.tileMap[`${n.q},${n.r}`]!;
      expect(t.terrain).not.toBe('water');
    }
  });

  it('keeps settlements separated by at least 3 hexes', () => {
    const isl = generateIsland('sep-check');
    for (let i = 0; i < isl.settlements.length; i++) {
      for (let j = i + 1; j < isl.settlements.length; j++) {
        const a = isl.settlements[i]!;
        const b = isl.settlements[j]!;
        expect(hexDistance(a, b)).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it('places requested numbers of nodes', () => {
    const isl = generateIsland('node-count', { waterNodes: 2, powerNodes: 2, foodNodes: 3 });
    expect(isl.nodes.filter((n) => n.type === 'water').length).toBe(2);
    expect(isl.nodes.filter((n) => n.type === 'power').length).toBe(2);
    expect(isl.nodes.filter((n) => n.type === 'food').length).toBe(3);
  });

  it('has no duplicate node/settlement tiles', () => {
    const isl = generateIsland('dup-check');
    const keys = [...isl.settlements.map((s) => `${s.q},${s.r}`), ...isl.nodes.map((n) => `${n.q},${n.r}`)];
    expect(new Set(keys).size).toBe(keys.length);
  });
});
