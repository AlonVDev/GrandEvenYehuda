#!/bin/sh
# Alignment measurements, all steps, from the cached tiles only (no network, at most 2 processes). Run again when new aerial tiles have arrived: only roads and buildings that gained imagery are measured again.
set -e
cd "$(dirname "$0")"; PY="../.venv/bin/python -W ignore"
$PY road_fit.py                # road edges (about 2 min for everything)
$PY building_fit2.py           # building moves (about 1.5 min for everything, seconds after that)
$PY align_validate.py          # score both against the blind readings
$PY align_report.py            # road-alignment.json, building-alignment.json, alignment-moves.json
$PY align_review.py pictures   # clash counts and before/after pictures in data/review/
