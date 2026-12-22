# Map correction: progress (resumable state)
Plan: docs/plans/alignment.md. Everything is rebuilt by `sh data/scripts/build_all.sh` from `data/base/` (original geometry) + `measurements/alignment-moves.json` (current moves), about 4.5 minutes.
All steps are built: base, moves, outlines, widths, crossings, trees, specs, landmark positions, verdicts by eye (`config/alignment_overrides.json`), `check_alignment.py`.
Tested 2026-12-22 on the final pipeline: two runs give identical tiles; one changed move changes 8 files, and reverting it gives the first result back.
When new aerial tiles arrive: `sh data/measurements/align_all.sh`, then `build_all.sh`, then look at any new line of `check_alignment.py`.
Known, for the next round: two large school-type buildings near (650, 505) have no outline in the map; the side street at (985, -330) is drawn about 7 m too far south; speed bumps lie about 2 m along the road from the real ones.
