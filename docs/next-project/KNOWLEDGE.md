# Even Yehuda: what to know before starting again

Written 2026-12-22 from Grand Even Yehuda (292 commits in 9 days, 2,755 buildings,
live at https://alonvdev.github.io/GrandEvenYehuda/). Paths are in that repo.

**Labels:** MEASURED = we have numbers. SEEN = happened here, not measured.
ADVICE = my judgement, not tested yet.

## 1. The short version

1. **Get the base map right before placing anything on it.** We placed buildings,
   roads, walls, trees and lights first, and found out in the last week that the
   building outlines are about 2.3 m off.
2. **Finish one street completely before doing the town**: real shapes, real
   phone, and the main gameplay. We went town-wide first and rebuilt it repeatedly.
3. **Look at real evidence early.** Rules guessed the wrong roof shape on 58% of
   the roofs we later read from the aerial.
4. **One definition of the data.** Python and the game each had their own words;
   "gable" against "gabled" made 184 roofs flat on the live site.
5. **Fewer agents, documents and steps.** We ended with 10 roles, 39 build
   steps, and about 12,000 words of decisions and prompts.

## 2. Why it became a mess

| What happened | What it cost | Do instead |
|---|---|---|
| The map is built by 39 scripts in a row, many correcting an earlier one | Every new source could break later steps; a full rebuild needs raw files that only existed on one machine | Few stages, each reading fixed inputs and writing its own output (section 5) |
| Approximate garden plots first, real land-registry parcels later | Real walls cut off 24 of 82 bus stops and 431 of 2,109 street lights, live for two days | Parcels first, street objects after |
| Building outlines trusted without checking | Everything around them now has to move too | Check against the aerial on day one |
| Models downloaded from Sketchfab, then all removed | Two rounds of work, plus 8.6 MB of tree downloads per player | Decide "own models or downloaded" at the start |
| Shop signs added, then removed for good | Wasted work and a long protected-names list | Decide at the start |
| Look changed from low-poly to realistic after building began | Buildings, roads, trees and ground redone | Agree one finished reference picture first |
| Tests passed while things looked wrong | Flat roofs, floating pools, black water, a pole in the start view | Compare pictures with the real place before each release |
| Driving kept waiting for a perfect map | The main fun was never tried | Put a car in the first street |
| Never measured on a real phone | We still don't know if it reaches 30 fps | Test on the phone in the first week, then after each big addition |

## 3. What worked: keep it

- **Three.js + Rapier + Vite + TypeScript on GitHub Pages.** Free, and a push goes
  live in a minute or two.
- **256 m tiles, loading only what's near.** MEASURED: the whole town's map data is
  about 2 MB compressed.
- **Building meshes in a background worker** from compact data, so no building
  models are downloaded.
- **Generators plus per-building exceptions.** Rules make every building; a small
  file overrides the ones we know. The idea is right; the rules needed evidence.
- **Local metre coordinates** (x east, y north) with one fixed origin.
- **Reading roofs by eye from contact sheets**, 25 per picture. A program that
  guessed roof shape leaned towards "flat" and got about 25 of 31 right. Reading
  by eye covered 1,243 buildings in one evening.
- **Our own models made by script.** Small, consistent and free of licence issues.
- **CC0 textures** from ambientCG and Poly Haven.
- **A far skyline** made from one small file, so the town looks complete at a distance.
- **A browser smoke test** (34 checks) before each release. It catches crashes,
  not ugliness.
- **Checks that stop the map build**, such as "nothing stands inside a garden".

## 4. Sources: what each is really good for

| Source | Verdict | Use it for |
|---|---|---|
| **GovMap aerial 2026** (0.13 m per pixel) | Best source we had | Roofs, true positions, road and sidewalk widths, crossings, trees. MEASURED: matches the parcels to about 0.3 m |
| **GovMap parcels** | Excellent | Garden walls and plot edges. 1,968 real plots are already in our tiles |
| **OpenStreetMap** | Good start, not the truth | Road network, names, first outlines. MEASURED on 452 buildings: outlines typically 2.3 m off, 1 in 10 off by 4.8 m or more. Almost no heights (14) or floor counts (22) |
| **Photos on Wikimedia Commons** | Good, but few | Landmarks |
| **Your own photos** | Never done; most valuable gap | Walls, windows, doors, fences, and heights. List in `data/specs/photo_walk.md` |
| **Copernicus elevation** (30 m) | Good enough | Gentle terrain. No better free one found |
| **GlobalBuildingAtlas** | Weak | Hint of "taller or lower" only |
| **Overture places** | Limited | Public places; many entries are people's names |
| **ESA WorldCover** (10 m) | Limited | Fields and open ground |
| Google Open Buildings | Useless here | No data for Israel |
| Mapillary | Useless here | No coverage in town |
| Meta canopy height | Useless here | Finds almost no town trees |
| Google Street View, Google Earth, Google Images scraping, Apple Look Around | Don't | Their terms |

**The biggest unknown is building height.** No open source has it, and GovMap
has no building or floors layer here. Almost every height is still a rule.
- Measured landmarks: council 6.9 m, bank 6.5, main synagogue 6.0, guard house 8.2.
- Useful rule: 3.0 m per floor plus 0.7 m for the roof edge. Our first rule made
  buildings 10-25% too tall.
- Shadows are only a hint, about 1.5 m either way.
- Planning rules read for one area: up to 7 m flat, up to 9 m tiled.

**Other real sizes, MEASURED:** driving lane about 3.0 m, sidewalks 2-3.5 m (plazas up to 8 m),
parked cars about 1.8 x 4.6 m, door 2.1 m, kerb about 0.15 m. The main street is
11 m of asphalt including a parking bay, not the 7.5 m we first drew.

**GovMap permission:**
- It was given for *this* game. **Ask the Survey whether it covers a new project
  before using GovMap there.**
- Their site is fragile: imagery one tile at a time, 1.5 s or more apart, about
  1,500 a day, stop on any error, never fetch twice.
- Never publish or commit the raw pictures. Credit the Survey of Israel.
- The API token only works on `alonvdev.github.io` and `grandevenyehuda.test`.

**Still missing:** 2,015 aerial tiles, covering 1,512 buildings.

## 5. How I'd build the map next time (ADVICE)

**Order. Don't start a step until the one before it is checked by eye:**
1. Aerial and parcels for the first street, then for the town.
2. Building outlines and roads, corrected to the aerial **together**.
3. Terrain.
4. Building facts: roof, floors, height, colour.
5. Sidewalks, kerbs, crossings, walls and gates.
6. Trees, lights, bus stops and furniture. Always last.

**Rules for the data:**
- One schema file. Both the scripts and the game take their types and allowed words
  from it, and the build fails on anything unknown.
- Keep each source in its own file and never edit it. One step picks the winner per
  fact: your correction > measured > photo > aerial > OSM > rule.
- Store with each fact where it came from. A guess must always look like a guess.
- Five or six build stages at most. If a script exists to fix another script's
  output, fix the first script.
- Corrections by hand live in one overrides file, so a rebuild never loses them.
- The build must run on a fresh machine: small derived inputs in git, large raw files
  backed up privately.

## 6. Performance (MEASURED in a test browser, never on a real phone)

- Triangles are the phone's problem, not draw calls. Buildings were two thirds of
  a phone frame: simplify them with distance from the start.
- Downloaded tree models were 8.6 MB of a 12.7 MB load. Without the downloaded
  models it was 2.9 MB.
- Adding near details on the main thread caused 40-80 ms stutters. Spread that work out.
- Pressing Play waited 11 s because one small request queued behind all the tiles.
  Give the start position its own fast path.
- Use one shared texture for signs, not one per tile.
- The physics library is 1.15 MB on its own. Load it as a separate file.

## 7. Working with Claude

- **Start with one session and no team.** Add a helper only for a long, separate job
  such as reading roofs. SEEN: agents re-read the project each time, and we hit the
  usage limit repeatedly.
- **One page of current rules, one status page.** Replace old text instead of
  adding to it.
- **Ask for a picture beside the real photo** for anything visual, before it goes live.
- **Decide the big things once** (section 8). Most rework came from changing these.
- **Cloud machines are temporary.** Anything not in git can vanish.
- Secrets go in the environment or GitHub secrets, never in chat.
- Keep the content rules: no faces, plates or residents' names, and no crimes or
  fights aimed at real businesses or people.

## 8. Decide these before any code

1. What do you *do* in it, in one sentence? If driving matters, it goes in the first street.
2. Whole town, or a smaller area done really well?
3. The look: pick one reference picture.
4. Which phone must it run on?
5. How exact is "exact"? Suggested: positions within 0.5 m, correct roof shape
   and floor count, and hand-made detail only for about 20 landmarks.
6. Own models or downloaded ones? Shop signs or none?
7. Is a browser still right? It's free and easy to share, but limits how realistic
   a phone can look. A game engine such as Godot or Unreal looks better or gives
   more tools, but means installs and starting over. We never tested one.

## 9. First two weeks (ADVICE)

| Step | Done when |
|---|---|
| 1. Answer section 8; ask the Survey about the new project | Written on one page |
| 2. Schema and base map for one 200 m street | Outlines and roads sit on the aerial within 0.5 m |
| 3. That street, plain boxes, walking and driving, on your phone | 30 fps on the phone, and it's fun |
| 4. Make the street look finished | You approve it next to real photos |
| 5. Your photo walk of that street | Walls, doors and fences come from photos |
| 6. Only then, the rest of the town, area by area | Each area passes the same checks |

## 10. What to copy, and what to leave

**Copy:**
| What | Where |
|---|---|
| 1,243 roofs read by eye | `data/config/roof_eye.json` |
| Real position of outlines (452 confident) | `data/measurements/outline-offsets.json` |
| Measured heights and widths | `data/measurements/` |
| Landmark facts | `data/specs/` |
| Real parcels | `plots` in `data/chunks/` (already trimmed to the sidewalks) |
| Play area you drew | `data/config/playarea.geojson` |
| Our models and their scripts | `public/models/`, `tools/modeler/` |
| Paced GovMap download | `data/scripts/govmap_capture.mjs` |
| Source list and credits | `docs/sources.md` |
| Browser test | `tests/e2e/smoke.mjs` |

Roofs and offsets are keyed by OSM building id, so keep those ids in the new project.

**Use as reference, rewrite cleanly:** the building generator (`src/world/buildings/`),
road surfaces (`src/world/streets/`), tile loading, day-night, touch controls.

**Leave behind:** the 39-step build, the finished tiles as a base, the agent
prompts, the decisions log, and every guessed height.

## 11. Not known yet

- Frame rate on a real phone.
- Whether driving feels good on these roads, or whether tiles load fast enough at car speed.
- How far off the *roads* are. Only buildings were measured.
- Whether tall buildings lean in the aerial. Two measurements disagreed.
- Real heights of nearly all houses.
