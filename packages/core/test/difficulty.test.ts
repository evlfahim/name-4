import { describe, it, expect } from 'vitest';
import {
  initGame, applyRoute, stepGame, snapshot,
  difficultyOptions, applyChallengeMode, resolveOptions, scoreBreakdown,
  DIFFICULTY_TIERS, CHALLENGE_MODES,
  hexLine, hexDistance,
  type GameState, type RouteCommand,
} from '../src/index';

function autoRoutes(state: GameState): RouteCommand[] {
  const cmds: RouteCommand[] = [];
  for (const s of state.island.settlements) {
    for (const type of ['water', 'power', 'food'] as const) {
      const nodes = state.island.nodes.filter((n) => n.type === type);
      if (!nodes.length) continue;
      let best = nodes[0]!; let bd = Infinity;
      for (const n of nodes) {
        const d = hexDistance({ q: n.q, r: n.r }, { q: s.q, r: s.r });
        if (d < bd) { bd = d; best = n; }
      }
      cmds.push({ nodeId: best.id, settlementId: s.id, path: hexLine({ q: best.q, r: best.r }, { q: s.q, r: s.r }), capacity: best.amount });
    }
  }
  return cmds;
}

function run(seed: string, steps: number, options: import('../src/index').GameOptions = {}) {
  let state = initGame(seed, { ...options, maxSteps: Math.max(options.maxSteps ?? 100, steps) });
  for (const cmd of autoRoutes(state)) state = applyRoute(state, cmd).state;
  for (let i = 0; i < steps && !state.over; i++) state = stepGame(state).state;
  return state;
}

describe('difficulty tiers', () => {
  it('exposes tiers and modes', () => {
    expect(DIFFICULTY_TIERS).toContain('easy');
    expect(CHALLENGE_MODES).toContain('leaderboard');
  });
  it('harder tiers increase pressure', () => {
    const easy = difficultyOptions('easy');
    const extreme = difficultyOptions('extreme');
    expect(extreme.droughtChance!).toBeGreaterThan(easy.droughtChance!);
    expect(extreme.stormChance!).toBeGreaterThan(easy.stormChance!);
    expect(extreme.maxDecay!).toBeGreaterThan(easy.maxDecay!);
  });
  it('challenge modes modify options', () => {
    const d = applyChallengeMode({ droughtChance: 0.05, stormChance: 0.05 }, 'drought-only');
    expect(d.stormChance).toBe(0);
    expect(d.droughtChance).toBeGreaterThan(0.05);
    const s = applyChallengeMode({ droughtChance: 0.05, stormChance: 0.05 }, 'storm-only');
    expect(s.droughtChance).toBe(0);
    expect(s.stormChance).toBeGreaterThan(0.05);
    const lb = applyChallengeMode({}, 'leaderboard');
    expect(lb.maxSteps).toBe(100);
  });
  it('resolveOptions merges tier + mode + base', () => {
    const o = resolveOptions('hard', 'storm-only', { radius: 7 });
    expect(o.radius).toBe(7);
    expect(o.droughtChance).toBe(0);
    expect(o.stormChance).toBeGreaterThan(0);
  });
});

describe('scoreBreakdown', () => {
  it('returns total in 0..100 with grade and components', () => {
    const state = run('diff-test', 20);
    const b = scoreBreakdown(state);
    expect(b.total).toBeGreaterThanOrEqual(0);
    expect(b.total).toBeLessThanOrEqual(100);
    expect(['S','A','B','C','D']).toContain(b.grade);
    expect(b.components.length).toBe(4);
    expect(b.step).toBe(state.step);
  });
  it('is deterministic across identical runs', () => {
    const a = scoreBreakdown(run('det', 15));
    const b = scoreBreakdown(run('det', 15));
    expect(a).toEqual(b);
  });
  it('harder tier produces different (harsher) outcome', () => {
    const easy = run('tier-cmp', 30, resolveOptions('easy', 'standard'));
    const extreme = run('tier-cmp', 30, resolveOptions('extreme', 'standard'));
    expect(scoreBreakdown(extreme).avgDecay).toBeGreaterThanOrEqual(scoreBreakdown(easy).avgDecay);
  });
  it('snapshot equality after tiered run', () => {
    const s1 = snapshot(run('snap-tier', 10, resolveOptions('normal', 'standard')));
    const s2 = snapshot(run('snap-tier', 10, resolveOptions('normal', 'standard')));
    expect(JSON.stringify(s1)).toBe(JSON.stringify(s2));
  });
});
