#!/bin/sh
# Rebuild the tiles, records, skyline and sample. Start: the frozen original geometry in data/base/ plus the current moves in measurements/alignment-moves.json, so this can run any
# number of times and with newer measurements (map correction, docs/plans/alignment.md). No network. About 5 minutes.
# Optional raw inputs (steps that need a missing one are skipped or keep the earlier derived values): raw/govmap/ (aerial, parcels), raw/gba_crop.json, raw/landcover.json.
#   sh data/scripts/build_all.sh          everything
#   sh data/scripts/build_all.sh streets  only what depends on roads and outlines (roofs and heights stay)
# From new raw OSM data (only if the base is ever thrown away; ids would change): build_tiles.py chunks; build_records.py; trim_to_playarea.py; build_records.py --fill;
#   add_overture_places.py; add_overture_english.py; fill_ring_tiles.py; make_base.py <chunks> --force; then this script.
set -e
cd "$(dirname "$0")/.." || exit 1
PY="${PY:-.venv/bin/python} -W ignore"
[ -f base/roads.json ] || { echo "data/base is missing"; exit 1; }
LOG=$(mktemp); trap 'unlink "$LOG"' EXIT
step() { s=$1; shift; echo "== $s"; t0=$(date +%s); $PY scripts/$s "$@" > "$LOG" 2>&1 || { tail -20 "$LOG"; echo "FAILED: $s (the steps after it were not run)"; exit 1; }; tail -4 "$LOG" | cut -c1-600; t1=$(date +%s); [ $((t1 - t0)) -lt 20 ] || echo "   ($((t1 - t0)) s)"; }
step apply_alignment.py
step insert_outlines.py
step build_records.py --fill
if [ "$1" != streets ]; then
step apply_photo_facts.py
step improve_heights.py
if [ -f raw/gba_crop.json ]; then step improve_heights_gba.py; else echo "skip improve_heights_gba (run fetch_gba.py)"; fi
step improve_defaults.py
step roof_from_aerial.py
fi
step road_attrs.py
step road_widths.py
step add_street_edges.py
step add_junctions.py
step add_crossings.py
step merge_specs.py
step add_plots.py
step fit_sidewalks.py
step fix_tree_positions.py
if [ -f raw/govmap/api/identify_all.json ]; then step use_parcels.py; else echo "skip use_parcels (run govmap_parcels.py all all; node govmap_identify.mjs all)"; fi
step add_gates.py
step add_kerbs.py
step add_lights.py
step add_street_furniture.py
step add_bus_stops.py
step add_rural_props.py
step add_tree_species.py
if [ -f raw/landcover.json ]; then step add_landcover.py; else echo "skip add_landcover (run fetch_landcover.py)"; fi
step add_plazas.py
step add_pool_deck.py
step keep_off_plots.py
step add_roof_extras.py
step add_street_marks.py
step check_plots.py
step check_roofs.py
step check_alignment.py
step build_skyline.py
step make_sample.py
step coverage_report.py
step building_priority.py
