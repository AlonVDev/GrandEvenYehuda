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

## Update 2 (2026-12-14): ambientCG verified, final material list, prop plan
ambientCG licence: https://docs.ambientcg.com/license/ says "Creative Commons CC0 1.0 Universal License". VERIFIED. Downloads work through ambientcg.com/get -> acg-download.struffelproductions.com (allowed now). Thumbnails live on acg-media.struffelproductions.com (not needed, not allowed).
Contact sheet of the chosen colour maps: /tmp/claude-0/s/628374549565/scratchpad/assets/tex/contact_final.png
Shrunk files: /tmp/claude-0/s/628374549565/scratchpad/assets/tex/final/ (7 JPGs, 71 KB in total, colour maps only).
Candidate sheets: contact_acg_256.png, contact_acg_candidates.png, contact_paving.png (same folder).

### Final recommended materials (colour map only, JPG q75; 1K zips are 3.7-10 MB but only 0.3-1 MB of colour map is used)
| id | source asset | shrunk | size | note |
|---|---|---|---|---|
| plaster_cream | ambientCG Plaster002 | 256 px | 5.8 KB | warm white; tint per building for cream/ochre |
| plaster_cool | ambientCG PaintedPlaster017 | 256 px | 1.0 KB | almost flat light grey: the second tone, tint for white/pale blue |
| stone_jerusalem | ambientCG Bricks084 (pale yellow-grey coursed stone) | 512x256 | 24 KB | best Jerusalem-stone match found; tile by world metres, slightly warm it in code |
| concrete | ambientCG Concrete034 | 256 px | 2.3 KB | also usable for sidewalks (tinted) |
| roof_tile_red | ambientCG RoofingTiles012A (terracotta) | 512 px | 13.8 KB | right colour; reads as flat red with faint tile grid, good for cartoon |
| asphalt | ambientCG Asphalt031 | 256 px | 13 KB | |
| paving (optional) | ambientCG PavingStones149 (crazy paving) | 256 px | 11 KB | busy; for plazas only. Sidewalks: tinted concrete |
| flat roof | Poly Haven bitumen (to check) or flat dark grey colour | - | - | not downloaded |
| grass, soil | flat colours from land-use data; no texture needed at phone budget | - | - | |
| window glass | flat blue-grey colour, alpha 0.6 | - | 0 | |
| metal fence | flat dark green/grey colour, no texture | - | 0 | |
Rejected after looking: ambientCG Facade021A (it is a glass-tower facade), RoofingTiles013A (dark slate), PavingStones153 (olive rubble), Poly Haven rough plaster (peeling, dirty), Poly Haven clay_roof_tiles_02 (photo-real, noisy; fallback only). Total shipped ~0.1 MB. Colour maps are CC0 so the crediting line stays optional.

