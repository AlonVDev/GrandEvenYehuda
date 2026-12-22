# Building specs (draft v0.1, 2026-12-14)
Schema: `data/config/building_spec.schema.json` (JSON Schema draft 7). Examples: `data/specs/examples/` (council = partial, from photo facts; villa and apartment block = no-information defaults, all `src: rule`). Validate: `data/.venv/bin/python -c "import json,jsonschema;..."` (jsonschema is installed in data/.venv).

- One file per building, `specs/<id>.json`, later (the surveyor owns `data/specs/`). The footprint is never in the spec: it comes from the tile.
- Every value is `{v, src, conf, refs?, note?}`. `src`: photo, aerial (read on the 2026 orthophoto, ranked between photo and rule), osm, fact, rule, owner, overture. `conf`: known, inferred, guess. `status`: default (rules only), partial, surveyed.
- Unknown field = use the default written in the schema description. A spec can be tiny (just `id`, `status`, one field). The generator must work with no spec at all, from the record in `buildings/` (height, floors, roof, colour).
- Parts: default one part `main` for the whole footprint; wings/towers use `area.ring` (local metres) or `area.frac`.
- Facades: `street` (side facing the nearest road, resolved by the generator), `back`, `left`, `right` (seen from the street), or compass letters.
- Signs: names of real businesses and public places only; never a resident's or owner's name. No faces or plates in any note.
- Photos stay in `data/raw/` (not committed, not shipped); only this derived spec goes into the game.

## For the coder to confirm
1. Are `street`/`left`/`right` facades resolvable from the footprint and nearest road in your generator (else we need compass letters)?
2. Do you want floor heights per part (`floor_height_m`) or only a total height? The record in `buildings/` has `height_m` total; the spec adds floors x floor height + roof height. Which wins when they disagree (suggest: spec wins when `src` is photo/fact/owner, else `height_m`)?
3. Is a part `area` sub-polygon enough for wings and towers, or do you need extrusion offsets (setbacks per floor)?
4. Should the spec be merged into `buildings/b_*.json` records at build time, or shipped as separate files by tile? (Size: about 1-2 KB per building when filled.)

## Schema additions, 2026-12-15 (needs generator support)
- `main_facade {edge, facade?, src, conf, note}` (top level): the footprint edge (index into the tile ring) that carries the entrance or main face. `add_street_edges.py` makes it the tile's `street_edge` (`src: "spec"`), overriding the nearest-road rule. The rule also skips edges under 5 m (chamfers) when a longer facing edge exists.
- Facades: 8-point compass `N NE E SE S SW W NW` besides street/back/left/right/all.
- `parts[].arcade {present, facade, count, span_m, height_m, form (round|pointed|flat|posts), depth_m, pier_width_m, column_shape, colour}`: arcade or colonnade.
- `awnings[]` (also per part): `{facade, width_m, depth_m, height_m, drop_m, colour, material fabric|metal|glass|concrete, floor}`.
- `entrances[]`: `{facade, offset_m, door {width_m, height_m, type, colour}, steps {count, rise_m, width_m, handrails, material}, ramp {length_m, width_m, railing}}`.
- Round parts: `area: {"circle": {"centre": "centroid"|[x,y], "r_m": number|"inscribed"}}` with roof form `cylinder_flat` or `dome` (tanks, towers).
- `windows.floors[]` per-storey overrides `{floor (0 = ground), pattern, per_floor, glass_ratio, shutters, bars, glazed, note}`, `windows.glass_ratio_by_facade {facade: v}`, `windows.bars`.
- `merge_specs.py` ships `awnings` and `entrances` and part `arcade`/`area` unchanged (values only).

## Aerial readings, added buildings and campuses, 2026-12-22
- **Aerial as a source:** since 2026-12-22 values read from the 2026 orthophoto use `src: "aerial"` with `refs: ["a1"]`. Heights and floors from shadows are `conf: "guess"` with the error in the note. Area rings read on it carry `"frame": "aerial_true"`; `merge_specs.py` adds the picture's offset.
- **Frame:** part rings drawn on the aerial carry `"frame": "aerial_true"` inside `area`. They follow the roof outline on the image, wall lean not removed. Never shift them with the footprint. All rings in this folder are in this frame now.
- **Added buildings:** `added/outlines.json`, list `add` (`id, ring, h, levels, roof, type, conf, note`). Our ids start at `w9000000001`, above every OSM id, so they pass the schema. Their specs are normal files, `<id>.json`. `merge_specs.py` ignores them until a tile holds the id. The list `replace` holds better outlines for buildings whose OSM ring is wrong. These steps still need a script (map).
- **Campuses:** the schema has no campus field. All blocks of one school carry the same `walls.colour` with `src: "rule"` and a "Campus match" note. It is a rule value, not an observation.
- Buildings without imagery hold only their use (`fact`) and rules.
