// Game state machine: init/step/route/snapshot. Pure and deterministic.
import { generateIsland, type Island } from '../island';
import {
  stepFlow,
  validateRoute,
  type Route,
  type SettlementStock,
  type SettlementDemand,
  type StepResult,
} from '../flow';
import { createSurvival, stepSurvival, type SurvivalState, type SurvivalEvent } from '../survival';
import type { Hex } from '../hex';

export type GameOptions = {
  radius?: number;
  settlements?: number;
  waterNodes?: number;
  powerNodes?: number;
  foodNodes?: number;
  droughtChance?: number;
  stormChance?: number;
  maxDecay?: number;
  maxSteps?: number;
};

export type GameEvent = {
  step: number;
  type: 'route-added' | 'route-removed' | 'step' | 'game-over' | 'survival';
  message: string;
};

export type GameState = {
  seed: string | number;
  step: number;
  island: Island;
  routes: Route[];
  stocks: SettlementStock[];
  demands: Record<string, SettlementDemand>;
  survival: SurvivalState;
  events: GameEvent[];
  over: boolean;
  maxSteps: number;
  lastShortages: Record<string, SettlementDemand>;
  options: GameOptions;
};

export type GameSnapshot = {
  seed: string | number;
  step: number;
  routes: Route[];
  stocks: SettlementStock[];
  demands: Record<string, SettlementDemand>;
  survival: SurvivalState;
  events: GameEvent[];
  over: boolean;
  maxSteps: number;
  lastShortages: Record<string, SettlementDemand>;
  options: GameOptions;
};

export type RouteCommand = {
  nodeId: string;
  settlementId: string;
  path: Hex[];
  capacity: number;
};

export type RouteResult =
  | { ok: true; route: Route }
  | { ok: false; errors: string[] };

export type StepOutcome = {
  state: GameState;
  flow: StepResult;
  survivalEvents: SurvivalEvent[];
};

function defaultDemands(island: Island): Record<string, SettlementDemand> {
  const demands: Record<string, SettlementDemand> = {};
  for (const s of island.settlements) {
    const base = Math.max(1, Math.round(s.population / 20));
    demands[s.id] = { water: base, power: Math.max(1, Math.round(base * 0.6)), food: base };
  }
  return demands;
}

export function initGame(seed: string | number, options: GameOptions = {}): GameState {
  const island = generateIsland(seed, options);
  const survival = createSurvival(seed, island);
  return {
    seed,
    step: 0,
    island,
    routes: [],
    stocks: island.settlements.map((s) => ({ settlementId: s.id, water: 0, power: 0, food: 0 })),
    demands: defaultDemands(island),
    survival,
    events: [{ step: 0, type: 'step', message: `Island generated (${island.settlements.length} settlements, ${island.nodes.length} nodes)` }],
    over: false,
    maxSteps: options.maxSteps ?? 100,
    lastShortages: {},
    options,
  };
}

export function addRoute(state: GameState, cmd: RouteCommand): RouteResult {
  if (state.over) return { ok: false, errors: ['game is over'] };
  const route: Route = {
    id: `route-${state.routes.length + 1}`,
    nodeId: cmd.nodeId,
    settlementId: cmd.settlementId,
    path: cmd.path.map((h) => ({ q: h.q, r: h.r })),
    capacity: cmd.capacity,
  };
  const errors = validateRoute(state.island, route);
  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, route };
}

export function applyRoute(state: GameState, cmd: RouteCommand): { state: GameState; result: RouteResult } {
  const result = addRoute(state, cmd);
  if (!result.ok) return { state, result };
  const next: GameState = {
    ...state,
    routes: [...state.routes, result.route],
    events: [...state.events, { step: state.step, type: 'route-added', message: `Route ${result.route.id}: ${cmd.nodeId} -> ${cmd.settlementId}` }],
  };
  return { state: next, result };
}

export function removeRoute(state: GameState, routeId: string): GameState {
  if (state.over) return state;
  const route = state.routes.find((r) => r.id === routeId);
  if (!route) return state;
  return {
    ...state,
    routes: state.routes.filter((r) => r.id !== routeId),
    events: [...state.events, { step: state.step, type: 'route-removed', message: `Route ${routeId} removed` }],
  };
}

export function stepGame(state: GameState): StepOutcome {
  if (state.over) {
    return { state, flow: { flows: [], stocks: state.stocks, shortages: state.lastShortages }, survivalEvents: [] };
  }
  const step = state.step + 1;
  const survival = stepSurvival(state.survival, state.island, state.lastShortages, {
    droughtChance: state.options.droughtChance,
    stormChance: state.options.stormChance,
    maxDecay: state.options.maxDecay,
  });
  const flow = stepFlow(state.island, state.routes, state.stocks, state.demands, survival.nodeMultipliers);
  const next: GameState = {
    ...state,
    step,
    stocks: flow.stocks,
    survival: survival.state,
    lastShortages: flow.shortages,
    events: [
      ...state.events,
      ...survival.events.map((e) => ({ step, type: 'survival' as const, message: e.message })),
    ],
    over: step >= state.maxSteps,
  };
  if (next.over) {
    next.events = [...next.events, { step, type: 'game-over', message: `Game over at step ${step}` }];
  }
  return { state: next, flow, survivalEvents: survival.events };
}

export function snapshot(state: GameState): GameSnapshot {
  return {
    seed: state.seed,
    step: state.step,
    routes: state.routes.map((r) => ({ ...r, path: r.path.map((h) => ({ ...h })) })),
    stocks: state.stocks.map((s) => ({ ...s })),
    demands: JSON.parse(JSON.stringify(state.demands)),
    survival: JSON.parse(JSON.stringify(state.survival)),
    events: state.events.map((e) => ({ ...e })),
    over: state.over,
    maxSteps: state.maxSteps,
    lastShortages: JSON.parse(JSON.stringify(state.lastShortages)),
    options: { ...state.options },
  };
}

export function restoreGame(snap: GameSnapshot): GameState {
  const island = generateIsland(snap.seed, snap.options);
  return {
    seed: snap.seed,
    step: snap.step,
    island,
    routes: snap.routes.map((r) => ({ ...r, path: r.path.map((h) => ({ ...h })) })),
    stocks: snap.stocks.map((s) => ({ ...s })),
    demands: JSON.parse(JSON.stringify(snap.demands)),
    survival: JSON.parse(JSON.stringify(snap.survival)),
    events: snap.events.map((e) => ({ ...e })),
    over: snap.over,
    maxSteps: snap.maxSteps,
    lastShortages: JSON.parse(JSON.stringify(snap.lastShortages)),
    options: { ...snap.options },
  };
}

export function gameScore(state: GameState): { step: number; decay: number; shortages: number; routes: number } {
  const decayVals = Object.values(state.survival.decay);
  const decay = decayVals.length ? decayVals.reduce((a, b) => a + b, 0) / decayVals.length : 0;
  const shortages = Object.values(state.lastShortages).reduce((a, s) => a + s.water + s.power + s.food, 0);
  return { step: state.step, decay, shortages, routes: state.routes.length };
}
