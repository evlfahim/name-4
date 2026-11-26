#!/usr/bin/env node
// Headless CLI: run a seeded HexDrift game and print a score summary.
// Usage: tsx cli/run.ts --seed <seed> [--steps N] [--radius N] [--settlements N]
//        [--water-nodes N] [--power-nodes N] [--food-nodes N] [--json] [--check]
import {
  initGame,
  applyRoute,
  stepGame,
  snapshot,
  gameScore,
  resolveOptions,
  scoreBreakdown,
  type DifficultyTier,
  type ChallengeMode,
  hexLine,
  hexDistance,
  type GameState,
  type GameOptions,
  type RouteCommand,
} from '../packages/core/src/index';

type CliArgs = {
  seed: string | number;
  steps: number;
  options: GameOptions;
  json: boolean;
  check: boolean;
  tier: DifficultyTier;
  mode: ChallengeMode;
};

function parseArgs(argv: string[]): CliArgs {
  const args: CliArgs = {
    seed: 'hexdrift',
    steps: 50,
    options: {},
    json: false,
    check: false,
    tier: 'normal',
    mode: 'standard',
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => argv[++i];
    switch (a) {
      case '--seed': args.seed = next() ?? args.seed; break;
      case '--steps': args.steps = Number(next()); break;
      case '--radius': args.options.radius = Number(next()); break;
      case '--settlements': args.options.settlements = Number(next()); break;
      case '--water-nodes': args.options.waterNodes = Number(next()); break;
      case '--power-nodes': args.options.powerNodes = Number(next()); break;
      case '--food-nodes': args.options.foodNodes = Number(next()); break;
      case '--max-steps': args.options.maxSteps = Number(next()); break;
      case '--tier': args.tier = (next() ?? 'normal') as DifficultyTier; break;
      case '--mode': args.mode = (next() ?? 'standard') as ChallengeMode; break;
      case '--json': args.json = true; break;
      case '--check': args.check = true; break;
      case '--help':
        console.log('Usage: tsx cli/run.ts --seed <seed> [--steps N] [--radius N] [--settlements N] [--water-nodes N] [--power-nodes N] [--food-nodes N] [--max-steps N] [--json] [--check]');
        process.exit(0);
      default:
        if (a?.startsWith('--')) { console.error(`Unknown flag: ${a}`); process.exit(2); }
    }
  }
  if (!Number.isFinite(args.steps) || args.steps < 0) { console.error('--steps must be a non-negative number'); process.exit(2); }
  args.options = resolveOptions(args.tier, args.mode, args.options);
  return args;
}

// Auto-route strategy: for each settlement, connect to the nearest node of each
// resource type with capacity equal to the node's output amount.
function autoRoutes(state: GameState): RouteCommand[] {
  const cmds: RouteCommand[] = [];
  for (const s of state.island.settlements) {
    for (const type of ['water', 'power', 'food'] as const) {
      const nodes = state.island.nodes.filter((n) => n.type === type);
      if (nodes.length === 0) continue;
      let best = nodes[0]!;
      let bestDist = Infinity;
      for (const n of nodes) {
        const d = hexDistance({ q: n.q, r: n.r }, { q: s.q, r: s.r });
        if (d < bestDist) { bestDist = d; best = n; }
      }
      const path = hexLine({ q: best.q, r: best.r }, { q: s.q, r: s.r });
      cmds.push({ nodeId: best.id, settlementId: s.id, path, capacity: best.amount });
    }
  }
  return cmds;
}

function runGame(seed: string | number, options: GameOptions, steps: number): GameState {
  let state = initGame(seed, { ...options, maxSteps: Math.max(options.maxSteps ?? 100, steps) });
  for (const cmd of autoRoutes(state)) {
    const { state: next } = applyRoute(state, cmd);
    state = next;
  }
  for (let i = 0; i < steps && !state.over; i++) {
    state = stepGame(state).state;
  }
  return state;
}

function summarize(state: GameState) {
  const score = gameScore(state);
  const stocks = state.stocks.map((s) => ({
    settlementId: s.settlementId,
    water: round(s.water),
    power: round(s.power),
    food: round(s.food),
  }));
  const shortages = Object.entries(state.lastShortages).map(([id, d]) => ({
    settlementId: id,
    water: round(d.water),
    power: round(d.power),
    food: round(d.food),
  }));
  return {
    seed: state.seed,
    step: state.step,
    over: state.over,
    routes: state.routes.length,
    settlements: state.island.settlements.length,
    nodes: state.island.nodes.length,
    score: { step: score.step, decay: round(score.decay), shortages: round(score.shortages), routes: score.routes },
    breakdown: (() => { const b = scoreBreakdown(state); return { total: round(b.total), grade: b.grade, components: b.components.map((c) => ({ key: c.key, label: c.label, value: round(c.value), detail: c.detail })) }; })(),
    stocks,
    shortages,
    survival: {
      drought: state.survival.drought,
      storm: state.survival.storm,
      decay: Object.fromEntries(Object.entries(state.survival.decay).map(([k, v]) => [k, round(v)])),
    },
    events: state.events.slice(-10),
  };
}

function round(n: number): number { return Math.round(n * 100) / 100; }

function main() {
  const args = parseArgs(process.argv.slice(2));
  const state = runGame(args.seed, args.options, args.steps);
  const summary = summarize(state);

  if (args.check) {
    const state2 = runGame(args.seed, args.options, args.steps);
    const snap1 = JSON.stringify(snapshot(state));
    const snap2 = JSON.stringify(snapshot(state2));
    const ok = snap1 === snap2;
    console.log(`Determinism check: ${ok ? 'PASS' : 'FAIL'} (two runs, ${snap1.length} vs ${snap2.length} bytes)`);
    if (!ok) process.exit(1);
  }

  if (args.json) {
    console.log(JSON.stringify(summary, null, 2));
  } else {
    console.log(`HexDrift run — seed: ${summary.seed}`);
    console.log(`Steps: ${summary.step}${summary.over ? ' (game over)' : ''}  Routes: ${summary.routes}  Settlements: ${summary.settlements}  Nodes: ${summary.nodes}`);
    console.log(`Score: decay=${summary.score.decay} shortages=${summary.score.shortages} routes=${summary.score.routes}`);
    console.log(`Breakdown: ${summary.breakdown.grade} (${summary.breakdown.total}/100)`);
    for (const c of summary.breakdown.components) console.log(`  ${c.label}: ${c.value} — ${c.detail}`);
    console.log('\nStocks:');
    for (const s of summary.stocks) console.log(`  ${s.settlementId}: water=${s.water} power=${s.power} food=${s.food}`);
    console.log('\nShortages (last step):');
    for (const s of summary.shortages) console.log(`  ${s.settlementId}: water=${s.water} power=${s.power} food=${s.food}`);
    console.log('\nSurvival:');
    console.log(`  drought: active=${summary.survival.drought.active} severity=${summary.survival.drought.severity} remaining=${summary.survival.drought.remaining}`);
    console.log(`  storm:   active=${summary.survival.storm.active} severity=${summary.survival.storm.severity} remaining=${summary.survival.storm.remaining}`);
    for (const [id, d] of Object.entries(summary.survival.decay)) console.log(`  decay ${id}: ${d}`);
    console.log('\nRecent events:');
    for (const e of summary.events) console.log(`  [${e.step}] ${e.message}`);
  }
}

main();
