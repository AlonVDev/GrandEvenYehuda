# Map correction: progress (resumable state)
Plan: docs/plans/alignment.md. Everything is rebuilt by `sh data/scripts/build_all.sh` from `data/base/` (original geometry) + `measurements/alignment-moves.json` (current moves), about 4 minutes.
Round 1 went live as 86a6cc2. Round 2 (2026-12-22): 73 added, 46 redrawn and 9 gone buildings; the surveyor's faults f1 to f7; all 241 new road cells of the reader "marks2"; zebras as read; parking rows beat generated sidewalks.
Corrections read by eye go into `config/seen_fixes.json` (read by `scripts/seen.py`), building verdicts into `config/alignment_overrides.json`, outlines into `specs/added/outlines.json`.
When new aerial tiles arrive (02:30, 07:30, 12:30) and the lead says so: `sh data/measurements/align_all.sh`, then `build_all.sh`, then look at any new line of `check_alignment.py`.
