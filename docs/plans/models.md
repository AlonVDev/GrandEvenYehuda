# Own models plan (modeler, 2026-12-16) – approved; steps 1-4 done 2026-12-19, step 5 in progress

Every tree, street prop and landmark detail is built by script in `tools/modeler/` and exported as GLB into
`public/models/`. No model-site models. CC0 textures (ambientCG, Poly Haven) may be used as materials; the test
textures below are painted by code (SVG rasterised by sharp).

## 1. Tooling
| Option | What | Tested here |
|---|---|---|
| A (recommended) | Node 22 scripts: own small mesh builder (tubes, lathes, cards, boxes), space colonisation for trees, glTF-Transform (MIT) to write GLB, sharp (Apache-2.0) to paint textures from SVG and write WebP, previews in headless Chrome (Playwright, pre-installed) | yes, full test below |
| B | Blender as a Python module (`pip install bpy`, 5.3.1, 428 MB wheel), headless | installs and imports; useful later for baking (AO, normal maps, impostor atlases), not needed for the first models |

- `tools/modeler/` gets its own `package.json` and `node_modules` (gitignored): the game's dependencies and the CI build do not change. Nothing from it is shipped except the GLB/WebP output.
- Everything is seeded: a rebuild gives the same files. `node tools/modeler/build.mjs [name]` rebuilds, writes the manifest entries and a contact sheet of previews.
- GLB format matches what the game reads today: one mesh, one primitive, one material, one WebP atlas (EXT_texture_webp), float attributes (the game transforms cloned geometry, so no quantization). Trees: alphaMode MASK, double-sided. Optional later: EXT_meshopt_compression (about half the size; the game needs one line, `loader.setMeshoptDecoder`).

## 2. What stands on the council street (~150 m around (850, 195)) and what each model is based on
| Object | Count / where (map data) | Based on |
|---|---|---|
| Ficus (Ficus microcarpa) | 214 trees (rule species) | GovMap 2026 aerial (dense round crowns over the council car park, 6-10 m wide), council photo 1 (Commons 2021) |
| Olive | 81 | rule species; crown sizes from the canopy data |
| Citrus (sour orange) | 44 | rule species; museum photo (orange tree behind the wall) |
| Cypress | 38 | council photo 1 (tall columnar cypress behind the council), KartaView road photos |
| Canary date palm | 25 | rule species |
| Washingtonia | 11 | council photo 1 (fan palms behind the annex) |
| Also seen, not in the data's 6 species | - | Norfolk Island pine and a pine behind the synagogue (synagogue photo 1), agave/yucca plantings at the council |
| Street lights | 27 (rule: 1 arm, 8 or 10 m) | style on this street is not photographed (KartaView does not cover the old centre); the aerial shows single-arm pole shadows. Town style seen on photos: dark-green single-arm curved "gooseneck" (street_features.json, KartaView 2025), black ornamental two-arm at the Hadassim junction, plain galvanised poles |
| Zebra crossings, kerbs | 12 crossings (rule), kerbs | drawn by the coder's shaders (red-white kerb paint from street_features) |
| Bus stop "Local Council" | 1, shelter + bench (rule) | KartaView Hadassim shelter (orange-red roof, bench, timetable panel) |
| Green wheelie bin | near the council entrance | council photo 1 |
| Railings | council steps and ramp | spec w1083211542 (dark green tubular) – built by the generator |
| Pergolas | council (wooden, right of the entrance), synagogue (white slatted metal) | council photo 1, synagogue photo 1 |
| Public bookcase | 1 (OSM node at 826, 203) | no photo yet |
| Memorial "בנות ובני המושבה" | 1 (OSM node at 800, 180) | no photo yet (photo walk) |

## 3. Models and budgets
Budgets per model (triangles / KB of GLB incl. texture). Trees beyond the mid band are impostors baked by the game at load (decision 2026-12-15); my far LOD is what it bakes from.

| Model | Near (desktop) | Phone | Far | Texture |
|---|---|---|---|---|
| Broadleaf trees (ficus, olive, citrus, jacaranda) | ≤ 6,500 / 400 | ≤ 2,200 / 200 | ≤ 600 / 70 | 1024 / 512 / 256 atlas (leaf clumps lit/mid/shade + bark) |
| Cypress | ≤ 4,000 | ≤ 1,500 | ≤ 400 | same layout |
| Palms (washingtonia, canary) | ≤ 3,500 | ≤ 1,400 | ≤ 400 | frond cards + trunk |
| Street lights (gooseneck, galvanised single, double, ornamental) | ≤ 1,100 / 30 | ≤ 550 / 16 | ≤ 300 / 10 | 64 px colour palette |
| Traffic light, pedestrian signal | ≤ 1,200 | ≤ 600 | ≤ 250 | palette + small face texture |
| Bus shelter | ≤ 1,500 | ≤ 700 | ≤ 250 | palette + timetable panel (no logos) |
| Bench, bin, bollard, railing section | ≤ 600 / 500 / 200 / 300 | half | ≤ 100 | palette |
| Landmark detail parts (flagpole, crest disc, antenna, menorah, pergola) | ≤ 1,500 per part | ≤ 700 | none (not drawn far) | palette |

