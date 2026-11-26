import { describe, it, expect } from 'vitest';
import { generateIsland } from '../src/island';
import { createSurvival, stepSurvival } from '../src/survival';

const island = generateIsland('survival-test', { radius: 6, settlements: 3, waterNodes: 2, powerNodes: 2, foodNodes: 2 });

describe('survival', () => {
  it('is deterministic for the same seed', () => {
    const a = createSurvival('s', island);
    const b = createSurvival('s', island);
    let sa = a, sb = b;
    for (let i = 0; i < 30; i++) {
      const ra = stepSurvival(sa, island, {});
      const rb = stepSurvival(sb, island, {});
      sa = ra.state; sb = rb.state;
    }
    expect(sa).toEqual(sb);
  });

  it('decays settlements with shortages and recovers without', () => {
    let state = createSurvival('s', island);
    const sid = island.settlements[0]!.id;
    const shortage = { [sid]: { water: 5, power: 0, food: 0 } };
    for (let i = 0; i < 10; i++) state = stepSurvival(state, island, shortage).state;
    expect(state.decay[sid]!).toBeGreaterThan(0);
    for (let i = 0; i < 20; i++) state = stepSurvival(state, island, {}).state;
    expect(state.decay[sid]!).toBeLessThan(0.5);
  });

  it('drought reduces water multiplier', () => {
    let state = createSurvival('s', island);
    // force drought by many steps with high chance
    for (let i = 0; i < 200; i++) {
      const r = stepSurvival(state, island, {}, { droughtChance: 0.5 });
      state = r.state;
      if (state.drought.active) {
        expect(r.nodeMultipliers.water).toBeLessThan(1);
        return;
      }
    }
    throw new Error('drought never started');
  });

  it('storm reduces power multiplier', () => {
    let state = createSurvival('s', island);
    for (let i = 0; i < 200; i++) {
      const r = stepSurvival(state, island, {}, { stormChance: 0.5 });
      state = r.state;
      if (state.storm.active) {
        expect(r.nodeMultipliers.power).toBeLessThan(1);
        return;
      }
    }
    throw new Error('storm never started');
  });

  it('decay is bounded by maxDecay', () => {
    let state = createSurvival('s', island);
    const sid = island.settlements[0]!.id;
    const shortage = { [sid]: { water: 100, power: 100, food: 100 } };
    for (let i = 0; i < 200; i++) state = stepSurvival(state, island, shortage, { maxDecay: 0.8 }).state;
    expect(state.decay[sid]!).toBeLessThanOrEqual(0.8);
  });

  it('events are recorded and ordered', () => {
    let state = createSurvival('s', island);
    for (let i = 0; i < 50; i++) {
      state = stepSurvival(state, island, {}, { droughtChance: 0.3, stormChance: 0.3 }).state;
    }
    const steps = state.events.map((e) => e.step);
    expect([...steps].sort((a, b) => a - b)).toEqual(steps);
  });
});
