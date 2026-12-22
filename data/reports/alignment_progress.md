# Map correction: progress (resumable state)
Plan: docs/plans/alignment.md. Everything is rebuilt by `sh data/scripts/build_all.sh` from `data/base/` (original geometry) + `measurements/alignment-moves.json` (current moves), about 4.5 minutes.
All steps are built: base, moves, outlines, widths, crossings, trees, specs, landmark positions, verdicts by eye (`config/alignment_overrides.json`), `check_alignment.py`.
Tested 2026-12-22: two runs give identical tiles; one changed move changes 8 files, and reverting it gives the first result back.
When new aerial tiles arrive: `sh data/measurements/align_all.sh`, then `build_all.sh`, then look at any new line of `check_alignment.py`.
