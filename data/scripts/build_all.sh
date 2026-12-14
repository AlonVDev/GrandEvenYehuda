#!/bin/sh
# Rebuild tiles, records, play-area trim, post-trim steps, skyline, sample from data/raw (run fetch_*.sh / fetch_*.py first if raw is missing).
# trim_to_playarea.py needs raw/dem.tif (fetch_dem.py) for ring tiles that build_tiles.py did not create.
# Post-trim steps (improve_heights, add_overture_places, fill_ring_tiles, ...) run on trimmed data and can be re-run on their own.
# Optional raw inputs: raw/overture_places.json (fetch_overture_places.py); raw/ring_osm/ (fetch_ring_osm.py).
set -e
cd "$(dirname "$0")/.." || exit 1
PY=.venv/bin/python
$PY scripts/build_tiles.py chunks | tail -3
$PY scripts/build_records.py
$PY scripts/trim_to_playarea.py
$PY scripts/build_records.py --fill
$PY scripts/improve_heights.py
$PY scripts/improve_defaults.py
if [ -f raw/overture_places.json ]; then $PY scripts/add_overture_places.py; else echo "skip add_overture_places (run fetch_overture_places.py)"; fi
if [ -f raw/ring_overture.json ]; then $PY scripts/fill_ring_tiles.py; else echo "skip fill_ring_tiles (run fetch_ring_overture.py)"; fi
$PY scripts/fix_tree_positions.py
$PY scripts/build_skyline.py
$PY scripts/make_sample.py
$PY scripts/coverage_report.py
$PY scripts/building_priority.py > /dev/null
