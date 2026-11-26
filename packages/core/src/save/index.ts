// Save/load and replay from seed + action log. Pure and deterministic.
import { initGame, applyRoute, removeRoute, stepGame, snapshot, restoreGame, type GameState, type GameOptions, type RouteCommand, type GameSnapshot } from '../game';

export type Action =
  | { type: 'route'; cmd: RouteCommand }
  | { type: 'remove'; routeId: string }
  | { type: 'step' };

export type SaveFile = {
  version: 1;
  seed: string | number;
  options: GameOptions;
  actionLog: Action[];
  snapshot: GameSnapshot;
};

export function serializeSave(state: GameState, actionLog: Action[]): string {
  const file: SaveFile = {
    version: 1,
    seed: state.seed,
    options: { ...state.options },
    actionLog: actionLog.map((a) => ({ ...a })),
    snapshot: snapshot(state),
  };
  return JSON.stringify(file);
}

export function deserializeSave(json: string): SaveFile {
  const parsed = JSON.parse(json) as SaveFile;
  if (!parsed || parsed.version !== 1) throw new Error('unsupported save version');
  if (typeof parsed.seed !== 'string' && typeof parsed.seed !== 'number') throw new Error('invalid save: seed');
  if (!Array.isArray(parsed.actionLog)) throw new Error('invalid save: actionLog');
  if (!parsed.snapshot) throw new Error('invalid save: snapshot');
  return parsed;
}

export function loadGame(json: string): GameState {
  const file = deserializeSave(json);
  return restoreGame(file.snapshot);
}

// Replay the action log from scratch and return the resulting state.
export function replay(seed: string | number, options: GameOptions, actionLog: Action[]): GameState {
  let state = initGame(seed, options);
  for (const action of actionLog) {
    if (state.over) break;
    if (action.type === 'route') {
      const { state: next } = applyRoute(state, action.cmd);
      state = next;
    } else if (action.type === 'remove') {
      state = removeRoute(state, action.routeId);
    } else if (action.type === 'step') {
      state = stepGame(state).state;
    }
  }
  return state;
}

// Verify that replaying the action log reproduces the saved snapshot.
export function verifyReplay(json: string): { ok: boolean; reason?: string } {
  const file = deserializeSave(json);
  const replayed = replay(file.seed, file.options, file.actionLog);
  const a = snapshot(replayed);
  const b = file.snapshot;
  if (JSON.stringify(a) !== JSON.stringify(b)) {
    return { ok: false, reason: 'replayed state differs from saved snapshot' };
  }
  return { ok: true };
}

// Build a save file from a state + action log and verify it immediately.
export function saveAndVerify(state: GameState, actionLog: Action[]): { json: string; ok: boolean; reason?: string } {
  const json = serializeSave(state, actionLog);
  const v = verifyReplay(json);
  return { json, ok: v.ok, reason: v.reason };
}
