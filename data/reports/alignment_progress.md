# Map correction: progress (resumable state)
Plan: docs/plans/alignment.md. Everything is rebuilt by `sh data/scripts/build_all.sh` from `data/base/` (original geometry) + `measurements/alignment-moves.json` (current moves).
- [x] base/, basemap.py, apply_alignment.py, insert_outlines.py
- [x] measured asphalt and sidewalk widths (road_widths.py)
- [x] build_all.sh starts from the base and stops at the first failing step
- [x] observed crossings (add_crossings.py), observed trees (fix_tree_positions.py), `aerial` source in specs
- [ ] landmark placements, checks script, verdicts on the 109 + 62 buildings, repeat tests, spot check
