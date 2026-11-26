import { describe, it, expect } from 'vitest';
import { generateIsland, initGame, stepGame, applyRoute, hexLine } from '../src/index';

describe('large island performance', () => {
  it('generates a large island (radius 20) in reasonable time', () => {
    const start = performance.now();
    const isl = generateIsland('perf-large', { radius: 20, settlements: 8, waterNodes: 6, powerNodes: 6, foodNodes: 8 });
    const elapsed = performance.now() - start;
    expect(isl.tiles.length).toBe(1261); // 3r^2+3r+1
    expect(elapsed).toBeLessThan(2000);
  });

  it('steps a large game with routes in reasonable time', () => {
    const state0 = initGame('perf-large', { radius: 20, settlements: 6, waterNodes: 5, powerNodes: 5, foodNodes: 6, maxSteps: 5 });
    // route each node to nearest settlement
    let state = state0;
    for (const n of state.island.nodes) {
      let best: typeof state.island.settlements[number] | null = null;
      let bestD = Infinity;
      for (const s of state.island.settlements) {
        const d = Math.abs(n.q - s.q) + Math.abs(n.r - s.r) + Math.abs(n.q + n.r - s.q - s.r);
        if (d < bestD) { bestD = d; best = s; }
      }
      if (best) {
        const path = hexLine({ q: n.q, r: n.r }, { q: best.q, r: best.r });
        const out = applyRoute(state, { nodeId: n.id, settlementId: best.id, path, capacity: Math.max(1, Math.round(n.amount)) });
        if (out.result.ok) state = out.state;
      }
    }
    const start = performance.now();
    for (let i = 0; i < 5; i++) state = stepGame(state).state;
    const elapsed = performance.now() - start;
    expect(state.step).toBe(5);
    expect(elapsed).toBeLessThan(2000);
  });
});
