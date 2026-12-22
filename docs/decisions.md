# Decisions

Every answer from the owner, newest last. Read before starting work.

## 2026-12-13: Team setup
- Lead coordinates; teammates ask questions through the lead.
- Models: map sonnet, coder opus, researcher sonnet, optimizer opus. Haiku only for simple repetitive jobs.
- Folder ownership (no two teammates edit the same file):
  - lead: .claude/, docs/decisions.md, docs/status.md
  - map: data/, docs/sources.md
  - coder: src/, public/, index.html, root build config, docs/requests.md
  - researcher: docs/research/
  - optimizer: docs/perf/ (src/ only when cleared with the coder)

## 2026-12-13: Map sources and format (map teammate's Phase 1 questions)
- Sources: OpenStreetMap (base), Copernicus DEM GLO-30 (terrain), Wikimedia Commons (landmark photos, each file logged), the owner's own photos later. Not Overture, Mapillary, GovMap/Survey of Israel or council data.
- Chunk format: JSON per tile, 256 m square tiles in a local metric frame, gzipped by the server. Binary may come later if sizes demand it.
- Building heights: rule-based guess from type and footprint, slight deterministic variation, each marked `height_src: guess`.
- Real names: real names everywhere, shops included. No crime or fight may ever target a real named business, person or place.
- Playable area: municipal boundary (OSM relation 1395619) plus a 300-500 m margin flagged `outside_town`.
- Dev-only data tools approved: DuckDB, GDAL/rasterio, shapely, pyproj (project-local venv or Homebrew; never in the game bundle).
- Owner's photos: may be used in the public game as own work granted to the project; faces and plates avoided or blurred.
- No data requests to the council or Survey of Israel for v1: open sources only.

## 2026-12-13: Map Phase 2 plan
- Approved as proposed (see docs/status.md, "Map plan proposed to the owner"). Sample tiles in data/sample/ first, then the whole town.

## 2026-12-13: Map Phase 3
- Start Phase 3 now (per-building records, Wikimedia landmark log, photo wishlist), in parallel with the coder's planning. data/ only.

## 2026-12-13: Coder plan and game look
- Coder plan approved: M1 whole town on foot (desktop), M2 touch/gamepad/he-en menus/first deploy, M3 driving, M4 police and cartoon fighting. Libraries: Three.js, Rapier, Vite, TypeScript only.
- Models: simple primitives built in code for now; CC0 packs (e.g. Quaternius, Kenney) from M3, each logged in docs/sources.md.
- Camera: third-person chase camera with mouse orbit, plus a zoom-out key.
- Shop signs: real shop names on simple sign boards from now on. Those buildings (and every named POI) are excluded from any crime or fight targeting.
- View range: fog plus a far skyline of simple building boxes for the whole town, from M1.
- Start point: town centre (origin). Lead's call.
- Hosting: GitHub Pages. It needs the repo public or a paid plan; ask the owner which one at the M2 deploy.
- Roofs: the map data also guesses red-tile hipped roofs for small unknown buildings (<250 m², <10 m) in residential areas, marked roof_src: guess.
- Trees: the owner wants satellite imagery used, and named GovMap. GovMap was rejected on 2026-12-13 for permission reasons, so a researcher checks GovMap's terms and open alternatives first. Until then the coder may scatter placeholder trees in code and draw any real trees[] from the data.

## 2026-12-13: Map Phase 3 follow-ups
- Commons photos: download and inspect 10-15 landmark files, only CC0, public domain and CC BY-family, each credited; check for faces and plates.
- Landmarks: the automatic list of 41 is fine for now.

## 2026-12-13: Tree source and more photos
- Research: docs/research/tree-imagery.md (352405c).
- The owner asked to use GovMap imagery anyway ("just for myself and some friends"). The lead declined: GovMap's terms forbid scraping, screenshots, bulk download, building databases and ML use without the Survey of Israel director's written consent, whatever the audience. CLAUDE.md also requires a license that allows use.
- Trees: the Survey of Israel "National tree canopy mapping" on data.gov.il (from its 2021 aerials; portal licence: derived and commercial use allowed, credit the source, no implied state endorsement). Owner allowed it. Meta/WRI 1 m canopy height (CC BY 4.0) may add tree heights or fill gaps.
- Download approved: nationalcanopytrees ZIP (~359 MB) into data/raw/, dev-only, never shipped.
- Licence: the portal licence is enough; no email to the Survey of Israel.
- Photos: fetch and inspect more of the 92 in-town Wikimedia Commons files (same rules: CC0, PD, CC BY-family; skip faces and plates).

