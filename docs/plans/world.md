# Realistic world plan (coder, 2026-12-15) – waiting for the owner's approval

Same approach as the buildings: deterministic generators in the tile worker turn tile data plus rules into geometry and instance lists; fine detail (markings, crossings, wear, ground blending) is drawn by shaders. Tested and screenshotted from the 6 pilot camera positions.

## Steps
| Step | What | Size | Needs |
|---|---|---|---|
| S1 | Street material and road shader: asphalt layers, lane markings by class/lanes/one-way, junction fade, wear, manholes, drains | ~450 lines | today's data; better with map items 1-2 |
| S2 | Lighting and atmosphere: tone mapping, physical sky, matching fog, sun, cascaded shadows on High, cheap ambient occlusion | ~250 | - |
| S3 | Ground blend: grass, dry grass, soil, ploughed fields, sand, lawns inside plots, smooth terrain normals | ~400 | assets ground textures; map item 7 |
| S4 | Raised sidewalks (0.15 m) with interlocking paving, curbs (red-white near junctions and bus stops), ramps, driveway drops, plazas, parking bays | ~450 | map items 2-4, 8 |
| S5 | Crossings, stop lines, roundabouts | ~250 | map items 1, 3 |
| S6 | Street furniture, instanced: street lights, traffic lights, bus stops, benches, bins, bollards, field fences | ~500 | assets props; map items 5-6 |
| S7 | Water, pools, parks, pitches | ~300 | - |
| S8 | Grass and small plants near the player | ~250 | - |
| S9 | Bridges: decks, ramps, parapets, piers | ~250 | - |

About 3,100 lines in 25-30 commits.

## Map teammate
Lanes, roundabout flag, sidewalk sides, surface per road; junction polygons; crossings (data plus rule-made per O1); curb lines with drops at crossings and driveways; street-light positions (O5); bus-stop side, facing and shelter; orchards, row directions, sand and bare soil, pitch sports; plaza/pedestrian/parking polygons with surface.

## Assets teammate
Textures (256/512, colour + normal on High): asphalt new/old, curb concrete, interlocking and slab paving, cobble, gravel, grass, dry grass, soil, ploughed field, sand, playground rubber, pool tiles, water normal map, manhole/drain decals. Props (~500 triangles plus a far version): Israeli street light (single/double arm), traffic lights, bus shelter and stop pole, bench, green municipal bin, bollard, guardrail, wire and chain-link fences, goal, hoop, pool ladder.

## Performance
Estimate: desktop ~1.1-1.3M triangles and ~170 draw calls (budget 1.5M / 300); phone ~550-650k and ~70 calls. Shader work costs more on phones. The optimizer measures after each step.

## Owner's choices
- O1 Zebra crossings: data only (~10) / data plus rule-made at signals, main roads, schools and bus stops (recommended).
- O2 Time of day: fixed sunny afternoon (recommended) / day-night cycle / menu setting.
- O3 Ambient occlusion: cheap AO now, real AO as a High option later (recommended) / add a small MIT post-processing library now.
- O4 Grass on phones: same as desktop / lower density and 15 m range (recommended) / off.
- O5 Street lights: rule positions in the map data (recommended) / placed by the game at load / wait for photos.
