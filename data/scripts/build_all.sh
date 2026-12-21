#!/bin/sh
# Rebuild tiles, records, play-area trim, post-trim steps, skyline, sample from data/raw (run fetch_*.sh / fetch_*.py first if raw is missing).
# trim_to_playarea.py needs raw/dem.tif (fetch_dem.py) for ring tiles that build_tiles.py did not create.
# Post-trim steps (improve_heights, add_overture_places, fill_ring_tiles, ...) run on trimmed data and can be re-run on their own.
# Optional raw inputs: raw/gba_crop.json (fetch_gba.py, dev only); raw/overture_places.json (fetch_overture_places.py); raw/ring_osm/ (fetch_ring_osm.py).
set -e
cd "$(dirname "$0")/.." || exit 1
PY=.venv/bin/python
$PY scripts/build_tiles.py chunks | tail -3
$PY scripts/build_records.py
$PY scripts/trim_to_playarea.py
$PY scripts/build_records.py --fill
$PY scripts/apply_photo_facts.py
$PY scripts/improve_heights.py
if [ -f raw/gba_crop.json ]; then $PY scripts/improve_heights_gba.py; else echo "skip improve_heights_gba (run fetch_gba.py)"; fi
$PY scripts/improve_defaults.py
if [ -d raw/govmap/cache ]; then $PY scripts/roof_from_aerial.py; else echo "skip roof_from_aerial (no cached GovMap tiles)"; fi
if [ -f raw/overture_places.json ]; then $PY scripts/add_overture_places.py && $PY scripts/add_overture_english.py; else echo "skip add_overture_places (run fetch_overture_places.py)"; fi
if [ -f raw/ring_overture.json ]; then $PY scripts/fill_ring_tiles.py; else echo "skip fill_ring_tiles (run fetch_ring_overture.py)"; fi
$PY scripts/add_street_edges.py
$PY scripts/road_attrs.py
$PY scripts/road_widths.py
$PY scripts/add_junctions.py
$PY scripts/add_crossings.py
$PY scripts/merge_specs.py
$PY scripts/add_plots.py
$PY scripts/fix_tree_positions.py
$PY scripts/fit_sidewalks.py
if [ -f raw/govmap/api/identify_all.json ]; then $PY scripts/use_parcels.py; else echo "skip use_parcels (run govmap_parcels.py all all; node govmap_identify.mjs all)"; fi
$PY scripts/add_gates.py
$PY scripts/add_kerbs.py
$PY scripts/add_lights.py
$PY scripts/add_street_furniture.py
$PY scripts/add_bus_stops.py
$PY scripts/add_rural_props.py
$PY scripts/add_tree_species.py
if [ -f raw/landcover.json ]; then $PY scripts/add_landcover.py; else echo "skip add_landcover (run fetch_landcover.py)"; fi
$PY scripts/add_plazas.py
$PY scripts/keep_off_plots.py
$PY scripts/check_plots.py
$PY scripts/build_skyline.py
$PY scripts/make_sample.py
$PY scripts/coverage_report.py
$PY scripts/building_priority.py > /dev/null
