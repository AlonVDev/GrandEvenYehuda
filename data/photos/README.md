# Photo catalogue

`catalogue.json` lists photos of Even Yehuda buildings and where, when and of what they were taken. Written by the geographer teammate; the surveyor reads it. No images are stored here: downloaded copies live only in `data/raw/photos/` (gitignored, never shipped).

Top level: `{ "version", "generated", "frame", "sources": {...per-source notes}, "photos": [...] }`.
Coordinates use the local metric frame of `data/chunks/index.json` (x east, y north, metres; origin lat 32.268, lon 34.88).

## Fields of each photo
- `id`: `<source>:<source id>`.
- `source`: `commons`, `kartaview` or `openverse`.
- `url`: page of the photo at the source. `image_url`: file address (for the surveyor to view; not stored).
- `title`: source title (Commons file name).
- `license`, `author`, `credit`: licence and the credit line to show. The author is kept only for credit.
- `camera`: `lat`, `lon`, `x`, `y`, `heading_deg` (compass, 0 = north, may be null), `pos_src` and `heading_src` (how they were obtained: source GPS, matched to a building, ...), `pos_conf`.
- `date`: `value` and `kind` (EXIF, source capture date, upload date, or clue).
- `subject`: what the photo shows, in a few words (`facade`, `roof`, `side`, `street view`, `aerial`).
- `shows`: list of buildings the photo shows. Each: `building` (id from data/buildings), `band` (A-E from data/reports/building_priority.md), `side_seen`, `dist_m`, `off_axis_deg` (angle between heading and the building, KartaView only), `confidence` (`sure`, `likely`, `unsure`), `how`.
- `viewed`: true if the image was looked at, false if pinned from metadata alone (then confidence is never `sure`).
- `notes`.

## Confidence
- sure: the image was viewed and the building matches by shape, signs or landmarks, and the geotag agrees.
- likely: geotag and heading (or title) agree with exactly one building, or the image was viewed but a detail is missing.
- unsure: several candidates, or only a rough geotag.

## Rules kept
Buildings only: photos whose subject is people, interiors, documents or signs are not listed. No faces, licence plates or residents' names are recorded. Photos not showing a catalogued building are left out.
