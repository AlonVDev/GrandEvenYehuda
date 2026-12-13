# Status

Updated 2026-12-13 by the lead, after map Phase 3 and the coder plan.

## Done
- Agent definitions in .claude/agents/ (map, coder, researcher, optimizer); agent teams enabled.
- Map Phase 1 (sources) and Phase 2 (whole-town tiles), approved by the owner.
  - `949143d`: pipeline in data/scripts/, format spec in data/README.md, docs/sources.md, 4-tile sample in data/sample/.
  - `f4004cf`: whole town in data/chunks/: 296 tiles of 256 m plus index.json, 3.7 MB raw (1.1 MB gzipped), largest tile 9 KB gzipped. Coverage report in data/reports/phase2_coverage.md.
  - Town: 2,699 buildings inside the boundary (3,341 with the 500 m margin), 3,065 roads, 2,403 sidewalks, 1,331 areas, 268 POIs.
  - Almost everything visual is a guess: 2,694 of 2,699 heights, all roofs, no colours, no trees in OSM.

- Map Phase 3 (`1788ce7`): per-building records in data/buildings/, real tiers (41 landmark, 436 main, 2,222 rest), 92 Commons files logged, data/reports/phase3_coverage.md and photo_wishlist.md. 2,665 of 2,699 buildings are still pure guesses.
- Coder plan (M1-M4) approved by the owner, along with camera, models, signs, skyline, roofs and hosting. See docs/decisions.md.

## In progress
- Coder (opus): building M1, the whole town on foot on desktop, with the skyline.
- Map (sonnet): inspecting 10-15 Commons landmark photos; adding guessed hipped roofs for small houses.
- Researcher (sonnet): satellite imagery for real trees, including a fresh look at GovMap's license. Answer goes to docs/research/tree-imagery.md.

## Blocked
- Real trees: waiting on the research and then the owner's choice. The coder uses placeholder trees until then.

## Next
1. Owner picks a tree source from the research; the map teammate adds trees[].
2. Coder M1 done: lead reviews, writes status, reports to the owner.
3. Map takes on the coder's data requests (docs/requests.md) once the lead clears them.
4. At M2: ask the owner whether to make the repo public or pay for GitHub Pages.
5. Optimizer starts after coder M2.

## Map small decisions (Phase 2)
- Origin lat 32.2680, lon 34.8800, with a tile corner at the origin. Tiles cover the boundary plus a 500 m margin.
- Python venv in data/.venv (shapely, pyproj, numpy, rasterio). DuckDB and GDAL were not needed.
- Height rules in data/config/params.json: by type (house 6.5 m, apartments 15 m and so on) with deterministic jitter. Levels count as 3.0 m each plus 0.5 m.
- Road widths by class. Generated sidewalks are 2 m wide with a 0.3 m gap.
- Provisional tiers: landmark (wikidata, historic tag, or named public building), main (within 35 m of a named main road), rest.