Manifest (same shape the coder reads today):
- `trees.<key>`: `species, lods{near,phone,far:{file,tris,kb}}, modelHeightM, defaultHeightM, crownRadiusM, scaleToDefault (1), credit "Grand Even Yehuda (own model)", source "tools/modeler/trees/<file>.mjs", basedOn`. Same keys as before (`ficus, washingtonia, canary_palm, olive, cypress, sour_orange, jacaranda`).
- `props.<type>`: `label, lods, scaleToMeters (1), targetHeightM, credit, source, basedOn`, plus for lamps `heads [[x,y,z]]` and `front` ("x+"), so the game does not have to guess the lamp head.
- New `landmarks.<building id>`: `{ items: [{ part: "<model>", x, y (data frame m), yawDeg, on: "ground" | "roof", roofPart? }], basedOn }` and `landmarkParts.<model>: { lods{near,phone}, … }`. Reusable parts (one flagpole model used on many buildings); roof items sit on the generator's roof height, so they follow any height change. Needs a small loader in the game (coder).

Landmark details (beyond what the building generator makes: arcades, awnings, entrances, steps, ramps, rails, AC units, solar heaters, balconies, plot walls):
- Council w1083211542: 2 roof flagpoles and 1 tall ground flagpole with flags, the crest disc on the roof box, 3 slim antennas, wooden pergola, heritage sign post.
- Synagogue w1083704087: tall wire menorah statue (left of the arcade), white slatted pergola, louvred roof AC cabinets if the generator's are too simple, pier capitals.
- Leumi bank w1083704088: window grilles only if the generator's bars fall short.
- Museum w1083704041 and Beit Yechiel w1083704043: entrance details if the generator falls short; the stone wall is the generator's.
- Guard house w1087141032: the hanging eave of battens and fibre-cement sheets, sagging chain-link fence.
- Memorial: after a photo.

## 4. Feasibility test (scratchpad, 2026-12-16)
Built by script in 2.6 s (ficus skeleton 818 nodes), previews rendered in headless Chrome.

| Model | LOD | Triangles | GLB KB |
|---|---|---|---|
| Ficus | near / phone / far | 6,304 / 2,166 / 470 | 389 / 203 / 61 |
| Green gooseneck street light | near / phone / far | 1,072 / 528 / 302 | 29 / 15 / 10 |

The ficus reads as a pruned street ficus (dense dome, clear trunk); the light matches the KartaView photo closely.
To improve before shipping: multi-limb low split of the ficus trunk, brighter top of the crown, 2 seeds per species.

## 5. Order of work
1. Setup `tools/modeler/` (lib, build, preview contact sheet, manifest writer, budget check): ~400 lines.
2. Council street trees: ficus (2 variants), olive, citrus, cypress, washingtonia, canary palm: ~900 lines, previews per species vs photos/aerial.
3. Council street furniture: gooseneck, galvanised single-arm and double-arm lights, traffic and pedestrian signals, bus shelter and pole, bench, green bin, dark-green bollard, railing: ~700 lines.
4. Council street landmark parts and placements (council, synagogue, Leumi; museum, Beit Yechiel, guard house): ~500 lines, plus the coder's loader.
5. Rest of the town by `data/reports/building_priority.csv` (band A first), more species (jacaranda, Aleppo pine, Norfolk pine, eucalyptus, shrubs), playground and sports props, fences, poles and wires if approved.

## Owner's choices
- M1 Tooling: Node + glTF-Transform + sharp in tools/modeler (recommended) / Blender bpy headless / Node now, Blender later only for baking.
- M2 Tree detail: near ficus about 6k triangles as tested (recommended) / richer 10-12k on High only / lighter 3k.
- M3 Street lights on the council street (no photo): green gooseneck in the old centre and residential streets, galvanised on main roads (recommended) / galvanised everywhere / wait for the photo walk.
- M4 Council flags and crest: Israeli flag + plain orange council flag, crest as a plain disc (recommended) / draw the council emblem / leave out.
- M5 Variants: 2 variants for ficus and olive, one for the rest (recommended, +2 draw calls per band) / one per species.
- M6 Wooden electricity poles and overhead wires (very visible in the road photos): later, phase 5 (recommended) / never.

## Step 5 status (2026-12-21)
- Done: olive, palm and ficus fixes; football goal, basketball hoop, pool ladder, playground slide and swing, guardrail, wire field fence; jacaranda, Aleppo pine (`pine`), eucalyptus; wooden electricity poles (`power_pole`, `power_pole_mv`, with `wires` attachment points).
- Waiting for positions or species codes in the map data and for keys in the game: the playground set, guardrail, field fence, the three new species, the poles and their wires.
- Check any placed model in the running game with `tools/modeler/preview/look.mjs`.
- Garden edges (2026-12-22): one style per plot in `src/world/buildings/gardens.ts` (hedge species, slats, bars, reed, shade cloth, gates), panels and twigs drawn by `src/world/gardencards.ts`; textures from `node tools/modeler/build.mjs garden`.
- Kerbs (2026-12-22): `src/world/streets/kerbs.ts` picks plain concrete, red-white, blue-white, red-yellow or black-white per metre; the surface shader draws the 1 m stones, joints and paint. Shares measured on the 2026 aerial and street photos.
