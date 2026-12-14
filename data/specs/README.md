# Building specs (draft v0.1, 2026-12-14)
Schema: `data/config/building_spec.schema.json` (JSON Schema draft 7). Examples: `data/specs/examples/` (council = partial, from photo facts; villa and apartment block = no-information defaults, all `src: rule`). Validate: `data/.venv/bin/python -c "import json,jsonschema;..."` (jsonschema is installed in data/.venv).

- One file per building, `specs/<id>.json`, later (the surveyor owns `data/specs/`). The footprint is never in the spec: it comes from the tile.
- Every value is `{v, src, conf, refs?, note?}`. `src`: photo, osm, fact, rule, owner, overture. `conf`: known, inferred, guess. `status`: default (rules only), partial, surveyed.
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
