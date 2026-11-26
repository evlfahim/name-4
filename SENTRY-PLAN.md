# name

> A seeded, procedurally generated hex-grid island where you route water, power, and food to settlements while weather, drought, and decay pressure you to adapt — logistics and survival in one loop.

Task: HexDrift: browser hex-grid logistics puzzle where you route water/power/food across a procedurally generated island; better than generic puzzles by combining logistics and survival. #game #web _(idea from Jarvis)_

## Why it is better than what exists
- Generic hex puzzles: adds real resource-flow simulation (flow rates, losses, shortages) instead of static tile matching
- Pure logistics games: adds survival pressure (drought, storms, decay) so routing choices have cascading consequences
- Procedural-generation demos: adds deterministic seeds, replay, and difficulty tiers so runs are comparable and shareable
- Single-resource survival games: balances three interdependent resources with trade-offs (e.g., power for pumps vs. food for workers)

## Features
- Seeded procedural island generation (terrain, coast, settlements, resource nodes) with reproducible runs
- Hex-grid routing of water/power/food with flow rates, distance/terrain loss, and capacity limits
- Survival systems: drought cycles, storms, settlement decay, worker shortages, and starvation/dehydration states
- Interactive UI: drag-to-route, resource inspector, event log, minimap, and end-of-run score breakdown
- Difficulty tiers and challenge modes (e.g., drought-only, storm-only, fixed-seed leaderboard)
- Save/load and replay of runs from seed + action log
- Deterministic simulation core with unit-tested invariants (conservation of flow, no negative stock, stable ordering)

## Stack
TypeScript + Vite + Vitest (plain web, no paid services); core simulation in a pure TypeScript package (no DOM), UI in a thin canvas/SVG layer; Node for CLI/headless runs

## Becoming a plugin
Core logic lives in packages/core as a pure, DOM-free module (createGame, step, route, getState) with no imports from the UI; the web app and a Node CLI both consume it. To wrap as a plugin, expose the core as a small ESM package with a documented API (init/step/route/snapshot), keep all rendering and input in the host app, and ship a manifest describing the API surface — the host can then embed it in a game engine, editor, or workshop tool without forking the simulation.

## Steps
- [x] 1. Set up Vite + TypeScript + Vitest project; add packages/core and src/web folders; add a smoke test and run it
- [x] 2. Implement seeded PRNG and hex-grid model (axial coords, neighbors, distance) with unit tests
- [x] 3. Implement procedural island generator (terrain, coast, settlements, resource nodes) with seed-stability tests
- [x] 4. Implement resource model and flow simulation (rates, terrain loss, capacity, conservation invariants) with tests
- [x] 5. Implement survival systems (drought, storms, decay, shortages) as deterministic step functions with tests
- [x] 6. Implement routing commands and game state machine (init/step/route/snapshot) with tests
- [x] 7. Build headless Node CLI to run a seeded game and print a score summary; verify determinism across runs
- [x] 8. Build web UI: hex canvas rendering, drag-to-route, resource inspector, event log, minimap
- [x] 9. Add save/load and replay from seed + action log; verify replay reproduces final state
- [x] 10. Add difficulty tiers, challenge modes, and end-of-run score breakdown with tests
- [x] 11. Add accessibility/responsive pass and performance check on large islands; run full test suite
- [x] 12. Write README: how to run locally, how to run tests/CLI, and how to turn packages/core into a plugin
- [x] 13. Wire save/load/replay into the web UI (buttons + file I/O) and CLI (--save/--load/--replay flags) so the action log is actually built and used
- [x] 14. Validate CLI --tier/--mode/--radius/--settlements/--steps and exit non-zero with a clear error on invalid values
- [x] 15. Fix CLI --help to list all supported flags (--tier, --mode, --max-steps, etc.)
- [x] 16. Make the CLI fail (non-zero exit) on degenerate islands such as radius 0 instead of printing a score summary
