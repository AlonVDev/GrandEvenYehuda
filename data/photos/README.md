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

## street_features.json and crossings.json
Street features read by eye from the photos (KartaView road views, Commons). Positions are in the same local metric frame, estimated from camera position, heading and visual distance (rough, +-8 m).
- `street_features.json`: `{ "v", "note", "features": [...] }`. Each feature: `kind` (`street_light`, `traffic_light`, `bus_shelter`, `bollard`, `curb_paint`), `x`, `y`, `photo` (`kartaview:<id>` or `commons:<title>`, resolves to catalogue.json), `photo_date`, `conf` (`sure`/`likely`), `pos_conf`, and kind-specific fields: street lights `pole`, `arms`, `arm_style`, `side` (relative to travel direction); `curb_paint` `side`, `colour` (a sample point, the paint continues along the road); `note`.
- `crossings.json` (read by the map teammate): `{ "v": 1, "crossings": [{ "x", "y", "kind": "zebra|signal|none", "photo", "conf": "sure|likely", "note" }] }`. `none` means a photo shows no crossing there.
- Seen so far (Hadassim main road only): dark-green single-arm curved street lights on the right sidewalk, ornamental two-arm black lights at the west junction, red-white painted kerbs on most kerbs (blue-white on some left kerbs, red-yellow at a construction site), raised zebra crossings, a signalised junction with a bus shelter at about (65, 1565). Town streets inside the old town were not covered by KartaView, so no features there yet (except the kerb in front of the museum).
