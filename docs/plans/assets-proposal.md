# Assets proposal: CC0 materials and props (building plan step 6)

Status: PROPOSAL, 2026-12-14. Samples checked (see "Verified 2026-12-14"); nothing prepared for the game yet.

## Blocked hosts (tried once each, HTTP 403 "not allowed by this session's network settings")
polyhaven.com, api.polyhaven.com, ambientcg.com, kenney.nl, quaternius.com, opengameart.org.
github.com answered 403 on one repo page (not retried). So licences below are NOT yet
confirmed on the source pages and no samples were fetched. All figures are from memory and
must be checked. Hosts to allow for the next run: polyhaven.com, api.polyhaven.com,
dl.polyhaven.org, ambientcg.com, kenney.nl, quaternius.com (poly.pizza as a fallback mirror
of Quaternius models). opengameart.org is optional (mixed licences, not wanted).

## Sources (expected licence, to confirm on each page)
- ambientCG: CC0, 1 K JPG/PNG sets (colour, normal, roughness), about 1-6 MB per set zipped. First choice for materials (largest Israeli-relevant range: plaster, stucco, concrete, roof tiles, stone, asphalt, paving).
- Poly Haven: CC0, textures 1 K and up (JPG/PNG), models as glTF with textures. Second choice for materials, and for a few props.
- Kenney (City Kit Suburban, Car Kit, Furniture/Nature kits): CC0, GLB, already low-poly with flat colours or one tiny shared palette texture. Best match for the cartoon look. Props only.
- Quaternius (Ultimate Houses/Town/Cars/Nature packs): CC0, glTF/FBX, low-poly. Fallback for props Kenney lacks.

## Look: flat colour plus subtle texture
Cartoon look = tinted, low-contrast textures at 256 px (tileable, mostly flat colour with a
hint of grain), no normal maps, no roughness maps (one roughness value per material).
Colour is set per building in code (multiply the texture by the spec colour), so one plaster
texture serves white, cream and ochre. Props use one shared 128-256 px palette atlas
(Kenney style) so all props merge into very few draw calls.

## Materials (about 12), shrunk to 256 px (hero ones 512), JPG q75, about 15-60 KB each
| id | what | source (to confirm) | original | shrunk |
|---|---|---|---|---|
| plaster_smooth | white/cream plaster, tinted per building (replaces 3 tone files) | ambientCG Plaster/Stucco | ~1 K, 3 MB | 256 px, ~25 KB |
| plaster_rough | rough render (sunlit older houses) | ambientCG Plaster | ~1 K | 256 px, ~30 KB |
| stone_jerusalem | Jerusalem stone cladding, light beige blocks | ambientCG Bricks/Rock tile | ~1 K | 512 px, ~60 KB |
| concrete | bare concrete, pilotis, parapets | ambientCG Concrete | ~1 K | 256 px, ~25 KB |
| roof_tile_red | red clay roof tiles | ambientCG RoofingTiles | ~1 K | 512 px, ~60 KB |
| roof_flat | bitumen/gravel flat roof | ambientCG Asphalt/Gravel | ~1 K | 256 px, ~25 KB |
| window_glass | tinted glass, no texture, flat colour + alpha | none (material only) | - | 0 KB |
| metal_fence | painted metal, dark green/grey | ambientCG Metal | ~1 K | 128 px, ~10 KB |
| asphalt | roads | ambientCG Asphalt | ~1 K | 256 px, ~30 KB |
| paving | sidewalk tiles | ambientCG PavingStones | ~1 K | 256 px, ~35 KB |
| grass | lawn/verge | ambientCG Grass | ~1 K | 256 px, ~30 KB |
| soil | dry soil, fields | ambientCG Ground | ~1 K | 256 px, ~30 KB |
| brick_red | red/ochre brick accent (optional) | ambientCG Bricks | ~1 K | 256 px, ~30 KB |
Total about 0.4 MB. Compression: plain JPG first (works everywhere, tiny at 256 px). KTX2/Basis
only if the coder's loader already has KTX2Loader and the total grows; at this size it is not needed.

## Props (about 20), phone budget: under 500 triangles and under 30 KB each, shared atlas
Kenney/Quaternius where they fit, otherwise built by the coder from boxes with the materials above.
1 solar water heater + tank (roof), 2 water tank (cylinder), 3 AC unit, 4 garden wall segment,
5 metal fence segment, 6 metal gate, 7 hedge, 8 pergola, 9 bus stop shelter, 10 bench,
11 street light, 12 traffic sign pole + plates (generic shapes only), 13 bin, 14 mailbox,
15 car sedan, 16 car hatchback, 17 van, 18 police car, 19 bollard, 20 antenna/satellite dish.
Solar heaters, AC units and Israeli-style tanks are rare in CC0 packs: expect to model these as
simple boxes/cylinders (coder or me, in Blender-free code via glTF-Transform scripts).
Cars: about 600-1000 tris each in Kenney Car Kit, so cars get the highest budget (under 1000
tris, under 60 KB), no plates, no brand logos (check textures).

## Prep pipeline (next run, after hosts are allowed)
npm glTF-Transform CLI (package registry, allowed): `merge`, `weld`, `simplify`, `prune`,
`dedup`, `resize --width 256`, `webp` or keep JPG. Output GLB per prop, one JPG per material.
No Draco/meshopt needed under 500 tris; use meshopt only if the coder's GLTFLoader has it.