## 2026-12-13: Private game, licenses relaxed
- The owner: the game is private (owner and a few friends), so licenses don't matter; still include credits where possible. CLAUDE.md updated to match.
- Kept by the lead: no scraping, screenshots or data extraction from sites whose terms forbid it (GovMap), and no getting around bot blocks. Google Maps/Street View rule, faces/plates/names rule and the no-targeting rule are unchanged.
- CC BY-SA and other licenses: allowed. Wikimedia photos of any license may be used for facts, still logged and credited.
- Tree canopy file: data.gov.il blocks automated downloads; the owner can download it in a browser to data/raw/canopy/canopy.zip.
- Hosting: a public GitHub Pages site would be visible to anyone with the link. Revisit at M2.

## 2026-12-13: After M1
- Start point: town centre at the council and shops (around ?at=850,195), not the map origin.
- Hosting: GitHub Pages with the repo made public (code and data visible; the game at an open, unlisted URL). The owner changes the repo's visibility themselves at deploy time; agents never push or change visibility without the owner's go.
- M2 approved: touch, gamepad, Hebrew/English menus with RTL, settings, credits page, first deploy.

## 2026-12-13: Optimizer plan
- Approved, one fix at a time with before/after numbers: (1) far skyline from skyline.json (coder), (2) Rapier WASM as a separate file (optimizer), (3) hide the keep-loaded outer ring of tiles (optimizer).
- New libraries approved: switch to @dimforge/rapier3d and add vite-plugin-wasm (dev only).
- Phone looks (simpler trees, ground texture on Low, pixel ratio): decide after the owner tests the live site on a real phone with ?debug.
- Order: fix 1 first, then fixes 2 and 3, so only one teammate edits src/ at a time.

## 2026-12-13 — GovMap mini-map via the official API
- Owner wants a mini-map with GovMap aerial imagery. Allowed only through GovMap's official API (live display with a domain token), never by copying, tracing, saving or extracting GovMap content into our data.
- Owner requested API tokens (govmap.gov.il/apiManagement) for alonvdev.github.io and grandevenyehuda.test (local dev; localhost and 127.0.0.1 are taken by other users). Both are pending approval.
- Local dev will need a hosts entry `127.0.0.1 grandevenyehuda.test` and Vite `server.allowedHosts`.
- "Data layers to view" on that page is for layers the owner creates; it is not a way to pull GovMap data into the map. GovMap's public layers can still be shown live in the mini-map.
- Researcher report docs/research/govmap-open-layers.md: open parcels and 2015 aerial photos exist; no choice made yet.

## 2026-12-13 — Street names, mini-map, debug mode (coder plan)
- Approved, with one change: street names go on pole signs at intersections, not painted on the road.
- Kept as planned: a north-up mini-map with a big map on M/tap; our data only, with a background slot for GovMap later; debug fly (F, 60–600 m/s) and teleport by clicking the big map, behind ?debug.

## 2026-12-13: Realism research runs without questions (one-time)
- The user said "go" to the realism research. It runs as a cloud researcher task and writes docs/research/realism-sources.md.
- The user was going to sleep and told the researcher to make its own choices instead of asking. **This applies to this one task only.** The researcher lists its choices under "Decisions I made" so the user can review them. Later tasks go back to asking through the lead.

## 2026-12-14: Google rule removed; GovMap aerial download check
- The owner said they did not write the Google Maps/Street View rule and asked for it to be deleted. It is now gone from CLAUDE.md, prompts.md and .claude/agents/map.md. Google Open Buildings (open data, CC BY 4.0) can now be used.
- Still in place: no downloading against a site's terms and no getting around bot blocks. That rule covers every site, Google's included.
- The owner asked the researcher to check whether GovMap's aerial photos can be downloaded for our use. The researcher looks only for official or permitted ways to download them.

## 2026-12-14: Git workflow
- The owner: commit and push only to main, with no side branches. A push to main still deploys the live site.
- Branches main-fbmtcn and claude/optimistic-galileo-f4uw8k are to be deleted. docs/handoff.md was moved to main first.

