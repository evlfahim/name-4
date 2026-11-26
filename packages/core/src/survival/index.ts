// Survival systems: drought, storms, decay, shortages. Deterministic step functions.
import { createRng } from '../prng';
import type { Island } from '../island';
import type { SettlementDemand } from '../flow';

export type SurvivalEventType =
  | 'drought-start'
  | 'drought-end'
  | 'storm-start'
  | 'storm-end'
  | 'decay'
  | 'recover';

export type SurvivalEvent = {
  step: number;
  type: SurvivalEventType;
  settlementId?: string;
  message: string;
};

export type DroughtState = { active: boolean; severity: number; remaining: number };
export type StormState = { active: boolean; severity: number; remaining: number };

export type SurvivalState = {
  seed: string | number;
  step: number;
  drought: DroughtState;
  storm: StormState;
  decay: Record<string, number>; // settlementId -> 0..1
  events: SurvivalEvent[];
};

export type SurvivalOptions = {
  droughtChance?: number; // per-step chance to start drought
  stormChance?: number;
  maxDecay?: number;
};

export function createSurvival(seed: string | number, island: Island): SurvivalState {
  const decay: Record<string, number> = {};
  for (const s of island.settlements) decay[s.id] = 0;
  return {
    seed,
    step: 0,
    drought: { active: false, severity: 0, remaining: 0 },
    storm: { active: false, severity: 0, remaining: 0 },
    decay,
    events: [],
  };
}

// Deterministic per-step rng derived from seed + step.
function stepRng(seed: string | number, step: number) {
  return createRng(`${String(seed)}:survival:${step}`);
}

export type SurvivalResult = {
  state: SurvivalState;
  events: SurvivalEvent[];
  // Multipliers applied to node output this step (1 = normal).
  nodeMultipliers: { water: number; power: number; food: number };
};

export function stepSurvival(
  state: SurvivalState,
  island: Island,
  shortages: Record<string, SettlementDemand>,
  options: SurvivalOptions = {},
): SurvivalResult {
  const droughtChance = options.droughtChance ?? 0.06;
  const stormChance = options.stormChance ?? 0.04;
  const maxDecay = options.maxDecay ?? 1;
  const step = state.step + 1;
  const rng = stepRng(state.seed, step);
  const events: SurvivalEvent[] = [];

  // Drought
  let drought = { ...state.drought };
  if (drought.active) {
    drought.remaining -= 1;
    if (drought.remaining <= 0) {
      drought = { active: false, severity: 0, remaining: 0 };
      events.push({ step, type: 'drought-end', message: 'Drought ended' });
    }
  } else if (rng.nextFloat() < droughtChance) {
    drought = {
      active: true,
      severity: 0.3 + rng.nextFloat() * 0.4,
      remaining: 5 + Math.floor(rng.nextFloat() * 8),
    };
    events.push({
      step,
      type: 'drought-start',
      message: `Drought began (severity ${drought.severity.toFixed(2)})`,
    });
  }

  // Storm
  let storm = { ...state.storm };
  if (storm.active) {
    storm.remaining -= 1;
    if (storm.remaining <= 0) {
      storm = { active: false, severity: 0, remaining: 0 };
      events.push({ step, type: 'storm-end', message: 'Storm passed' });
    }
  } else if (rng.nextFloat() < stormChance) {
    storm = {
      active: true,
      severity: 0.3 + rng.nextFloat() * 0.3,
      remaining: 2 + Math.floor(rng.nextFloat() * 4),
    };
    events.push({
      step,
      type: 'storm-start',
      message: `Storm hit (severity ${storm.severity.toFixed(2)})`,
    });
  }

  // Decay per settlement
  const decay: Record<string, number> = { ...state.decay };
  for (const s of island.settlements) {
    const shortage = shortages[s.id];
    const totalShortage = shortage ? shortage.water + shortage.power + shortage.food : 0;
    const prev = decay[s.id] ?? 0;
    let next = prev;
    if (totalShortage > 0) {
      next = Math.min(maxDecay, prev + 0.02 + Math.min(0.05, totalShortage * 0.005));
      if (next > prev) {
        events.push({
          step,
          type: 'decay',
          settlementId: s.id,
          message: `${s.id} decayed to ${next.toFixed(2)}`,
        });
      }
    } else {
      next = Math.max(0, prev - 0.01);
      if (next < prev) {
        events.push({
          step,
          type: 'recover',
          settlementId: s.id,
          message: `${s.id} recovered to ${next.toFixed(2)}`,
        });
      }
    }
    if (storm.active) next = Math.min(maxDecay, next + 0.01 * storm.severity);
    decay[s.id] = next;
  }

  const nodeMultipliers = {
    water: drought.active ? 1 - drought.severity * 0.7 : 1,
    power: storm.active ? 1 - storm.severity * 0.6 : 1,
    food: storm.active ? 1 - storm.severity * 0.2 : 1,
  };

  const newState: SurvivalState = {
    seed: state.seed,
    step,
    drought,
    storm,
    decay,
    events: [...state.events, ...events],
  };
  return { state: newState, events, nodeMultipliers };
}
