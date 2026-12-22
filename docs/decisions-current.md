# Decisions in force (short version)

A digest of docs/decisions.md as of 2026-12-16 (last entry: "Street widths now,
performance at 7:00"). It lists only what still applies. The full log stays the record:
open it for the reasons behind a rule, or when this digest seems to miss
something. Whoever adds a decision to the log updates the matching line here.

## Working rules
- The lead coordinates; teammates send design questions to the lead, who asks
  the owner with the question form (AskUserQuestion), never in plain text.
- The owner approves every teammate plan before building starts.
- Only the lead pushes, to main, when work is ready and tested; teammates
  commit small working changes on main and never push. A push deploys the
  live site. No side branches (owner, 2026-12-14).
- Folder owners: lead .claude/, docs/decisions.md, docs/status.md;
  map data/, docs/sources.md; coder src/, public/ (not public/models/),
  index.html, root build config, docs/requests.md; researcher docs/research/;
  optimizer docs/perf/; tester tests/e2e/, docs/qa/; assets public/models/;
  surveyor data/specs/; geographer data/photos/; analyzer data/measurements/.
  Ask before editing another agent's folder.
- Code questions go to the Graphify tools first (repo indexed), to save
  tokens; read files only for what changed since the indexed commit.
- Blocked site, login or terms that forbid automated use: stop and report.
  Never get around a block.

## Sources
- Allowed: OpenStreetMap, Copernicus DEM GLO-30, Survey of Israel canopy
  layer (data.gov.il), Overture places, ESA WorldCover, GlobalBuildingAtlas
  (as a relative height signal only), Google Open Buildings, Wikimedia
  Commons, KartaView, Openverse, Flickr API, the owner's photos, CC0 textures
  (ambientCG, Poly Haven). Every source logged in docs/sources.md and credited.
- GovMap: permitted by the Survey of Israel (CLAUDE.md, Permits). One request
  at a time, 1-2 s apart, cache in data/raw/, stop on errors. The official API
  (token in the GOVMAP_TOKEN repo secret, saved 2026-12-17; domains
  alonvdev.github.io and grandevenyehuda.test) needs no pacing; still cache. GovMap has no
  building/floors layer here; real parcels replace our approximate plots
  (2026-12-19). Live mini-map aerial later. The full
  aerial capture runs through the API since 2026-12-21: one tile at a time,
  about 1,500 requests a day, main streets first.
- Not used: Google Street View, Apple Look Around, scraping Google Images,
  Mapillary (no coverage in town). Anything paid (zero spending).

## The game
- Look: realistic / semi-realistic, made by generators that work town-wide
  from data and rules, not hand work per place.
- Buildings: as close to real as possible: exact footprints, specs from photos
  and facts (photos describe, never pasted on as textures). The building
  generator is the default.
- Models: all our own, made by script (modeler, tools/modeler/). Council
  street done and live (trees, street furniture, landmark parts); step 5, the
  rest of the town, started 2026-12-21. The council flag is a placeholder.
- Shop signs: removed for good. Street-name poles stay. Protected ids stay,
  and nothing may target a real named business, person or place.
- Real scale: player, buildings, trees and ground match real proportions
  (player 1.76 m), measured by the analyzer. Council street first, then the
  rest by the priority list.
- Roofs: read by eye from the 2026 aerial (data/config/roof_eye.json), below
  photo, spec, OSM and measured data; the rule only where nothing was read.
- Positions: buildings, roads and sidewalks stand at their measured places
  (live since 2026-12-22). Every build starts from data/base/ (original
  geometry) plus data/measurements/alignment-moves.json; never edit tiles by
  hand. New aerial tiles: align_all.sh, then build_all.sh, then look at any FAIL.
- Seen things (crossings, trees, roof extras, street marks) beat rules; a
  missing note never proves something isn't there.
- Heights: measured landmarks win (council 6.9 m, bank 6.5, synagogue 6.0,
  museum 4.3, Beit Yechiel hall 4.8 (both in w1083704041), guard house 8.2 (w9000000001), Carasso center 15.2 m /
  5 floors), locked; rule floors 3.0 m + 0.7 m roof/parapet.
- Street widths: parking lanes/bays and real sidewalk widths (measured on the
  council street, rules elsewhere) are being added (2026-12-16).
- Performance: the optimizer's fixes (docs/perf/2026-12-15-realistic-world.md)
  start at 7:00 on 2026-12-17, one at a time.
- Play area: the owner's drawn outline (data/config/playarea.geojson) with a
  200 m ring with no buildings, soft push-back at the edge, fog wall beyond.
- Camera: Near / Far setting (Far default) and a first-person view.
- Phones (Low): everything on, near details included, grass at lower density.
- Day-night cycle with lit street lights and windows at night.
- No identifiable faces, plates or residents' names.

## On hold or later
- M3 driving: on hold until the owner is happy with the map.
- Owner's photo walk, bus feed, weather,
  parcels, real-phone frame rates, device checklist: later.
- Waiting on the owner's uploads: canopy ZIP and the Quaternius character pack
  to a GitHub release.