### Prop plan
1. Code-built simple shapes (coder; no download, about 10-80 triangles each, flat colours, instanced). Typical Israeli dimensions:
   - Solar water heater (dud shemesh), roof: collector panel 1.2 x 1.9 m, 0.1 m thick, tilted about 30 degrees, dark blue-grey (#2b3a4a) with a thin white frame; storage tank on top: horizontal cylinder 0.5 m diameter x 1.2 m long, white (#f2f2f2) or light grey, resting on a small white stand. A block of flats usually has 1 set per flat, clustered on the roof.
   - Water tank (flat roof): vertical cylinder 1.0 m diameter x 1.5 m high, black or dark grey (#222) or white, on a 0.3 m concrete base; optional steel frame stand 1 m high.
   - AC unit (outdoor, wall-mounted or on a balcony rail): box 0.8 x 0.3 x 0.55 m, off-white (#e8e8e4) with a darker grille square on the front; mini-split indoor unit not needed.
   - Garden wall: 1.2 to 1.8 m high, 0.2 m thick, plaster white/cream or Jerusalem-stone texture, 0.1 m darker concrete cap.
   - Metal fence: 1.2 to 1.5 m high, vertical bars every 0.12 m, 0.03 m thick, dark green (#2f4a3a), grey (#555) or black; usually on a 0.4 to 0.6 m low stone/plaster base.
   - Gate: pedestrian 1.0 m wide x 1.4 m; driveway slide/swing gate 3.5 to 4.5 m wide x 1.5 m; same colours as the fence, usually next to a 0.4 x 0.4 m post/pillar with a mailbox.
   - Hedge: box 0.5-0.8 m thick x 1.0-1.8 m high, dark green (#2e6b34), slightly rounded top.
   - Also simple: pergola (4 posts 0.15 m, beams every 0.4 m, 2.4 m high, wood brown or white metal), dish (0.6 m disc), bin (0.6 x 0.6 x 1.1 m green), bollard (0.15 m diameter x 0.8 m).
2. Kenney and Quaternius packs (street props, bus stops, benches, lamps, signs, cars): the owner provides the zips by hand because kenney.nl and poly.pizza block scripts; I prepare them (merge, shrink, budget per prop) once they are in data/raw/. Pack suggestions: Kenney City Kit Suburban, Kenney Car Kit, Kenney City Kit Roads (props), Quaternius Ultimate Cars/Town packs.
3. Poly Haven only for checked items: only when no CC0 low-poly alternative exists, and only after simplify plus a hand check (see the measured lamp/AC examples above, which still exceed 500 triangles).

## Trees (proposal, 2026-12-15; realistic look)
Samples: /tmp/claude-0/s/628374549565/scratchpad/assets/trees/ (originals in subfolders, shrunk GLBs in out/, previews preview_near.png and preview_far.png; previews are untextured grey silhouettes, camera angle rough).

### What exists (Poly Haven, CC0 confirmed at polyhaven.com/license; ambientCG has no tree models)
Poly Haven "trees" are generated with geometry nodes: very high poly and every leaf is real geometry. None is a street tree of Israel; there is no palm, olive, ficus, citrus, eucalyptus or cypress. Closest: jacaranda_tree, pine_sapling_small/medium + pine_tree_01 (a pine, genus shape of Aleppo pine, the common Israeli pine, but pine_tree_01 is 17 M tris), island_tree_01-03 (broadleaf, coastal), tree_small_02 (wild syringa).

### Measured samples (1K textures, glTF-Transform: resize, simplify, prune, webp)
| model | original | near version | far version |
|---|---|---|---|
| pine_sapling_small | 21.9 MB, 398 k tris | 7.6 k tris, 763 KB (512 px tex) | 783 tris, 80 KB (128 px tex) |
| island_tree_02 (broadleaf) | 46 MB, 1.76 M tris | 21 k tris, 1.9 MB | 2.3 k tris, 239 KB |
| jacaranda_tree | 215 MB, 312 k tris in file (leaves are 2.6 M vertices of loose quads) | 302 k tris, 13.8 MB: simplify cannot merge the loose leaf quads | still 246 k tris, 9.4 MB |
Verdict: simplify works on pine and island_tree_02 (crude but tree-shaped), fails on the jacaranda. None is shippable per tree at 19,000 trees without LODs, and the near versions are still over a phone budget.

### Recommended approach (instancing + 3 LODs, shared by all tree species)
- **Species set (≈6 asset families, 2-3 variants each, tinted/scaled per instance):** broadleaf round-crown (ficus/carob/sycamore type), pine (Aleppo/umbrella), palm (Washingtonia/date), eucalyptus/cypress (tall narrow), olive/citrus (small garden), jacaranda (flowering accent). Which are really common in Even Yehuda I cannot confirm from sources here; from general knowledge of Israeli suburbs: ficus, pine, eucalyptus, olive, palms and cypress dominate streets and gardens, citrus is common in gardens. The owner's canopy/tree data and the map teammate's species tags (if any) should decide the mix. UNVERIFIED.
- **Where models come from:** (a) use Poly Haven trunk/branches (simplified) with the foliage replaced by alpha-tested leaf-card clusters (the coder or I build the crown from cards; one 512 px leaf-cluster atlas per species, cut from Poly Haven leaf textures or rendered from the high-poly model); (b) palms and cypress are not in any CC0 source reached so far, so build them from cards or ask the owner to fetch Quaternius/Kenney nature packs by hand (stylised, would clash with the realistic look). Decision for the owner.
- **LOD0 (within ~25 m, max ~25 trees visible):** desktop 3-5 k tris, phone 1.5-2.5 k; 512 px bark + leaf-card atlas, alpha test (not blend).
- **LOD1 (25-90 m):** 400-800 tris, trunk + 3-6 crossed crown cards, 256 px atlas.
- **LOD2 (beyond 90 m up to draw distance):** one billboard/impostor quad (2 tris), a pre-rendered 8-view atlas (128-256 px per view) per species, chosen by view angle. Baking needs a headless render of the high-poly tree (three.js in the browser or Blender; not available here, so the coder's or my next step with a browser).
- **Budget (draw-calls and tris):** all instanced (InstancedMesh per species per LOD), so about 6 species x 3 LODs = 18 draw calls. Tree triangles on screen: desktop under 300 k, phone under 80 k. File budget: all tree GLBs plus atlases under 3 MB total (phone download), textures webp/JPG; with KTX2 only if the loader already has it.
- Per-instance variation: random yaw, scale 0.8-1.2, hue tint, 2-3 variants per species; wind sway in the vertex shader on cards only.
- Real tree positions/sizes come from the map data (trunk and crown radius), so scale each instance to its data radius.

### Realistic human figure for the player (proposal only, player stays low-poly for now)
- Poly Haven has no human character models (the listing contains none).
- CC0 candidates (not downloaded; hosts blocked or hand download): Quaternius "Universal Base Characters" and animation library (CC0, rigged, stylised rather than realistic, hand download needed); MakeHuman (the exported models can be used as CC0, realistic, needs the tool and a rig, not tested); Mixamo characters are NOT CC0 (Adobe terms), do not use.
- A realistic rigged human plus walk/run/drive animations in CC0 is hard to find; a semi-realistic Quaternius character is the practical option. Generic faces are fine (no identifiable people).

### Trees update (2026-12-15): wider search BLOCKED, no verified shortlist yet
Owner's choice: find more realistic game-ready tree models (CC0 / CC BY / CC BY-SA all fine, credited). I could not search any candidate library from this session, so there is NO ranked shortlist with checked links, triangle counts or thumbnails. I am not listing models from memory.

Tried once each, all refused by the session network settings (HTTP 403): api.sketchfab.com, sketchfab.com, www.blenderkit.com, itch.io, 3d.si.edu (Smithsonian 3D), free3d.com, www.cgtrader.com, www.turbosquid.com, polycam.ai. github.com pages are 403 but raw.githubusercontent.com works: the Khronos glTF Sample Assets contain only two potted plants (CC0/CC BY), no trees.
Not tried: poly.pizza, kenney.nl, opengameart.org (known to block scripts or refused earlier); the owner chose realistic over stylised anyway.

#### What I need to continue
1. Hosts to allow: api.sketchfab.com and sketchfab.com (search and thumbnails; search API is public, as far as I know), and the Sketchfab download host (a CDN named in the download response, I will report it after the first call). Optional: www.blenderkit.com and its asset CDN, 3d.si.edu (Smithsonian has few Israeli trees, low priority), itch.io (free asset packs, only pack pages, downloads need clicking), www.cgtrader.com / free3d.com (downloads need a login, low priority).
2. Sketchfab downloads need a free Sketchfab account and an API token (Settings > Password & API > API token), sent as "Authorization: Token ...". Only models marked downloadable with a CC licence can be fetched, and the glTF download is a zip. Ask the owner to paste the token through the secure credential form (host api.sketchfab.com), never in chat.
3. BlenderKit free models need a login and the add-on; skip unless Sketchfab lacks a species. Owner hand-download of individual models into data/raw/ is the fallback for any site that refuses scripts.

#### Search plan once allowed (queries, filters, picks)
Filter: downloadable, licence CC0 / CC BY / CC BY-SA, sorted by likes, under about 10k tris preferred (or with LODs), glTF available, textures included. Per species, pick the best one by: realism, triangle count, whether leaves are alpha cards (good) or loose geometry (heavy), texture size, licence.
Species queries: ficus (Ficus microcarpa / benjamina), jacaranda, washingtonia palm and date palm (Phoenix), Aleppo pine / stone pine, cypress (Cupressus sempervirens), olive, citrus (orange/lemon tree), eucalyptus, carob, bougainvillea shrub.
Each pick is recorded with: link, author, licence and required credit, triangle count, texture sizes, format, a thumbnail path, and a row for docs/sources.md. Then the same prep as above: simplify to LOD0/LOD1, impostor atlas, webp textures, budget per the tree plan.

### Trees: Sketchfab shortlist (2026-12-15, official API, all CC Attribution unless noted)
Access verified: api.sketchfab.com search and download endpoints work with the proxy-injected token; the signed download URL is on sketchfab-prod-media.s3.amazonaws.com (allowed). Thumbnails are on media.sketchfab.com, BLOCKED (tried once), so there are no site thumbnails; ask to allow media.sketchfab.com if wanted. The search `license` field is only a label; I filtered to CC0 / CC BY / CC BY-SA.
Samples (original GLBs, shrunk GLBs near/far, previews): /tmp/claude-0/s/628374549565/scratchpad/assets/sf/ and .../sf/out/.
Previews (untextured grey, rough angle): /tmp/claude-0/s/628374549565/scratchpad/assets/sf/prev_near.png (ficus, jacaranda, washingtonia, canary date palm), prev_near2.png (pine pack, cypress, olive, lemon), prev_far.png (far versions).
Shrink = glTF-Transform resize 512, simplify to about 8 k tris (near), second pass toward 900 tris (far), prune, webp. "far" often stays above target because leaf cards cannot be merged; the real far LOD is the impostor (see the plan above).

| species | model (author, link) | orig tris / GLB | after shrink (near) | verdict |
|---|---|---|---|---|
| Ficus (microcarpa, the common Israeli street ficus) | Chinese Banyan (Ficus Microcarpa), Valery.Li, https://sketchfab.com/3d-models/chinese-banyan-ficus-microcarpa-2a0dbcdf8f5d48f5ad79987c7a8170ce | 111 k / 13.2 MB | 8.3 k tris, 1.3 MB; far 1.7 k, 0.7 MB | BEST ficus; right species; crown holds up after simplify |
| Washingtonia palm | Washingtonia Robusta Palm_03, Andre Murrugarra, https://sketchfab.com/3d-models/washingtonia-robusta-palm-03-d63d13e51e1d4925b9eb6b984431762b | 190 k / 24.5 MB | 8.3 k, 1.2 MB; far 1.9 k, 0.7 MB | BEST; looks like the real street palm after simplify. Alternates: Washingtonia _01, _02 (same author), PlantCatalog Mexican fan palm 8/10 |
| Date palm | Realistic HD Canary Island date palm (31/40), PlantCatalog, https://sketchfab.com/3d-models/realistic-hd-canary-island-date-palm-3140-622ffb9dc2904166a1b6f58de6cee854 | 54.6 k / 6.4 MB | 8 k, 0.77 MB; far 0.24 MB | GOOD stand-in; Israel has Phoenix dactylifera (PlantCatalog "Realistic HD Date palm" 13/78, 55/78, 251-373 k tris, not downloaded) and Canary palms |
| Olive | Old olive tree, massive-graphisme, https://sketchfab.com/3d-models/old-olive-tree-6328df8a0f214143a880a72b86db2ab4 | 67 k / 6.2 MB | 14.7 k (does not simplify further), 1.4 MB | OK; crown and old trunk read as olive; heavier than budget, impostor for far |
| Cypress | Cypress tree, ElectroNick, https://sketchfab.com/3d-models/cypress-tree-249d8cb553a8469e9d645713f8e96ed1 | 29 k / 9.1 MB | 13.5 k, 1.5 MB | OK shape (tall narrow); cards do not merge; fine at 29 k source for few instances |
| Jacaranda | JACARANDA_TREE, Uncanny Bingchilling, https://sketchfab.com/3d-models/jacaranda-tree-380a2c4bfa6d4ac5b73dc6b001651b4c | 32 k / 130 MB (huge textures) | simplify destroyed the crown (floating leaf clumps), 48 MB | REJECT as downloaded; alternate: PlantCatalog "Realistic HD Blue jacaranda" 9/40 (282 k, https://sketchfab.com/3d-models/realistic-hd-blue-jacaranda-940-e40bd12a6a1a4eb7a71bf2e8c2e671af), 7/40 (79 k) not tested |
| Pine | Pine trees pack (lowpoly, game ready, LODs), LOLIPOP, https://sketchfab.com/3d-models/pine-trees-pack-lowpoly-game-ready-lods-e1e9c07b8e2e445c943fec660beefba2 | 128 k / 32 MB (a pack of several trees and LODs in one file) | simplify garbled it | NOT USABLE as one file; needs the individual trees extracted (it ships LODs, which is what we want). Not an Aleppo pine specifically (Aleppo pine searches found nothing). Alternates: "Realistic Pine" adriansheremet 477 k, "pine" local.yany 136 k |
| Citrus / lemon | Lemon Tree, ieie, https://sketchfab.com/3d-models/lemon-tree-a4206b70d13e44b88222e522e8f1d1e7 | 85.6 k / 6.4 MB | simplified result is a thin sliver (probably the fruit/leaf parts dropped) | NOT OK untouched; alternates PlantCatalog "Sour orange" (4/30 340 k, 11/30 169 k, 16/30 105 k) and "Lemon tree 20/30" 279 k; need a different shrink method (lower simplify error, per-mesh) |
| Eucalyptus | none usable: scans/stumps, River Red Gum 1.5 M tris (s-iprojects) | | | open |
| Carob | none found | | | open |
| Bougainvillea | Bougainvillea, BenisonS, 164 k; Bougainvillea [Day 26] keithito 860 k | | not tested | open, low priority; a shrub, can be cards |
Pattern: PlantCatalog ("Realistic HD ...") has dozens of numbered individual trees per species (date palm 78, fan palms, jacaranda 40, sour orange 30, fig). It is the most consistent realistic set, license CC BY.

Lessons for the pipeline: palms and trunk-and-crown models simplify fine; models made of loose leaf cards (jacaranda, citrus, olive, cypress) do not, so for those the plan stays: simplified trunk plus new leaf cards, or direct impostor. Textures at source can be 100 MB+, resize to 512 first.

### What the owner needs to provide
Nothing required: the token works. Optional: allow media.sketchfab.com for thumbnails. Decisions: accept CC BY credits for these authors (listed below); OK to proceed with ficus, washingtonia, date palm, olive, cypress first, and test PlantCatalog models for jacaranda, citrus, pine.

### docs/sources.md rows (date 2026-12-15, licence CC Attribution 4.0, all samples; add to the map teammate's file only for models that ship)
| Model | Author | Link | Credit line |
|---|---|---|---|
| Chinese Banyan (Ficus Microcarpa) | Valery.Li | sketchfab.com/3d-models/chinese-banyan-ficus-microcarpa-2a0dbcdf8f5d48f5ad79987c7a8170ce | "Chinese Banyan" by Valery.Li, CC BY |
| Washingtonia Robusta Palm_03 | Andre Murrugarra (andre.arq.89) | sketchfab.com/3d-models/washingtonia-robusta-palm-03-d63d13e51e1d4925b9eb6b984431762b | "Washingtonia Robusta Palm_03" by Andre Murrugarra, CC BY |
| Realistic HD Canary Island date palm (31/40) | PlantCatalog | sketchfab.com/3d-models/realistic-hd-canary-island-date-palm-3140-622ffb9dc2904166a1b6f58de6cee854 | "Realistic HD Canary Island date palm" by PlantCatalog, CC BY |
| Old olive tree | massive-graphisme (greg-l) | sketchfab.com/3d-models/old-olive-tree-6328df8a0f214143a880a72b86db2ab4 | "Old olive tree" by massive-graphisme, CC BY |
| Cypress tree | ElectroNick | sketchfab.com/3d-models/cypress-tree-249d8cb553a8469e9d645713f8e96ed1 | "Cypress tree" by ElectroNick, CC BY |
(Samples only so far; jacaranda, pine and lemon samples were rejected and need no row.)

### Trees: approved set prepared (2026-12-15), public/models/trees/
Owner approved: ficus, washingtonia, Canary date palm, olive, cypress (CC BY, credited "Model" by Author). Files: public/models/trees/<species>_{near,phone,far}.glb, listed in manifest.json under `trees` with tris, KB, default height, crown radius, credit. Previews (untextured grey): /tmp/claude-0/s/628374549565/scratchpad/assets/sf/prev_final_a.png (near, if rendered), prev_final_far.png (far), prev_thin.png (leaf-thinning before/after).
Tool: /tmp/claude-0/s/628374549565/scratchpad/gt/prep.mjs (glTF-Transform API): "leaf-aware" step finds each foliage card (connected component of MASK/BLEND primitives), keeps a random fraction and enlarges the kept cards up to 2.4x about their centre, then meshopt-simplifies the wood, sets alpha to MASK (cutoff 0.4, no sorting cost), resizes textures to webp.
| species | near (tris, KB, tex) | phone (tris, KB, tex) | far (tris, KB, tex) | game height / crown radius |
|---|---|---|---|---|
| ficus | 8.3 k, 1245, 512 | 3.7 k, 603, 256 | 1.9 k, 346, 128 | 12 m / 6 m (model 20 m) |
| washingtonia | 8.3 k, 1204, 512 | 3.6 k, 487, 256 | 2.1 k, 240, 128 | 12 m / 1.8 m (model 5.3 m) |
| Canary date palm | 8.0 k, 755, 512 | 3.0 k, 357, 256 | 1.2 k, 194, 128 | 5 m / 2.5 m (model 2.1 m, low crown, no tall trunk) |
| olive | 10.4 k, 820, 512 | 3.9 k, 325, 256 | 1.5 k, 127, 128 | 5 m / 2.7 m |
| cypress | 8.1 k, 893, 512 | 4.7 k, 471, 256 | 4.2 k, 369, 128 | 9 m / 0.9 m (model 5.4 m) |
Totals: near set 4.9 MB, phone set 2.2 MB, far set 1.3 MB (public/models/trees is 8.4 MB for everything; load per LOD).
Notes and limits: (1) no impostor/billboard could be baked here (no GL renderer); the far LODs above are simplified geometry, and an impostor beyond about 90 m is still needed (coder or a browser bake). (2) Cypress far stays 4.2 k tris because its foliage is a few large card strips; use the phone LOD or an impostor earlier. (3) Olive near is 10.4 k, over the 8 k target. (4) Previews are untextured; textures were not visually checked in a lit render. (5) Canary palm model is a short crown, not the tall trunked palm; a taller date palm (PlantCatalog "Date palm") may be better. (6) Heights/crown radii are my estimates, scale per instance from the map's tree data.

### docs/sources.md rows (date 2026-12-15, licence CC BY 4.0, via Sketchfab download API)
| Model | Author | Link | Credit line |
|---|---|---|---|
| Chinese Banyan (Ficus Microcarpa) | Valery.Li | https://sketchfab.com/3d-models/chinese-banyan-ficus-microcarpa-2a0dbcdf8f5d48f5ad79987c7a8170ce | "Chinese Banyan (Ficus Microcarpa)" by Valery.Li, CC BY |
| Washingtonia Robusta Palm_03 | Andre Murrugarra | https://sketchfab.com/3d-models/washingtonia-robusta-palm-03-d63d13e51e1d4925b9eb6b984431762b | "Washingtonia Robusta Palm_03" by Andre Murrugarra, CC BY |
| Realistic HD Canary Island date palm (31/40) | PlantCatalog | https://sketchfab.com/3d-models/realistic-hd-canary-island-date-palm-3140-622ffb9dc2904166a1b6f58de6cee854 | "Realistic HD Canary Island date palm (31/40)" by PlantCatalog, CC BY |
| Old olive tree | massive-graphisme | https://sketchfab.com/3d-models/old-olive-tree-6328df8a0f214143a880a72b86db2ab4 | "Old olive tree" by massive-graphisme, CC BY |
| Cypress tree | ElectroNick | https://sketchfab.com/3d-models/cypress-tree-249d8cb553a8469e9d645713f8e96ed1 | "Cypress tree" by ElectroNick, CC BY |

### Alternatives tested with the leaf-aware method (not in public/models yet)
Previews: /tmp/claude-0/s/628374549565/scratchpad/assets/sf/prev_alt.png and prev_alt2.png; files /tmp/claude-0/s/628374549565/scratchpad/assets/sf/alt/.
| species | model | result |
|---|---|---|
| Citrus (sour orange) | PlantCatalog "Realistic HD Sour orange (16/30)" https://sketchfab.com/3d-models/realistic-hd-sour-orange-1630-9c8ef236b6934ad293cfb00593398f06 | WORKS: 7.6 k tris, 0.77 MB (512 webp) after dropping the fruit meshes (33 k tris of oranges; keep them as a small separate prop if wanted). 11/30 is heavier (21 k with fruit), not needed. |
| Jacaranda | PlantCatalog "Realistic HD Blue jacaranda (7/40)" https://sketchfab.com/3d-models/realistic-hd-blue-jacaranda-740-0a92761615b24e0c90217cb039aa284f | PARTLY: 15.8 k tris, 1.5 MB; leaves + blue flower cards thin well, but wood (bark, twigs, stalks, ~50 k tris) does not simplify below that. Usable as near LOD for a few trees; phone/far LOD needs another pass or impostor. 9/40: 50.8 k, rejected. |
| Pine | local.yany "pine" https://sketchfab.com/3d-models/pine-4f322c60a8074877879f1dcf5b1ca134 | NO: 28.8 k tris after removing rocks/moss/weeds (needles are opaque geometry, wood 88 k tris won't simplify), scene is a pine on a rock. "Realistic Pine" (adriansheremet, 477 k tris): leaf thinning leaves a sparse skeleton (7.2 k tris), rejected. Still no Aleppo pine; open. |
Credits if shipped: "Realistic HD Sour orange (16/30)" by PlantCatalog, CC BY; "Realistic HD Blue jacaranda (7/40)" by PlantCatalog, CC BY.

## World pack (2026-12-15): ground textures, street props, extra trees
Previews (untextured grey for props): /tmp/claude-0/s/628374549565/scratchpad/assets/world/contact_world_tex.png (ground colour maps, 512), contact_world_normals.png, prev_props_a.png, prev_props_b.png, prev_props_c.png, prev_jac.png.
### Ground textures (public/models/ground/256 and 512; 512 set 2.3 MB, 256 set 0.5 MB)
Colour JPG for all, `_n.jpg` normal maps (High only), square and tileable. Sources: ambientCG (Asphalt031 new asphalt, Road012B old asphalt, Concrete047A curb concrete, PavingStones071 behaton, PavingStones108 slabs, PavingStones070 cobble, Gravel023 gravel, Grass005 grass, Rubber002 playground rubber (greyscaled to tint), Tiles132A pool tiles, decals ManholeCover009 round manhole, ManholeCover011 square manhole, Grate002 drain grate), Poly Haven (brown_mud_dry soil, coast_sand_01 sand). Derived by me: dry_grass (Grass004 hue-shifted to straw), ploughed (soil with procedural furrows, period 1/8 tile), water_n (procedural tileable noise normal, own work). Weak spots: no true large-slab texture (slab = light small pavers), dry grass reads as sandy straw, asphalt_old is very dark (tint up in the shader), playground rubber has no red/green version (tint).
### Props (public/models/props, near ~600 / phone ~300 / far ~120 tris where possible, webp 256/128/64 px; 2.4 MB total)
Units are mixed (some in cm): multiply by `scaleToMeters` in the manifest. Real sizes after scaling in the manifest `targetHeightM`. Trees and props are CC BY unless noted; the football goal is CC BY-SA.
Did not reach the phone/far target: guardrail, ped_light, football_goal, basketball_hoop (about 1 k tris at every LOD). Models were checked only as grey silhouettes plus the Sketchfab thumbnails.
Not found / not made, build in code (dimensions typical in Israel):
- Double-arm street light: galvanised round tapered pole 8-10 m, base diameter 0.20 m tapering to 0.10 m, two arms 1.5-2.0 m long rising 15 degrees at the top, each carrying a flat luminaire 0.8 x 0.35 x 0.15 m facing down, grey galvanised (#9aa0a6); single arm the same with one arm (the downloaded model is a plain pole with a head).
- Bus stop pole: galvanised pipe 3.0 m x 0.08 m diameter, flat sign plate 0.4 x 0.6 m at 2.6-3.2 m in blue/white, concrete footing 0.4 m; the shelter model covers shelters.
- Bin: green bin is a 1.1 m wheelie bin (included); a square street bin can be a 0.5 x 0.5 x 0.9 m box in dark green.
### Extra trees (public/models/trees)
Sour orange (stand-in for citrus): near 7.6 k tris / 750 KB, phone 4.2 k / 433 KB, far 3.5 k / 368 KB; fruit meshes removed. Jacaranda 7/40 (leaf stalks and twigs dropped for the near LOD to reach this): near 11.8 k / 1.1 MB, phone 4.4 k / 432 KB, far 2.0 k / 184 KB (far is sparse; use an impostor). Heights/radius estimated in the manifest.
### docs/sources.md rows (date 2026-12-15)
| Source | Link | Licence | Credit |
|---|---|---|---|
| ambientCG ground textures (list above) | https://ambientcg.com | CC0 1.0 | Textures: ambientCG.com (CC0) |
| Poly Haven brown_mud_dry, coast_sand_01 | https://polyhaven.com | CC0 | Poly Haven (CC0) |
| Lamp post light | https://sketchfab.com/3d-models/lamp-post-light-ff5e3bc99dd146d986cb662813ec988e | CC BY 4.0 | "Lamp post light" by Sousinho |
| Traffic Lights [Street Assets Vol. 02] | https://sketchfab.com/3d-models/traffic-lights-street-assets-vol-02-ab3efdd259a54d4aba5f878eacbe3f20 | CC BY 4.0 | by Alt (whisper.alt) |
| Pedestrian Traffic Light | https://sketchfab.com/3d-models/pedestrian-traffic-light-2f720ea69cb2407ba8598c02305ce524 | CC BY 4.0 | by ASA21 |
| Bus Stop Shelter | https://sketchfab.com/3d-models/bus-stop-shelter-bca23ba2d6794c4aab20c9a3d6e01b6a | CC BY 4.0 | by R3indeer |
| Wooden Park Bench | https://sketchfab.com/3d-models/wooden-park-bench-e53ad46c604c44e59a98bad27041cb19 | CC BY 4.0 | by TheMadraver |
| Garbage Bin | https://sketchfab.com/3d-models/garbage-bin-fba6b5a8afdd4eb0a43be29aabceb3d6 | CC BY 4.0 | by Rob Ortiz |
| Street Bollard | https://sketchfab.com/3d-models/street-bollard-9b9db79ae21c4e118423efae658e7fb7 | CC BY 4.0 | by Faheem Yusuf |
| GuardRail and Terminal | https://sketchfab.com/3d-models/guardrail-and-terminal-693dee3dc6a1495f90ab0ba1f8237cb4 | CC BY 4.0 | by xplanepilot |
| Chainlink Fence - Low Poly | https://sketchfab.com/3d-models/chainlink-fence-low-poly-50901b0cc91b4e04a18ecd13bc379a90 | CC BY 4.0 | by Gamedirection |
| Fence / Wire mesh fence | https://sketchfab.com/3d-models/fence-wire-mesh-fence-e5f5f7a619134a5f9143dcd52818a17f | CC BY 4.0 | by Every 3D |
| Football goal | https://sketchfab.com/3d-models/football-goal-09dbacab2f5349649bdcd8bb916ffd05 | CC BY-SA 4.0 | by 1-3D.com |
| Basketball Hoop | https://sketchfab.com/3d-models/basketball-hoop-1dd4866650fa4aa18927e0834af132b1 | CC BY 4.0 | by s4shko |
| CC0 - Pool Ladder 3 | https://sketchfab.com/3d-models/cc0-pool-ladder-3-43cbe4e6e68140e1ad202cf8a3e53650 | CC BY 4.0 (label on the site) | by plaggy |
| Realistic HD Sour orange (16/30) | https://sketchfab.com/3d-models/realistic-hd-sour-orange-1630-9c8ef236b6934ad293cfb00593398f06 | CC BY 4.0 | by PlantCatalog |
| Realistic HD Blue jacaranda (7/40) | https://sketchfab.com/3d-models/realistic-hd-blue-jacaranda-740-0a92761615b24e0c90217cb039aa284f | CC BY 4.0 | by PlantCatalog |
