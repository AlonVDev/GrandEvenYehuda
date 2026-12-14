#!/bin/sh
# Rebuild tiles, records, play-area trim, skyline, sample from data/raw (run fetch_*.sh / fetch_*.py first if raw is missing).
# trim_to_playarea.py needs raw/dem.tif (fetch_dem.py) for ring tiles that build_tiles.py did not create.
cd "$(dirname "$0")/.." || exit 1
.venv/bin/python scripts/build_tiles.py chunks | tail -3 && .venv/bin/python scripts/build_records.py \
 && .venv/bin/python scripts/trim_to_playarea.py && .venv/bin/python scripts/build_records.py --fill \
 && .venv/bin/python scripts/improve_heights.py \
 && .venv/bin/python scripts/build_skyline.py && .venv/bin/python scripts/make_sample.py && .venv/bin/python scripts/coverage_report.py
