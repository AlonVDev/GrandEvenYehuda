#!/bin/sh
# Rebuild tiles, records, sample from data/raw (run fetch_*.sh / fetch_*.py first if raw is missing).
cd "$(dirname "$0")/.." || exit 1
.venv/bin/python scripts/build_tiles.py chunks | tail -3 && .venv/bin/python scripts/build_records.py && .venv/bin/python scripts/build_skyline.py && .venv/bin/python scripts/make_sample.py
