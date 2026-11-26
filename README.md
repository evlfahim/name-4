# HexDrift

A seeded, procedurally generated hex-grid island where you route **water**, **power**, and **food** to settlements while drought, storms, and decay pressure you to adapt. Logistics and survival in one loop.

## Stack

- TypeScript + Vite + Vitest (plain web, no paid services)
- `packages/core` — pure, DOM-free simulation core (no imports from the UI)
- `src/web` — thin canvas/SVG UI layer
- `cli/` — headless Node runner

## Run locally

```bash
npm install
npm run dev        # start the web app (Vite dev server)
npm run build      # typecheck + production build into dist/
npm run preview    # preview the production build
```

Open the printed local URL, enter a seed (or leave the default), drag from a resource node to a settlement to route, then press **Step** or **Auto**.

## Tests

```bash
npm test           # full suite (Vitest)
npm run typecheck  # tsc --noEmit
```

## CLI

```bash
npm run cli -- --seed demo --steps 20 --check
```

Useful flags: `--seed`, `--steps`, `--radius`, `--settlements`, `--water-nodes`, `--power-nodes`, `--food-nodes`, `--max-steps`, `--tier easy|normal|hard|extreme`, `--mode standard|drought-only|storm-only|leaderboard`, `--save`, `--load`, `--replay`, `--json`, `--check` (runs the game twice and verifies byte-identical snapshots).

Example:

```bash
npx tsx cli/run.ts --seed demo --steps 30 --tier hard --mode drought-only --json
```

## How it works

- **Seeded generation** — `generateIsland(seed, options)` produces terrain, coast, settlements, and resource nodes deterministically.
- **Flow simulation** — routes carry water/power/food with distance/terrain loss and capacity limits; conservation invariants are unit-tested.
- **Survival** — drought cycles, storms, settlement decay, and worker shortages are deterministic step functions.
- **Game state machine** — `initGame` / `addRoute` / `applyRoute` / `removeRoute` / `stepGame` / `snapshot` / `restoreGame` / `gameScore`.
- **Save/replay** — `serializeSave` / `deserializeSave` / `loadGame` / `replay` / `verifyReplay` / `saveAndVerify`; replay from seed + action log reproduces the final state.
- **Difficulty & scoring** — tiers (`easy`/`normal`/`hard`/`extreme`), challenge modes (`standard`, `drought-only`, `storm-only`, `leaderboard`), and `scoreBreakdown` (4 components + grade).

## Turning packages/core into a plugin

The core is a pure ESM module with no DOM or UI imports, so it can be embedded as a plugin:

1. **Package it** — `packages/core/package.json` already declares `"type": "module"`, `"main"`, `"types"`, and an `"exports"` map pointing at `./src/index.ts`. For a published build, add a `build` script (e.g. `tsc` or `tsup`) that emits `dist/index.js` + `dist/index.d.ts`, and point `main`/`types`/`exports` at the built files.
2. **Document the API surface** — the public API is the export list in `packages/core/src/index.ts`:
   - `initGame(seed, options)` → `GameState`
   - `addRoute(state, cmd)` / `applyRoute(state, cmd)` / `removeRoute(state, routeId)`
   - `stepGame(state)` → `StepOutcome`
   - `snapshot(state)` / `restoreGame(snap)`
   - `gameScore(state)`, `scoreBreakdown(state)`
   - `generateIsland(seed, options)`, `resolveOptions(tier, mode, options)`
   - Save/replay: `serializeSave`, `deserializeSave`, `loadGame`, `replay`, `verifyReplay`, `saveAndVerify`
   - Hex helpers (`hexNeighbors`, `hexDistance`, `hexLine`, …) and PRNG (`createRng`)
3. **Keep rendering and input in the host** — the host app owns canvas/SVG rendering, drag-to-route input, and the event log; it only calls the core and renders the returned state.
4. **Ship a manifest** — include a small manifest (e.g. `plugin.json`) describing the API surface (init/step/route/snapshot), the required host capabilities (none beyond ESM + a DOM-free environment), and the version. The host can then embed the core in a game engine, editor, or workshop tool without forking the simulation.

## Project layout

```
packages/core/   pure simulation core (no DOM)
  src/           prng, hex, island, flow, survival, game, difficulty, save
  test/          Vitest unit tests
src/web/         web UI (canvas, inspector, minimap, event log)
cli/             headless Node runner
```
