// Difficulty tiers, challenge modes, and end-of-run score breakdown. Pure and deterministic.
import type { GameState, GameOptions } from '../game';

export type DifficultyTier = 'easy' | 'normal' | 'hard' | 'extreme';
export type ChallengeMode = 'standard' | 'drought-only' | 'storm-only' | 'leaderboard';

export const DIFFICULTY_TIERS: readonly DifficultyTier[] = ['easy', 'normal', 'hard', 'extreme'];
export const CHALLENGE_MODES: readonly ChallengeMode[] = ['standard', 'drought-only', 'storm-only', 'leaderboard'];

// Base survival pressure per tier. Higher = harsher.
const TIER_OPTIONS: Record<DifficultyTier, { droughtChance: number; stormChance: number; maxDecay: number }> = {
  easy: { droughtChance: 0.03, stormChance: 0.02, maxDecay: 0.6 },
  normal: { droughtChance: 0.06, stormChance: 0.04, maxDecay: 0.8 },
  hard: { droughtChance: 0.09, stormChance: 0.06, maxDecay: 0.9 },
  extreme: { droughtChance: 0.13, stormChance: 0.09, maxDecay: 1.0 },
};

export function difficultyOptions(tier: DifficultyTier): GameOptions {
  const t = TIER_OPTIONS[tier] ?? TIER_OPTIONS.normal;
  return { droughtChance: t.droughtChance, stormChance: t.stormChance, maxDecay: t.maxDecay };
}

// Challenge modes modify the tier options.
export function applyChallengeMode(options: GameOptions, mode: ChallengeMode): GameOptions {
  const next = { ...options };
  switch (mode) {
    case 'drought-only':
      next.stormChance = 0;
      next.droughtChance = (next.droughtChance ?? 0.06) * 2;
      break;
    case 'storm-only':
      next.droughtChance = 0;
      next.stormChance = (next.stormChance ?? 0.04) * 2;
      break;
    case 'leaderboard':
      // Fixed-seed comparable runs: standard pressure, fixed 100-step horizon.
      next.droughtChance = 0.05;
      next.stormChance = 0.04;
      next.maxSteps = 100;
      break;
    case 'standard':
    default:
      break;
  }
  return next;
}

export function resolveOptions(
  tier: DifficultyTier = 'normal',
  mode: ChallengeMode = 'standard',
  base: GameOptions = {},
): GameOptions {
  const tierOpts = difficultyOptions(tier);
  const merged: GameOptions = { ...tierOpts, ...base };
  return applyChallengeMode(merged, mode);
}

export type ScoreComponent = {
  key: string;
  label: string;
  value: number; // 0..100
  detail: string;
};

export type ScoreBreakdown = {
  total: number; // 0..100
  grade: 'S' | 'A' | 'B' | 'C' | 'D';
  components: ScoreComponent[];
  step: number;
  maxSteps: number;
  avgDecay: number;
  totalShortages: number;
  routes: number;
  settlements: number;
  over: boolean;
};

function clamp100(n: number): number {
  return Math.max(0, Math.min(100, n));
}

export function scoreBreakdown(state: GameState): ScoreBreakdown {
  const decayVals = Object.values(state.survival.decay);
  const avgDecay = decayVals.length ? decayVals.reduce((a, b) => a + b, 0) / decayVals.length : 0;
  const totalShortages = Object.values(state.lastShortages).reduce(
    (a, s) => a + s.water + s.power + s.food,
    0,
  );
  const settlements = state.island.settlements.length;
  const neededRoutes = settlements * 3;
  const routes = state.routes.length;

  const survivalScore = clamp100(100 - avgDecay * 100);
  const shortageScore = clamp100(100 - totalShortages * 2);
  const coverageScore = neededRoutes > 0 ? clamp100((routes / neededRoutes) * 100) : 100;
  const completionScore = state.maxSteps > 0 ? clamp100((state.step / state.maxSteps) * 100) : 0;

  const components: ScoreComponent[] = [
    { key: 'survival', label: 'Survival (low decay)', value: survivalScore, detail: `avg decay ${avgDecay.toFixed(2)}` },
    { key: 'shortage', label: 'Shortage control', value: shortageScore, detail: `${totalShortages.toFixed(1)} short` },
    { key: 'coverage', label: 'Route coverage', value: coverageScore, detail: `${routes}/${neededRoutes} routes` },
    { key: 'completion', label: 'Run completion', value: completionScore, detail: `step ${state.step}/${state.maxSteps}` },
  ];

  const total = components.reduce((a, c) => a + c.value, 0) / components.length;
  const grade: ScoreBreakdown['grade'] =
    total >= 85 ? 'S' : total >= 70 ? 'A' : total >= 55 ? 'B' : total >= 40 ? 'C' : 'D';

  return {
    total,
    grade,
    components,
    step: state.step,
    maxSteps: state.maxSteps,
    avgDecay,
    totalShortages,
    routes,
    settlements,
    over: state.over,
  };
}
