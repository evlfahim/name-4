#!/usr/bin/env node
// Headless CLI: run a seeded HexDrift game and print a score summary.
// Usage: tsx cli/run.ts --seed <seed> [--steps N] [--radius N] [--settlements N]
//        [--water-nodes N] [--power-nodes N] [--food-nodes N] [--max-steps N]
//        [--tier easy|normal|hard|extreme] [--mode standard|drought-only|storm-only|leaderboard]
//        [--save <path>] [--load <path>] [--replay <path>] [--json] [--check] [--help]
import { readFileSync, writeFileSync } from 'node:fs';
import {
  initGame,
  applyRoute,
  removeRoute,
  stepGame,
  snapshot,
  gameScore,
  resolveOptions,
  scoreBreakdown,
  serializeSave,
  deserializeSave,
  loadGame,
  replay,
  verifyReplay,
  type Action,
  type DifficultyTier,
  type ChallengeMode,
  type GameState,
  type GameOptions,
  type RouteCommand,
  hexLine,
  hexDistance,
  DIFFICULTY_TIERS,
  CHALLENGE_MODES,
} from '../packages/core/src/index';

type CliArgs = {
  seed: string | number;
  steps: number;
  options: GameOptions;
  json: boolean;
  check: boolean;
  tier: DifficultyTier;
  mode: ChallengeMode;
  save?: string;
  load?: string;
  replay?: string;
};

const HELP = `Usage: tsx cli/run.ts --seed <seed> [options]

Options:
  --seed <seed>          Seed for procedural generation (default: hexdrift)
  --steps N              Number of steps to simulate (default: 50)
  --radius N             Island radius in hexes (default: 6, min: 1)
  --settlements N        Number of settlements (default: 4, min: 1)
  --water-nodes N        Number of water nodes (default: 3)
  --power-nodes N        Number of power nodes (default: 3)
  --food-nodes N         Number of food nodes (default: 3)
  --max-steps N          Max steps before game over (default: 100)
  --tier <tier>          easy | normal | hard | extreme (default: normal)
  --mode <mode>          standard | drought-only | storm-only | leaderboard (default: standard)
  --save <path>          Write a save file (seed + action log + snapshot) to <path>
  --load <path>          Load a save file and print its summary instead of running
  --replay <path>        Replay a save file's action log and verify it matches the snapshot
  --json                 Print machine-readable JSON summary
  --check                Run the game twice and verify determinism
  --help                 Show this help
`;

function fail(msg: string): never {
  console.error(`Error: ${msg}`);
  process.exit(2);
}

function parseNumber(flag: string, raw: string | undefined): number {
  if (raw === undefined) fail(`${flag} requires a value`);
  const n = Number(raw);
  if (!Number.isFinite(n)) fail(`${flag} must be a number (got "${raw}")`);
  return n;
}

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
      case '--seed': args.seed = next() ?? fail('--seed requires a value'); break;
      case '--steps': args.steps = parseNumber('--steps', next()); break;
      case '--radius': args.options.radius = parseNumber('--radius', next()); break;
      case '--settlements': args.options.settlements = parseNumber('--settlements', next()); break;
      case '--water-nodes': args.options.waterNodes = parseNumber('--water-nodes', next()); break;
      case '--power-nodes': args.options.powerNodes = parseNumber('--power-nodes', next()); break;
      case '--food-nodes': args.options.foodNodes = parseNumber('--food-nodes', next()); break;
      case '--max-steps': args.options.maxSteps = parseNumber('--max-steps', next()); break;
      case '--tier': args.tier = (next() ?? 'normal') as DifficultyTier; break;
      case '--mode': args.mode = (next() ?? 'standard') as ChallengeMode; break;
      case '--save': args.save = next() ?? fail('--save requires a path'); break;
      case '--load': args.load = next() ?? fail('--load requires a path'); break;
      case '--replay': args.replay = next() ?? fail('--replay requires a path'); break;
      case '--json': args.json = true; break;
      case '--check': args.check = true; break;
      case '--help':
        console.log(HELP);
        process.exit(0);
      default:
        if (a?.startsWith('--')) fail(`Unknown flag: ${a}`);
        else fail(`Unexpected argument: ${a}`);
    }
  }

  if (!DIFFICULTY_TIERS.includes(args.tier)) fail(`--tier must be one of ${DIFFICULTY_TIERS.join(', ')} (got "${args.tier}")`);
  if (!CHALLENGE_MODES.includes(args.mode)) fail(`--mode must be one of ${CHALLENGE_MODES.join(', ')} (got "${args.mode}")`);
  if (!Number.isInteger(args.steps) || args.steps < 0) fail('--steps must be a non-negative integer');
  const o = args.options;
  if (o.radius !== undefined && (!Number.isInteger(o.radius) || o.radius < 1)) fail('--radius must be an integer >= 1');
  if (o.settlements !== undefined && (!Number.isInteger(o.settlements) || o.settlements < 1)) fail('--settlements must be an integer >= 1');
  for (const k of ['waterNodes', 'powerNodes', 'foodNodes'] as const) {
    const v = o[k];
    if (v !== undefined && (!Number.isInteger(v) || v < 0)) fail(`--${k.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase())} must be an integer >= 0`);
  }
  if (o.maxSteps !== undefined && (!Number.isInteger(o.maxSteps) || o.maxSteps < 1)) fail('--max-steps must be an integer >= 1');

  args.options = resolveOptions(args.tier, args.mode, o);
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

