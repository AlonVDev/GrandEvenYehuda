# Decisions

Every answer from the owner, newest last. Read before starting work.

## 2026-12-13: Team setup
- Lead coordinates; teammates ask questions through the lead.
- Models: map sonnet, coder opus, researcher sonnet, optimizer opus. Haiku only for simple repetitive jobs.
- Folder ownership (no two teammates edit the same file):
  - lead: .claude/, docs/decisions.md, docs/status.md
  - map: data/, docs/sources.md
  - coder: src/, public/, index.html, root build config, docs/requests.md
  - researcher: docs/research/
  - optimizer: docs/perf/ (src/ only when cleared with the coder)

## 2026-12-13: Map sources and format (map teammate's Phase 1 questions)
- Sources: OpenStreetMap (base), Copernicus DEM GLO-30 (terrain), Wikimedia Commons (landmark photos, each file logged), the owner's own photos later. Not Overture, Mapillary, GovMap/Survey of Israel or council data.
- Chunk format: JSON per tile, 256 m square tiles in a local metric frame, gzipped by the server. Binary may come later if sizes demand it.
- Building heights: rule-based guess from type and footprint, slight deterministic variation, each marked `height_src: guess`.
- Real names: real names everywhere, shops included. No crime or fight may ever target a real named business, person or place.
- Playable area: municipal boundary (OSM relation 1395619) plus a 300-500 m margin flagged `outside_town`.
- Dev-only data tools approved: DuckDB, GDAL/rasterio, shapely, pyproj (project-local venv or Homebrew; never in the game bundle).
- Owner's photos: may be used in the public game as own work granted to the project; faces and plates avoided or blurred.
- No data requests to the council or Survey of Israel for v1: open sources only.

## 2026-12-13: Map Phase 2 plan
- Approved as proposed (see docs/status.md, "Map plan proposed to the owner"). Sample tiles in data/sample/ first, then the whole town.

## 2026-12-13: Map Phase 3
- Start Phase 3 now (per-building records, Wikimedia landmark log, photo wishlist), in parallel with the coder's planning. data/ only.