## 2026-12-14: Team changes (all of the lead's proposal approved)
- New agent **tester** (sonnet): Playwright smoke tests on the local build and the live site, after each change to the game; a device checklist for what only a real phone or gamepad can check. Never fixes code.
- New agent **assets** (sonnet): finds and prepares CC0 models and textures. It is defined now, but it starts only after the owner answers yes to CC0 models instead of simple boxes (still open).
- Every agent: teammates never push; the lead pushes to main after the owner's OK. If a site is blocked, stop and report it; never get around it.
- Coder: milestones updated to the approved four (M1 and M2 done, M3 driving next and on hold, M4 police and fighting). M3/M4 must add a test that no protected id can be targeted.
- Map: Phases 1-3 done. A new Phase 4 (aerial colours, heights, extra shops, tree-split review) starts part by part on the owner's approval. Sources already turned down stay out.
- Researcher: writes to docs/research/ and sends options to the lead, never straight to the owner.
- Optimizer: targets and measuring points written in; edits to src/ only through the lead and coder; first job is to confirm fix 3.
- prompts.md now mirrors .claude/agents/ (the master copy) and the current CLAUDE.md.
- Folder ownership added: tester owns tests/e2e/ and docs/qa/; assets owns public/models/ (taken out of the coder's public/); assets sends docs/sources.md rows through the lead to the map agent.

## 2026-12-14: New playable area (owner's drawing)
- The owner drew a new play area on the overview picture (data/review/map-overview.png). It replaces "municipal boundary plus 300-500 m margin" from 2026-12-13.
- Kept: Even Yehuda, all of Hadassim (also its west side, outside the town line), the business area and Hadassim Junction north-east of town, the whole Bnei Dror neighbourhood with Drorim Mall, and the old boundary's northern part above Hadassim (not erased in the drawing; the lead's reading).
- Dropped: Beit Yehoshua, Tel Yitzhak, Kfar Neter, the old boundary's western bulge, the whole southern part (south of about y -1620 m, with the reservoirs), the Ilanot forest and the northern cemeteries.
- The owner: "make it work as a map": the hand-drawn edge may be smoothed and moved to sensible lines (roads, field edges), and nothing may be cut in half.
- The map teammate proposes the exact outline and the plan with a preview picture; the owner approves before any data changes.

## 2026-12-14: Play-area plan approved
- Approved: the map teammate's outline in data/config/playarea.geojson (preview data/review/playarea-preview.png), built by trimming the existing data with a repeatable script.
- Bnei Dror's east housing block (option B) stays out, as drawn.
- Download the Copernicus DEM GLO-30 tile again (open, already a logged source) for the 3 missing edge tiles; no guessed terrain.
- The 200 m strip outside the edge: no buildings at all. Keep everything else there: all roads (every class, not only main roads), sidewalks, street lights, signals, crossings, signs and other road features, nature (fields, parks, woods, water, trees) and the terrain.
- Inside the edge everything stays as before.

## 2026-12-14: Three teammate runs approved
- Tester: first run. Write the smoke tests in tests/e2e/ and run them on the live site (old map, "before") and the local build with the new play area.
- Coder: plan only for the play-area edge (clamp at the edge, ring tiles as decor, missing tiles, ring trees, cars off ring edges). Build only after the owner approves the plan.
- Researcher: test Google Open Buildings heights against our guessed heights on a small area of Even Yehuda (answers open question 10 in part; GlobalBuildingAtlas noted only, its hosts are blocked).