## Proposed public/models/manifest.json (coder to confirm)
```json
{
  "version": 1,
  "materials": {
    "plaster_smooth": { "map": "tex/plaster_smooth.jpg", "repeatMeters": 3, "tintable": true, "roughness": 0.9 },
    "stone_jerusalem": { "map": "tex/stone_jerusalem.jpg", "repeatMeters": 2, "tintable": false, "roughness": 0.85 }
  },
  "wallMaterialMap": { "plaster": "plaster_smooth", "stone": "stone_jerusalem", "concrete": "concrete", "brick": "brick_red" },
  "roofMaterialMap": { "tiles": "roof_tile_red", "flat": "roof_flat" },
  "props": {
    "solar_heater": { "file": "props/solar_heater.glb", "tris": 120, "kb": 6, "anchor": "base", "instanced": true, "useFor": ["roof.flat"] },
    "car_sedan": { "file": "props/car_sedan.glb", "tris": 800, "kb": 45, "lod": "props/car_sedan_lod.glb" }
  },
  "credits": [ { "pack": "ambientCG", "licence": "CC0", "url": "https://ambientcg.com" } ]
}
```
Textures are tiled by world metres (repeatMeters), so facade size does not stretch them.
Props marked instanced load once and are placed with InstancedMesh.

## Sources rows (for docs/sources.md, via the lead; licences/dates to confirm after access)
| Source | Link | Licence | Date | Credit |
|---|---|---|---|---|
| ambientCG textures | https://ambientcg.com | CC0 1.0 | pending | "Textures: ambientCG.com (CC0)" |
| Poly Haven textures/models | https://polyhaven.com | CC0 | pending | "Poly Haven (CC0)" |
| Kenney assets | https://kenney.nl/assets | CC0 | pending | "Models: Kenney.nl (CC0)" |
| Quaternius models | https://quaternius.com | CC0 | pending | "Models: Quaternius (CC0)" |

## Verified 2026-12-14 (after the lead allowed the hosts)
Scratchpad: /tmp/claude-0/s/628374549565/scratchpad/assets/ (tex/, props/, props/out/).

Licences:
- Poly Haven: CC0 confirmed on https://polyhaven.com/license ("all licensed as CC0"). VERIFIED.
- Quaternius: its pack pages link the CC0 1.0 deed (https://creativecommons.org/publicdomain/zero/1.0/). VERIFIED. Pack zips not fetched (download links not found on the page).
- ambientCG: licence page redirects to docs.ambientcg.com, BLOCKED. Download links redirect to acg-download.struffelproductions.com, BLOCKED. Catalogue API (ambientcg.com/api/v2/full_json) works, so textures exist and sizes are known, but no file could be downloaded. CC0 claim stays UNVERIFIED on the page (widely known as CC0).
- Kenney: kenney.nl pages return 403 (site-side bot block, not our proxy); not retried, not worked around. UNVERIFIED, no sample.
- poly.pizza: Cloudflare challenge page ("Just a moment"), blocked for scripts; not worked around. UNVERIFIED.
Hosts to allow if the owner wants them: docs.ambientcg.com, acg-download.struffelproductions.com. Kenney and poly.pizza need the owner to download packs by hand (free, no login) and drop the zips in data/raw/ or the scratchpad.

Real sizes (1 K JPG diffuse only):
- ambientCG 1K-JPG zips (all maps): Plaster001 7.4 MB, Plaster002 7.5 MB, PaintedPlaster017 4.7 MB, Concrete034 3.7 MB. Far larger than my guess, so only the colour map is kept (~0.5-1 MB at 1 K, 11-17 KB at 256 px).
- Poly Haven diffuse 1k: clay_roof_tiles_02 904 KB -> 256 px q75 16.6 KB; concrete_wall_008 623 KB -> 13 KB; rough_plaster_broken 625 KB -> 11 KB; beige_wall_001 33 KB (nearly flat colour) -> 1.5 KB.
- Contact sheet: .../tex/contact_256.png. Verdict: the roof tiles look right once desaturated a little; the Poly Haven plaster is photo-real and weathered (peeling), too dirty for the cartoon look. Use flat colour plus a very low-contrast grain for plaster; take a cleaner ambientCG plaster (PaintedPlaster017/Plaster001) if the host is allowed, or generate a grain texture in code.
- ambientCG roof tiles exist in the catalogue: RoofingTiles012A/013A/014A/014B. Poly Haven has clay_roof_tiles, _02, _03, ceramic_roof_01, bitumen (flat roofs), corrugated_iron.

Props from Poly Haven (glTF, 1 K), shrunk with @gltf-transform/cli (resize 256 px, simplify ratio 0.03, prune):
| prop | original | after | tris original -> after |
|---|---|---|---|
| painted_wooden_bench | 1.99 MB | 52 KB | 630 -> 176 |
| street_lamp_02 | 2.17 MB | 85 KB | 20,338 -> 786 |
| exterior_aircon_unit (AC unit) | 7.7 MB | 291 KB | 18,986 -> 1,714 |
Render: .../props/render_props.png (after), .../props/render_props_orig.png (before); untextured shaded silhouettes, rough.
Lessons: Poly Haven models are realistic scan-like, not low-poly. Automatic simplify gives crude shapes and several materials keep the size high. Good for a few hard-to-find items (AC unit, lamp) but only after a simplify pass and a hand check; the AC unit and lamp still exceed 500 tris. Hand-made boxes/cylinders (coder) or Kenney/Quaternius are the better match for the look. Poly Haven also has no low-poly bus stop, mailbox or Israeli solar heater in the listing.
Not found in Poly Haven: solar water heater, bus shelter, metal garden fence at low poly (modular_chainlink_fence is 89 k tris, large_iron_gate 38 k).
Tooling verified: `npx`-installed @gltf-transform/cli works here (copy, resize, simplify, prune).
Still unverified: Kenney and Quaternius pack contents/sizes, compressed-texture needs, vehicle sets.