function assertPlayable(state: GameState): void {
  const settlements = state.island.settlements.length;
  const nodes = state.island.nodes.length;
  if (settlements === 0 || nodes === 0) {
    console.error(`Error: degenerate island — ${settlements} settlements, ${nodes} nodes. Increase --radius/--settlements/--*-nodes.`);
    process.exit(1);
  }
}

function runGame(seed: string | number, options: GameOptions, steps: number): { state: GameState; actionLog: Action[] } {
  let state = initGame(seed, { ...options, maxSteps: Math.max(options.maxSteps ?? 100, steps) });
  assertPlayable(state);
  const actionLog: Action[] = [];
  for (const cmd of autoRoutes(state)) {
    const { state: next, result } = applyRoute(state, cmd);
    if (result.ok) {
      state = next;
      actionLog.push({ type: 'route', cmd });
    }
  }
  for (let i = 0; i < steps && !state.over; i++) {
    state = stepGame(state).state;
    actionLog.push({ type: 'step' });
  }
  return { state, actionLog };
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

function printSummary(summary: ReturnType<typeof summarize>) {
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

function main() {
  const args = parseArgs(process.argv.slice(2));

  if (args.replay) {
    const json = readFileSync(args.replay, 'utf8');
    const v = verifyReplay(json);
    if (!v.ok) { console.error(`Replay FAILED: ${v.reason}`); process.exit(1); }
    const file = deserializeSave(json);
    const state = loadGame(json);
    console.log(`Replay OK — seed: ${file.seed}, ${file.actionLog.length} actions, step ${state.step}`);
    if (args.json) console.log(JSON.stringify(summarize(state), null, 2));
    return;
  }

  if (args.load) {
    const json = readFileSync(args.load, 'utf8');
    const state = loadGame(json);
    const summary = summarize(state);
    if (args.json) console.log(JSON.stringify(summary, null, 2));
    else printSummary(summary);
    return;
  }

  const { state, actionLog } = runGame(args.seed, args.options, args.steps);

  const summary = summarize(state);

  if (args.check) {
    const { state: state2 } = runGame(args.seed, args.options, args.steps);
    const snap1 = JSON.stringify(snapshot(state));
    const snap2 = JSON.stringify(snapshot(state2));
    const ok = snap1 === snap2;
    console.log(`Determinism check: ${ok ? 'PASS' : 'FAIL'} (two runs, ${snap1.length} vs ${snap2.length} bytes)`);
    if (!ok) process.exit(1);
  }

  if (args.save) {
    const json = serializeSave(state, actionLog);
    const v = verifyReplay(json);
    if (!v.ok) { console.error(`Error: save verification failed: ${v.reason}`); process.exit(1); }
    writeFileSync(args.save, json);
    console.log(`Saved ${actionLog.length} actions to ${args.save} (replay verified)`);
  }

  if (args.json) {
    console.log(JSON.stringify(summary, null, 2));
  } else {
    printSummary(summary);
  }
}

main();
