import { describe, it, expect } from 'vitest';
import { initGame, applyRoute, removeRoute, stepGame, snapshot, type GameState } from '../src/game';
import { serializeSave, deserializeSave, loadGame, replay, verifyReplay, saveAndVerify, type Action } from '../src/save';
import { hexLine } from '../src/hex';

function routeCmd(state: GameState, nodeId: string, settlementId: string) {
  const node = state.island.nodes.find((n) => n.id === nodeId)!;
  const settlement = state.island.settlements.find((s) => s.id === settlementId)!;
  return {
    nodeId, settlementId,
    path: hexLine({ q: node.q, r: node.r }, { q: settlement.q, r: settlement.r }),
    capacity: 30,
  };
}

function buildRun(): { state: GameState; log: Action[] } {
  let state = initGame('save-seed', { radius: 6, settlements: 3, waterNodes: 2, powerNodes: 2, foodNodes: 2, maxSteps: 10 });
  const log: Action[] = [];
  const node = state.island.nodes[0]!;
  const settlement = state.island.settlements[0]!;
  const cmd = routeCmd(state, node.id, settlement.id);
  const r = applyRoute(state, cmd);
  expect(r.result.ok).toBe(true);
  state = r.state;
  log.push({ type: 'route', cmd });
  for (let i = 0; i < 5; i++) {
    state = stepGame(state).state;
    log.push({ type: 'step' });
  }
  // remove the route and step again
  const routeId = state.routes[0]!.id;
  state = removeRoute(state, routeId);
  log.push({ type: 'remove', routeId });
  state = stepGame(state).state;
  log.push({ type: 'step' });
  return { state, log };
}

describe('save/load and replay', () => {
  it('serializes and deserializes a save', () => {
    const { state, log } = buildRun();
    const json = serializeSave(state, log);
    const file = deserializeSave(json);
    expect(file.seed).toBe('save-seed');
    expect(file.actionLog.length).toBe(log.length);
    const loaded = loadGame(json);
    expect(snapshot(loaded)).toEqual(snapshot(state));
  });

  it('replay reproduces the final state', () => {
    const { state, log } = buildRun();
    const json = serializeSave(state, log);
    const v = verifyReplay(json);
    expect(v.ok).toBe(true);
    const replayed = replay('save-seed', state.options, log);
    expect(snapshot(replayed)).toEqual(snapshot(state));
  });

  it('saveAndVerify reports ok', () => {
    const { state, log } = buildRun();
    const { json, ok } = saveAndVerify(state, log);
    expect(ok).toBe(true);
    expect(JSON.parse(json).version).toBe(1);
  });

  it('rejects tampered saves', () => {
    const { state, log } = buildRun();
    const json = serializeSave(state, log);
    const file = JSON.parse(json);
    file.actionLog.pop();
    expect(verifyReplay(JSON.stringify(file)).ok).toBe(false);
  });

  it('rejects invalid save files', () => {
    expect(() => deserializeSave('{"version":2}')).toThrow();
    expect(() => deserializeSave('{"version":1,"seed":"x","actionLog":"nope","snapshot":{}}')).toThrow();
  });
});
