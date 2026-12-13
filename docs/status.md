# Status

Updated 2026-12-13 by the lead, after map Phase 2.

## Done
- Agent definitions in .claude/agents/ (map, coder, researcher, optimizer); agent teams enabled.
- Map Phase 1 (sources) and Phase 2 (whole-town tiles), approved by the owner.
  - `949143d`: pipeline in data/scripts/, format spec in data/README.md, docs/sources.md, 4-tile sample in data/sample/.
  - `f4004cf`: whole town in data/chunks/: 296 tiles of 256 m plus index.json, 3.7 MB raw (1.1 MB gzipped), largest tile 9 KB gzipped. Coverage report in data/reports/phase2_coverage.md.
  - Town: 2,699 buildings inside the boundary (3,341 with the 500 m margin), 3,065 roads, 2,403 sidewalks, 1,331 areas, 268 POIs.
  - Almost everything visual is a guess: 2,694 of 2,699 heights, all roofs, no colours, no trees in OSM.

## In progress
- Coder (opus): writing its milestone plan, plan only and no code. The owner approves it before any building starts.

## Blocked
- Nothing.

## Next
1. Show the owner the coder's plan and get the OK.
2. Owner decides: roof guesses (hipped houses vs all flat) and trees (procedural in code vs seeded list in tiles). The coder weighs in first.
3. Map Phase 3 (per-building records, Wikimedia landmark log, photo wishlist): start when the owner says so.
4. Optimizer starts after coder milestone 2. Researcher only for specific questions.

## Map small decisions (Phase 2)
- Origin lat 32.2680, lon 34.8800, with a tile corner at the origin. Tiles cover the boundary plus a 500 m margin.
- Python venv in data/.venv (shapely, pyproj, numpy, rasterio). DuckDB and GDAL were not needed.
- Height rules in data/config/params.json: by type (house 6.5 m, apartments 15 m and so on) with deterministic jitter. Levels count as 3.0 m each plus 0.5 m.
- Road widths by class. Generated sidewalks are 2 m wide with a 0.3 m gap.
- Provisional tiers: landmark (wikidata, historic tag, or named public building), main (within 35 m of a named main road), rest.