## 2026-12-14: Owner's answers to the open-question list
1. Play-area edge on foot: B, soft push-back (up to about 15 m past the edge, slowing, a bilingual "turn back" hint). No "road closed" barriers for now.
2. Beyond the ring: C, a fog wall that thickens past the edge (chosen over the coder's recommended flat ground).
3. Building heights: both. The map teammate improves the guesses now (OSM height/levels tags, hand-set landmarks, taller apartment areas). GlobalBuildingAtlas is tested too (hosts allowed in the environment, or the owner downloads by hand).
4. Pushing: the lead pushes to main whenever it judges the work ready, without waiting for the owner's OK. Ask first only when a push really needs the owner's say. Teammates still never push.
5. House look: the owner wants it as close to the real Even Yehuda as possible and asked for the lead's recommendation before choosing CC0 models (open).
6. Trees: many are in wrong places, many on roads, and recognisable trees are not in their real spots. Diagnose and fix.
7. M3 driving starts only after the owner is happy with the map.
8. 2015 aerial photos: not now.
9. Overture places: yes, add them to shop signs (every one protected from targeting). Later the signs should be replaced by the real signs.
10. Bus feed, weather, parcels: later, not this version.
11. OSM fill for the 3 terrain-only ring tiles: lead's call (yes).
12. Coder's data requests (land-use colour per tile for the far ground, more ring trees): lead's call (yes; ring trees after the tree fix).
13. Survey of Israel requests: later.
14. Allow in the environment: data.gov.il, www.gov.il, www.govmap.gov.il, api.govmap.gov.il and alonvdev.github.io.
15. GovMap API key: the owner pastes the caching terms when it arrives.
16. Real-phone frame rates: not now.
17. Device checklist: the owner will do it later.
18. The extra branch is gone.
19. Optimizer: yes, after the new map is live.
20. Coder fixes the ?debug box overlapping buttons on phones.

## 2026-12-14: Buildings as close to real as possible
- House look (question 5): the owner wants every building as close to the real one as possible: the exact shape, in order of how much information exists, made to look like the building from photos and facts (photos describe the building; they are not pasted on as textures). Free CC0 models for props, CC0 textures for materials. Draft work plan: docs/plans/buildings.md (open questions at its end).
- Player height: an average 1.76 m. The owner says buildings look about player height; the coder checks why (data median building height is 7.2 m, capsule 1.8 m).

## 2026-12-14: Building plan questions answered
1. Photo sources: allow everything open, including Mapillary (reverses the first source decision) and KartaView, for describing buildings only. Google Street View and GovMap stay out by their terms.
2. New agent **surveyor** (sonnet): reads photos and facts and writes each building's spec, in priority order. Definition .claude/agents/surveyor.md, role prompt in prompts.md. It owns data/specs/; data/buildings/ stays the map teammate's. Photos go to data/raw/ (not committed, never shipped).
3. Owner photo walk: later, not now.
4. Pilot street: the council street at the start point.

## 2026-12-14: Trees, heights, next building steps
- Trees: A + B. A now: the map teammate moves trunks off roads and sidewalks to the roadside; the coder stops placeholder trees where real tree data exists and draws trees at their data radius. B once the owner uploads the canopy ZIP to a GitHub release on the repo: re-split the canopy by crown shape (varied size and spacing, real rows), and re-extract ring trees. Later, the owner's photos of well-known trees for hand pinning.
- Heights: use GlobalBuildingAtlas, but only in a way that stays realistic (e.g. as a relative signal combined with rules and landmarks, never lowering obvious apartment blocks), and look for more height sources.
- Building plan steps approved to start: photo-source search (researcher), spec format and priority list and better defaults (map, with the coder for the format), textures and props (assets).
- Lead's call: the 5 Overture businesses dropped by the person-name filter (Spaces Innovate, Ylang Ylang, HaMitcham, Taltalim, Baba Even) go back in; "Dany Hason" stays out.

## 2026-12-14: Mapillary not used
- The owner checked: Mapillary has no imagery inside Even Yehuda, only on Route 4 and Route 553 outside the town. No Mapillary token is needed; the photo work skips Mapillary unless a better road source is missing later.

## 2026-12-14: Camera, textures, roof defaults
- Camera: A + B. A (camera 8-9 m back and a little lower) becomes a setting, Camera distance: Near (5 m, the old view) / Far (8-9 m); lead's call: Far is the default. B: a first-person view joins the Z camera cycle.
- Textures: the 7 CC0 textures in docs/plans/assets-proposal.md are approved. The assets teammate adds them to public/models/ with a draft manifest.
- Roof shares and the cream/white palette: approved for now; the owner will correct them later if anything looks wrong.

## 2026-12-14: Questions only through the question form
- The owner: questions to the owner go through AskUserQuestion (the question form), never as questions in plain text; plain-text lists make the owner lose track. Restored in prompts.md (dropped by mistake in today's rewrite) and added to CLAUDE.md and docs/handoff.md.

## 2026-12-14: Building generator plan; English shop names
- The coder writes the building generator plan (confirm the spec format, build each house from its spec with the 7 textures, pilot on the council street). The owner approves the plan before any building.
- The map teammate looks up English names for the 92 Hebrew-only Overture shops (request 8); signs without one stay in Hebrew.

## 2026-12-14 (night): Exact shapes, Google Images, geographer
- The owner repeated: every building should get its exact real-world shape. The generator plan must support any footprint and parts.
- The owner asked to add Google Images as a photo source, and to find, date and locate photos of landmarks, places and houses. Lead's handling while the owner sleeps: the standing rule (no downloading against a site's terms, no getting around blocks) still applies, and Google's terms forbid scraping Google Images. So Google Images is used only through Google's official image-search API (or a comparable official API) with a key the owner creates; a researcher checks which official APIs exist, their free quota and terms tonight, and writes the owner's steps.
- New agent **geographer** (sonnet), at the owner's suggestion: finds photos from allowed sources, dates them, pins each to the building and viewpoint, and keeps a photo catalogue in data/photos/catalogue.json for the surveyor. Definition .claude/agents/geographer.md, prompt in prompts.md. Buildings only: no people, faces, plates, residents' names or who lives where; no private social-media posts.
- Tonight: the geographer starts on Commons and KartaView (already allowed).

## 2026-12-14 (night): Building generator approved
- The coder's plan (docs/plans/generator.md) is approved, with: D1 clearly visible textures (not the recommended subtle); D2 windows drawn in the shader on mid-distance buildings; D3 approximate plot outlines made by the map teammate for garden walls, fences and gates; D4 rule-made details on unsurveyed buildings, marked as guesses.
- Order: map (schema changes, street_edge, compact spec merge, plot outlines) and assets (one texture size in 256/512 sets, light neutral plaster/concrete, white flat layer, layers in the manifest keyed by the schema enums) prepare; the coder builds the generator and the council-street pilot; the owner judges the pilot before town-wide rollout.
- Image search (docs/research/image-search-apis.md): Google's Custom Search API is closed to new customers and ends 2027-01-01; no free official Google Images route exists. Lead's call under the owner's "allow everything": use Openverse and Flickr (official APIs) besides Commons and KartaView.

## 2026-12-14 (night): Realistic look; questions wait until 8:00
- The owner: the game is not low-poly; the look is realistic / semi-realistic. CLAUDE.md and prompts.md updated (the owner's own CLAUDE.md edit was not on GitHub; the lead applied the same change). The generator plan's "keep the low-poly look" is replaced: aim for semi-realistic buildings and materials within the performance targets. Earlier choices (visible textures, shader windows, plot outlines, rule details) stand.
- The owner is asleep: no questions until 8:00 (Israel time) on 2026-12-15. Teammates finish everything that doesn't need an answer, write their questions in their report, and stop. The lead asks all questions at 8:00 through the question form.

## 2026-12-15 (8:00): Pilot approved, realistic trees, phones, photo hosts
- Pilot approved: the building generator becomes the default for everyone.
- Trees: get realistic CC0 tree models (assets teammate proposes 2-3 species with simpler far versions; the coder swaps them in).
- Phones (Low graphics): everything on, near-player details included, accepting a lower frame rate (the coder's recommendation was to keep them off).
- Photo hosts allowed: thumb.wikimedia.org, storage7.openstreetcam.org, storage13.openstreetcam.org, cdn.kartaview.org. The geographer confirms photos by looking at them; the surveyor then describes the pilot landmarks.

## 2026-12-15: Trees and player figure
- Trees: the owner wants more realistic tree models found (not stylised packs, not building our own yet). The assets teammate searches wider free sources (licences are not a blocker for this private game, but terms and logins are respected; each source logged and credited), for the common Even Yehuda species with sensible triangle counts.
- Player figure: Quaternius "Universal Base Characters" (CC0, semi-realistic, rigged). The owner downloads the pack by hand (the site blocks scripts) and attaches it to a GitHub release.

## 2026-12-15: Realistic everything, by generators
- The owner: make everything else realistic too (roads, ground, sidewalks and the rest), using scripts/generators that work town-wide from the data and rules, not hand work per place. The coder writes a plan (generators for roads and markings, sidewalks and curbs, ground cover, street furniture, lighting and sky), with what the map and assets teammates must provide; the owner approves it before building.

## 2026-12-15: Trees go ahead
- The owner approved the 5 Sketchfab trees (ficus, washingtonia palm, Canary date palm, olive, cypress; CC BY, credited "Model" by Author), with simpler far versions; then the assets teammate tests bigger alternatives for jacaranda, citrus and pine.

## 2026-12-15: Realistic world plan approved
- docs/plans/world.md approved (S1-S9).
- O1 Crossings: the owner wants them based on the available pictures (KartaView, GovMap, Google Earth, everything). GovMap and Google Earth cannot be used to extract or trace data (their terms; decisions 2026-12-13/14), so crossings come from the map data plus what the geographer finds in allowed photos (KartaView, Commons, Openverse); fallback for streets with no photo: see the next entry.
- O2 Time of day: a day-night cycle, with a menu setting (lit street lights and windows at night).
- O3 Ambient occlusion: cheap AO now, real AO as a High option later (lead's call: not asked; the owner can override).
- O4 Phones: grass at lower density within 15 m.
- O5 Street lights: rule positions in the map data, reviewable, reused for driving.
- O1 fallback (owner): crossings confirmed from allowed photos where possible; elsewhere rule-made crossings (signals, main junctions, schools, bus stops), marked as guesses and replaced when the owner's photo walk confirms them.

## 2026-12-15: Contacting the Survey of Israel
- The owner wants to ask the Survey of Israel (MAPI) for permission to use GovMap imagery (reverses "no requests to the Survey" for v1). Draft letter in docs/outreach/mapi-request.md (Hebrew, with an English summary): private non-commercial game, derived information only, credit, asks about newer imagery and any cost (zero budget). Not sent; the owner confirms the address and text first.
- Lead's calls (2026-12-15, small details): the guardrail's ~1k triangles are acceptable (few instances; the coder may replace it with a code-built profile); tree impostors/billboards for far distance are baked by the coder in the browser (headless Chromium can render), since the assets machine has no GL.

## 2026-12-15: GovMap permitted
- The owner received explicit permission from the Survey of Israel to use GovMap, and asked to use it "in a smart way", as the Survey recommended. This supersedes every earlier GovMap restriction (2026-12-13 "GovMap mini-map via the official API", the GovMap parts of 2026-12-14 and the crossings note of 2026-12-15).
- Added a "Permits" section to CLAUDE.md (and its copy in prompts.md) for important permissions; the owner's own CLAUDE.md edit was not on GitHub. Permit record: docs/permits/govmap-survey-of-israel.md (exact scope to be added by the owner). Research docs got a superseded note at the top; docs/plans/buildings.md and docs/handoff.md updated.
- Scope (owner): full: agents may read GovMap aerials and layers by program for Even Yehuda and extract details into the game data. First use: correct the shape and roof of every house and building from GovMap. The map teammate plans it first; the owner approves before the data changes.
- GovMap load rule (owner, from the Survey): the site is fragile; never send many requests at once. One request at a time, at least 1-2 s apart, stop on errors or slow answers, fetch once and cache, big jobs in small batches. Added to CLAUDE.md Permits, prompts.md and the permit record.
- Aerials (owner): permission covers everything, screenshots included; find a full-quality way. Method: the GovMap viewer in a headless browser, saving the aerial tiles it loads at full resolution, every request throttled one at a time (1.5-2 s), cached once in data/raw/govmap/. Pilot on the council street first, then the play area in small batches. API token for vector layers: not issued yet.
- Lead's calls (GovMap aerials): use the newest orthophoto, 2026 (orto2026me, zoom 20, ~0.13 m/px), falling back to 2025 where 2026 is incomplete; fetch tiles directly by their URL (one request per tile, lighter on GovMap than driving the viewer), queued one at a time ≥1.5 s apart, cached, stop on errors. basemaps.govmap.gov.il allowed. Zoom 20 only on tiles with buildings, zoom 19 elsewhere.
- GovMap pilot done (council street, 2026 orthophoto, ~600 requests in 37 min, no errors; tiles only load inside the viewer, so it is driven slowly in a headless browser). The owner said "not now" to the full play-area capture (~9-10k requests): keep only the pilot area for now; ask again later.
- Lead's call: the GovMap pilot showed the old centre's roofs are mostly flat (50 of 90; 37 of the 67 rule "hipped" are flat). The rule's pitched share for the old centre drops from 85% to about 45% to match, until a full capture replaces the rule.

## 2026-12-16: Our own models; Street View; council street first
- The owner: the Sketchfab and other model-site models (trees, props) don't fit in; every model should be made by us. New agent **modeler** (opus; lead's choice, since modelling by script is hard code) builds trees, street furniture, props and the player figure by script, matched to the real town from GovMap aerials, photos and facts. Definition .claude/agents/modeler.md, prompt in prompts.md. CC0 textures (ambientCG, Poly Haven) stay as materials.
- Google Street View: asked for by the owner; not used. Google's terms forbid scraping, caching and content derived from Street View, and its API needs a billing account (zero-spending rule). GovMap (permitted), KartaView, Commons and the owner's photo walk cover the same ground.
- Work order: finish everything on the council street first (buildings, models, street), then the rest of the map by the priority list.
- Old models: remove the Sketchfab and other model-site models (trees, props) now, before replacements (the game falls back to the simple code-built trees and the code-built props until the modeler's models arrive). Credits and sources rows for removed models are marked "not shipped".
- The modeler makes, council street first: trees, street furniture, landmark details. The player figure is not in this list (the Quaternius plan stays for now).

## 2026-12-16: Street View again; shop signs; real scale; analyzer
- The owner asked again for Google Street View and other street-view services. Still not used: Google's (and Apple Look Around's) terms forbid scraping, caching and derived content, and Google's API needs billing (zero spending). Allowed street-level sources: KartaView, Commons, the owner's photos; plus the GovMap aerials (permitted). The way to change this is written permission from Google, as with GovMap.
- Shop signs: remove them for good (the Overture/OSM shop sign boards). Street-name poles stay. Protected ids stay for targeting rules.
- Real scale: match the player, buildings, trees, ground and the whole world to the real human-to-building ratio, measured from people and cars in photos and from the aerials; also heights. Council street first.
- New agent **analyzer** (sonnet; owner's suggestion, lead's decision to create it): measures heights, floor heights and scale from GovMap aerials (shadows, cars, widths) paired with street-level photos; writes data/measurements/. Definition .claude/agents/analyzer.md, prompt in prompts.md.

## 2026-12-16: Modeler plan answers
- The modeler's plan (docs/plans/models.md): ON HOLD by the owner; no models are built until the owner says go.
- Answers kept for when it starts: near trees ~6k triangles; street lights green curved (gooseneck) in the old centre and residential streets, galvanised poles on main roads; council flags: download real flag images from the best source (no recreation), e.g. the Israeli flag and the council's flag from Wikimedia Commons, logged and credited.
- Lead's calls (not asked): 2 variants each for ficus and olive, one for other species; wooden electricity poles and overhead wires later (step 5 of the plan).

## 2026-12-16: Fix building heights
- The owner chose to fix building heights next (not performance yet). Use the analyzer's measurements (data/measurements/): measured landmark heights where the uncertainty is about ±1 m or better (src measured); lower the height rules town-wide so two-storey houses and public buildings land at about 6.5-7 m and floors at ~3.0-3.2 m (buildings were 10-25% too tall); shadow heights only as a hint. Street widths (parking bays, sidewalks) wait.
- Carasso center (w1083211444, "המרכז של קרסו אבן יהודה", council street): the owner chose the aerial shadow measurement: about 15 m, 5 floors (height_src measured, ±1.5 m), locked like the other measured landmarks.

## 2026-12-16: Street widths now, performance at 7:00
- The owner: fix street widths now (parking bays/lanes and real sidewalk widths, from the analyzer's aerial measurements on the council street and rules elsewhere). Performance next: the lead cannot see remaining usage, so the performance fixes are scheduled to start at 7:00 (Israel time) on 2026-12-17, as the owner asked.

## 2026-12-17: GovMap API token
- The owner received the GovMap API token. It goes in a GitHub Actions secret GOVMAP_TOKEN (never in chat or in the repo); the build passes it to the site. Domains: to be confirmed by the owner.
- Use (lead's call, the owner left it to the lead): first the official layers for data: building outlines and any buildings layer with floors or heights, plus plots, read through a small hidden page on the live site in a headless browser; then the live GovMap aerial as the mini-map / big-map background.
- The owner: the official API doesn't need the slow pacing (added to CLAUDE.md Permits as an exception); still cache and fetch nothing twice. The pacing rule stays for the viewer and tiles.
- Owner (2026-12-17): slow down. The coder finishes performance fix 5 (draw calls), then the team stops. GovMap API work, fix 6 (tile download) and other big work wait until the owner says go; the token comes later.
- GovMap API token saved by the owner as the GitHub Actions secret GOVMAP_TOKEN (2026-12-17). Approved domains: alonvdev.github.io and grandevenyehuda.test.

## 2026-12-17: Graphify
- The owner installed Graphify on the repo (indexed: AlonVDev/GrandEvenYehuda). Every agent uses the Graphify tools for code questions (definitions, callers, impact, tests, how something works) before reading or grepping files, to save tokens. Added to every agent file in .claude/agents/ and their copies in prompts.md.

## 2026-12-19: Next work
- The owner: GovMap API work first (coder wires the GOVMAP_TOKEN secret into the build and a small hidden page on the live site; map teammate reads GovMap's building outlines, floors/heights and plots town-wide through it), then the modeler hold is lifted for the council street (own trees, bus shelter, benches, bins, landmark details, with the answers kept in the 2026-12-16 entry).
- GovMap API results (2026-12-19): no buildings/floors/heights layer for Even Yehuda; real cadastral parcels (parcel_all) and planning plots (retzefmigrashim) are available via identifyByXYAndLayer. The owner approved fetching parcels for the whole town (~2,700 cached API calls) and replacing our approximate plots with the real parcels for garden walls, fences and gates (edges tagged street/side/back by the same rule; gates on the street edge). The coder fixes the dev-page wrapper (token argument, `geometry`/`fields` params, prototype methods).
- Real parcels live (5d3ff3a, 40c2246). Modeler hold lifted (owner's order of 2026-12-19): council street first, with the kept answers (trees ~6k triangles, green gooseneck lights in the old centre and residential streets, galvanised on main roads, real flag images downloaded, 2 variants for ficus and olive, electricity poles later).

## 2026-12-21: Rest of the town
- The owner: the council street is done, go on with the rest of the town by the priority list. First the modeler's step 5 (docs/plans/models.md): fix the olive crown and Washingtonia fronds, more species, sports and playground props, fences.
- State before starting: 2,690 of 2,755 roofs and 2,671 heights are still rule guesses; 9 buildings have a spec. The full GovMap aerial capture is what would replace the roof guesses, so the owner is asked about it again.
- Power poles and overhead wires: yes, placed by rule along older residential streets, marked as guesses.
- Aerial route, checked by the lead (2026-12-21, two page loads): GovMap's official API also shows the aerial. On the dev page, gm.call('setBackground', 1) and gm.call('zoomToXY', {x, y, level: 10}) loaded orto2025me_update tiles with HTTP 200, so the public viewer isn't needed. Not checked: zoom 20 (level 10 gave zoom 17), and how to select orto2026me, which the pilot used. The tiles come from the same server (basemaps.govmap.gov.il) either way. The capture itself still waits for the owner.
- Full aerial capture approved (owner, 2026-12-21): through the official API, gentle pace: one tile at a time, at least 1.5 s apart, at most about 1,500 requests a day, main streets first, stop on any error or slow answer, nothing fetched twice. After each daily batch the roof step runs and its derived data is committed, so progress survives if the machine's cache is lost.
- Night of 2026-12-21/22 (owner): keep working until the usage limit stops the team; the lead resumes stopped agents at check-ins. No questions to the owner before morning.
- Bug found by the lead (2026-12-21), live since the parcels went in on 12-19: 24 of 82 bus stops, 431 of 2,109 street lights and 33 of 139 bollards lie inside a plot, so garden walls cut them off from the street. Lead's call: a garden wall never stands on the sidewalk; plots are cut back to the outer sidewalk edge, and the real parcel line is kept everywhere else.

## 2026-12-22: Night results
- Live (e660b6f): roofs for 1,039 buildings read from the 2026 aerial (603 had the wrong shape before); own trees, props, power poles, playgrounds; garden walls behind the sidewalk. Smoke 34/34 (a first run timed out while the machine was overloaded).
- Outline offsets (analyzer, data/measurements/outline-offsets.json; it was stopped by the weekly limit before writing its report): the aerial agrees with the GovMap parcels to about 0.25-0.35 m, so the aerial is right and our OSM outlines are off: median 2.3 m, 90th percentile 4.8 m on the 452 confident fits. Moving them to the fit halves the building area lying outside its parcel (0.93% to 0.47%), an independent confirmation. One shared shift only brings the median to 1.9 m, a neighbourhood shift to 1.5 m. Not applied: the owner decides. Roads and sidewalks also come from OSM and must be checked the same way first.
- The owner: move the building outlines to where the aerial shows them, but check roads and sidewalks the same way first and move everything together. Lead's order: measure the roads after the last aerial batch (2026-12-23, when the whole town has imagery), then bring the owner one plan covering buildings, roads, sidewalks, trees and everything placed along them.
- Jacaranda: keep the purple bloom all year.
- Bug (lead's miss): the aerial step wrote roof "gable" while the game and the schema use "gabled", so 184 gabled roofs draw flat in e660b6f. Being fixed, with a pipeline check on allowed roof words.

- 2026-12-22, the owner: continue the aerial captures; all agents use the latest models. The agent files already name `opus` and `sonnet` without a version, which follow the newest release (checked: the last runs used the newest ones), so nothing had to change. Don't pin a version there.
- 2026-12-22 evening, the owner (usage was reset; use it fully before 2026-12-23 17:00): the focus is THIS game: positions, roofs, trees, phone speed. No driving test yet, driving stays on hold. Moving buildings and roads to their real positions: go ahead and push without asking again, if every test and picture check passes. GovMap runs: now, 22:30, 02:30, 07:30, 12:30; the lead keeps the cap of about 1,500 requests a day.
- 2026-12-22 evening, surveyor's corrections (checked by the lead on the aerial, except the guard house, which is ±1 m until its tile arrives): the old photo pins had put landmarks on wrong buildings. Beit Yechiel hall is the south-west half of w1083704041 (the museum is the other half), not w1083704043. The guard house is a missing building about 15 m east of w1087141032 (now w9000000001). The Dongi well house is also missing (w9000000002). 37 public buildings have specs; heights from shadows are guesses (±1.5 m). All of it goes in with the map correction: insert `added/outlines.json` before apply_photo_facts.py, spec rings are already aerial-true and must not be shifted again, update landmark placements, school height rule for w805237689 and w1242495364, `aerial` as a source in the schema and merge_specs.
- Lead's call: observed crossings (data/observed/) replace the rule-made ones wherever a road was read; a rule-made crossing stays only on unread roads, still marked as a guess.
- Refinement (lead, from the trees agent's own re-check): remove a rule-made crossing only on roads marked "read, none here" in data/observed/streets_crossings.json, or where an observed one replaces it. Trees: `eye` positions are used to move and add trees; a game tree is never deleted only because no eye tree is near it (the re-check found many missed), except on roads, buildings and pools.
- Map correction started (2026-12-22 evening). Lead's decisions under the owner's approval: unmeasured roads move with their area, marked as guesses; the original geometry is kept as the base and moves are recomputed from it, so later aerial tiles can refine it; first release when all checks pass, refined after Wednesday's last tiles.
- 2026-12-22 23:10: the map correction went live (86a6cc2) after 34/34 browser checks, 84 tests, the walk check and pictures. Last version before it: 8b49276 (go back to that if needed). Known faults for the next round: data/observed/faults.json (surveyor is writing it). Next refinement: after Wednesday's last aerial run, `align_all.sh` then `build_all.sh`.
- 2026-12-23: the lead approved removing five more outlines after looking at each on the 2026 aerial: w1087158281 (yard with cars), w1083689771 (weeds), w1083513467 (drained pool), w1083438515 (garden), w1083466544 (wooded garden drawn as one 1,811 m² house). Round 2 (73 added, 46 redrawn, 9 removed) live since 00:33 as a435954. All removals can be undone from data/base/.
