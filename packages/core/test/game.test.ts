import { describe, it, expect } from 'vitest';
import {
  initGame, applyRoute, removeRoute, stepGame, snapshot, restoreGame, gameScore,
} from '../src/game';
import { hexLine } from '../src/hex';

function routeTo(state: ReturnType<typeof initGame>, nodeId: string, settlementId: string) {
  const node = state.island.nodes.find((n) => n.id === nodeId)!;
  const settlement = state.island.settlements.find((s) => s.id === settlementId)!;
  return {
    nodeId,
    settlementId,
    path: hexLine({ q: node.q, r: node.r }, { q: settlement.q, r: settlement.r }),
    capacity: 30,
  };
}

describe('game state machine', () => {
  it('initializes deterministically', () => {
    const a = initGame('seed-1', { radius: 6, settlements: 3, waterNodes: 2, powerNodes: 2, foodNodes: 2 });
    const b = initGame('seed-1', { radius: 6, settlements: 3, waterNodes: 2, powerNodes: 2, foodNodes: 2 });
    expect(a.island).toEqual(b.island);
    expect(a.step).toBe(0);
    expect(a.over).toBe(false);
    expect(a.stocks.length).toBe(a.island.settlements.length);
  });

  it('adds valid routes and rejects invalid ones', () => {
    let state = initGame('seed-2', { radius: 6, settlements: 3, waterNodes: 2, powerNodes: 2, foodNodes: 2 });
    const node = state.island.nodes[0]!;
    const settlement = state.island.settlements[0]!;
    const cmd = routeTo(state, node.id, settlement.id);
    const { state: s2, result } = applyRoute(state, cmd);
    expect(result.ok).toBe(true);
    expect(s2.routes.length).toBe(1);
    // invalid: unknown node
    const bad = applyRoute(s2, { ...cmd, nodeId: 'nope' });
    expect(bad.result.ok).toBe(false);
    expect(bad.state.routes.length).toBe(1);
  });

  it('steps deterministically and ends at maxSteps', () => {
    let a = initGame('seed-3', { radius: 6, settlements: 3, waterNodes: 2, powerNodes: 2, foodNodes: 2, maxSteps: 10 });
    let b = initGame('seed-3', { radius: 6, settlements: 3, waterNodes: 2, powerNodes: 2, foodNodes: 2, maxSteps: 10 });
    const node = a.island.nodes[0]!;
    const settlement = a.island.settlements[0]!;
    const cmd = routeTo(a, node.id, settlement.id);
    a = applyRoute(a, cmd).state;
    b = applyRoute(b, cmd).state;
    for (let i = 0; i < 10; i++) {
      a = stepGame(a).state;
      b = stepGame(b).state;
    }
    expect(a.over).toBe(true);
    expect(a.step).toBe(10);
    expect(a.stocks).toEqual(b.stocks);
    expect(a.survival.decay).toEqual(b.survival.decay);
  });

  it('snapshot/restore round-trips and continues identically', () => {
    let state = initGame('seed-4', { radius: 6, settlements: 3, waterNodes: 2, powerNodes: 2, foodNodes: 2 });
    const node = state.island.nodes[0]!;
    const settlement = state.island.settlements[0]!;
    state = applyRoute(state, routeTo(state, node.id, settlement.id)).state;
    for (let i = 0; i < 5; i++) state = stepGame(state).state;
    const snap = snapshot(state);
    const restored = restoreGame(snap);
    expect(restored.step).toBe(state.step);
    expect(restored.stocks).toEqual(state.stocks);
    expect(restored.routes).toEqual(state.routes);
    const afterA = stepGame(state).state;
    const afterB = stepGame(restored).state;
    expect(afterA.stocks).toEqual(afterB.stocks);
    expect(afterA.survival.decay).toEqual(afterB.survival.decay);
  });

  it('removeRoute removes a route', () => {
    let state = initGame('seed-5', { radius: 6, settlements: 3, waterNodes: 2, powerNodes: 2, foodNodes: 2 });
    const node = state.island.nodes[0]!;
    const settlement = state.island.settlements[0]!;
    state = applyRoute(state, routeTo(state, node.id, settlement.id)).state;
    const id = state.routes[0]!.id;
    state = removeRoute(state, id);
    expect(state.routes.length).toBe(0);
  });

  it('gameScore returns finite values', () => {
    let state = initGame('seed-6', { radius: 6, settlements: 3, waterNodes: 2, powerNodes: 2, foodNodes: 2 });
    const node = state.island.nodes[0]!;
    const settlement = state.island.settlements[0]!;
    state = applyRoute(state, routeTo(state, node.id, settlement.id)).state;
    state = stepGame(state).state;
    const score = gameScore(state);
    expect(Number.isFinite(score.decay)).toBe(true);
    expect(score.routes).toBe(1);
  });
});
