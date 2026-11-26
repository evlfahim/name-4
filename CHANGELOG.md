# Changelog

## 0.1.0

Initial release.

- Seeded procedural island generation (terrain, coast, settlements, resource nodes) with reproducible runs
- Hex-grid routing of water/power/food with flow rates, distance/terrain loss, and capacity limits
- Survival systems: drought cycles, storms, settlement decay, worker shortages, starvation/dehydration
- Interactive web UI: drag-to-route, resource inspector, event log, minimap, end-of-run score breakdown
- Difficulty tiers (easy/normal/hard/extreme) and challenge modes (standard, drought-only, storm-only, leaderboard)
- Save/load and replay from seed + action log, wired into both the web UI and the CLI
- Headless Node CLI with `--seed`, `--steps`, `--radius`, `--settlements`, `--*-nodes`, `--max-steps`, `--tier`, `--mode`, `--save`, `--load`, `--replay`, `--json`, `--check`
- Deterministic simulation core (`packages/core`) with unit-tested invariants (conservation of flow, no negative stock, stable ordering)
