# Free sources to make the map look more like the real Even Yehuda

> **Update 2026-12-15:** the owner received explicit permission from the Survey of Israel to use GovMap for this game (CLAUDE.md, "Permits"; docs/permits/). Statements below that GovMap cannot be used are superseded.

Date: 2026-12-13. Researcher. Raw downloads are in `/tmp/claude-0/s/215484088611/scratchpad/research/` (not in the repo). No Google Maps/Earth/Street View or GovMap data was used.

## Environment limits (affects what could be tested)
This session's network allowed AWS S3 buckets (Overture, Meta/WRI, ESA WorldCover, Copernicus DEM) and GitHub raw files. It blocked data.gov.il, HuggingFace, mediaTUM, source.coop, data.bris.ac.uk, Overpass and gov.il. I did not work around any block. Sources behind blocked hosts are marked "not tested" and need the owner to download in a browser (or the host to be allowed).

## Ranked table (realism gained per effort)

| # | Source | Gives | Licence | Date | Even Yehuda coverage | Effort | Verdict |
|---|---|---|---|---|---|---|---|
| 1 | CC0 3D models and textures: Kenney City Kit (Suburban), Quaternius packs, Poly Haven / ambientCG textures | Houses, fences, trees, driveways, wall/roof/ground textures; biggest visual jump | CC0 (Kenney confirmed on its itch.io page; others to confirm per pack) | n/a | n/a (generic) | Low-medium: import glTF, map our `type`/`roof` to a model or texture | DO. Not downloaded (no building data to test; coder/design call). |
| 2 | Survey of Israel 2015 orthophoto, 2 m (data.gov.il, sheets Netanya / Kfar Saba) | Per-building roof colour (red tile vs white/grey), ground colour, field/greenhouse colours | data.gov.il portal terms (derived works allowed, credit) | 2015 | Netanya sheet likely partial, Kfar Saba maybe needed | Medium: browser download, sample median colour inside each footprint | DO if owner downloads. Not tested (host blocked). 2015 is old, 2 m is coarse; colours only, no tracing of shapes. |
| 3 | GlobalBuildingAtlas LoD1 (TUM): footprints with estimated heights, 3x3 m | Height for every building (replaces `guess`) | Split: ODbL polygons, CC BY-NC 4.0 LoD1/height maps. Fine for a private game; credit TUM | built from 2018-2019 imagery | Global; Israel presence unverified | Medium: browser download of the few tiles over Israel, join to our footprints by overlap | DO, test first. Paper reports height RMSE 1.5 to 8.9 m, so floors will be approximate but better than a flat rule. Not tested (huggingface/mediaTUM blocked). |
| 4 | Overture Maps Places (Meta, Microsoft, Foursquare names) | 426 places inside the town vs our 162 named POIs; categories | CDLA-Permissive / CC BY 4.0 per source (check at use) | release 2026-11-18.0 | Tested, see below | Low: one filtered query, already a script | MAYBE. Many are small private businesses named after people (e.g. insurance agent); fine for signs by owner's earlier decision, but they must be kept out of crime targeting. |
| 5 | Overture / Microsoft ML building footprints (extra buildings OSM lacks) | 143 extra small structures inside the town | ODbL (Microsoft ML Buildings) | release 2026-11-18.0 | Tested | Low | MAYBE. Median 40 m2 (sheds, greenhouses, extensions); only 43 over 100 m2. Small gain. |
| 6 | ESA WorldCover 2021, 10 m | Ground colour and grass/crop/bare zones; checks OSM farmland | CC BY 4.0 | 2021 | Full | Low | MAYBE, only if the ground stays flat colour. Tested below. |
| 7 | Copernicus GLO-30 (already used), FABDEM (buildings/trees removed), NASADEM, ALOS | Terrain | GLO-30 free; FABDEM CC BY-NC-SA (private OK; hosting blocked here); NASADEM/ALOS need a login | 2011-2015 | Full | n/a | KEEP GLO-30. No free open DEM better than 30 m found for Israel. Terrain is a small realism lever (see test). |
| 8 | Meta/WRI 1 m canopy height | Tree heights | CC BY 4.0 | 2019 (acq. date in tile metadata) | Tested | n/a | REJECT: finds almost no town trees. |
| 9 | Overture buildings height / floors / roof / facade / address fields | Attributes | n/a | n/a | Tested | n/a | REJECT: all empty here. |
| 10 | Overture addresses | House numbers | n/a | n/a | Tested | n/a | REJECT: 0 rows for the whole of Israel. |
| 11 | gov.il "street tree database" (מאגר אילנות רחוב): species with crown size and height classes | Species-to-size table for the tree look | unknown | unknown | Not an inventory as far as the search snippet shows | Low | NOT TESTED (www.gov.il not reachable). Possible species table only. |
| 12 | Survey of Israel parcels (modern cadastre) | Plot lines, garden/fence shapes | portal terms | daily | Full | Medium | Already in `govmap-open-layers.md`; no new test. |

Not pursued: Google Open Buildings 2.5D (Google Research product derived from Google imagery; the project rule is no Google Maps/Earth data, so I excluded it rather than decide; see open questions), Mapillary/Overture-as-image sources (owner decision: not used), Esri/Bing imagery (terms), GovMap (terms), Sentinel-2 true colour (10 m, no new detail beyond WorldCover).

## Per-category answers
- Building heights, floors: nothing open and tested. OSM has 14 heights and 22 `levels` in our 3341 buildings (0.4%, 0.7%). Best bet is GlobalBuildingAtlas (#3), untested.
- Roof shapes: no open source. OSM roof tags are near-empty (Overture also 0). Rule-based guess stays; an orthophoto (#2) can only give colour and, roughly, flat vs pitched (roof brightness/texture), not exact shapes.
- Roof / facade colours: roof colour from the 2015 orthophoto (#2). Facade colour: nothing open; keep the palette rule plus the owner's own photos.
- House numbers, addresses: nothing open. Overture addresses are empty for Israel; the Population Authority street list has names but no numbers or geometry.
- Trees: see "Trees" below.
- Terrain: see test. Keep GLO-30.
- Ground / landcover: WorldCover (#6) or the 2015 orthophoto (#2); OSM already has 8 area kinds.
- Models and textures: #1.

## Sample tests (Even Yehuda)

### Overture Maps (release 2026-11-18.0), box 34.872-34.888 E, 32.262-32.274 N (about 1.5 x 1.3 km around the centre), 1147 buildings, 190 KB
- Sources: 961 from OpenStreetMap, 186 from Microsoft ML Buildings. Every OSM-sourced footprint matched one of ours (>50% overlap): same data as we already use.
- Attributes: height 0, num_floors 0, roof_shape 0, roof_color 0, facade_color 0, materials 0. `class` filled for 5 buildings only. No gain for realism.
- Microsoft-only footprints: 186 in the box; 143 inside the whole town (all tiles scanned); median area 40 m2; 43 over 100 m2. Likely sheds, greenhouses and extensions.
- Addresses: 0 rows in a 6 x 6 km box, and 0 rows with country IL anywhere in the release.
- Places (6 x 6 km box): 1936 rows (1872 Meta, 30 Microsoft, 24 AllThePlaces, 9 Foursquare, 2 Uberall); 426 inside the town, 116 with confidence over 0.7, 91 within 30 m of one of our 162 named OSM POIs, so roughly 335 businesses we do not have. Top categories: real estate, professional services, restaurants, beauty, food shops. Names are Hebrew/English.
- Land cover (ESA WorldCover derived): 410 polygons, no more detail than WorldCover itself.

### Meta/WRI 1 m canopy height, tile 122112223 (90 MB, over the 50 MB guideline; raw file deleted afterwards, a 2600 x 2600 crop is kept), acquisition date 2019-09-06
- Pixel 1.19 m in Web Mercator (about 1.0 m on the ground). Values are whole metres.
- Over the whole 78 km tile only 1.75% of pixels are non-zero; in the 2.6 km crop around the town centre only 0.3% (about 20,000 of 6.76 million pixels).
- Compared with our Survey of Israel canopy trees in tile (0,0): ours cover 8.3% of the tile (194 trees); the CHM shows >=2 m canopy on 0.04%. Of the 28 CHM pixels, 17 fall inside our canopy (so positions are aligned, the CHM simply misses almost everything). Max height in tile 3 m.
- Conclusion: unusable for Even Yehuda trees. It does not help judge whether our trees are accurate either.

### ESA WorldCover 2021 v200 tile N30E033 (50 MB), sampled every 20 m inside the town (20,363 points)
- Classes: built 36%, crop 28%, grass 17%, tree 16%, bare 3%, shrub 0.4%.
- On our building footprints: 84% classed built, 9% tree, 3% grass, 2% bare, 2% crop (10 m pixels, so edge mixing is expected).
- Inside OSM `farmland` polygons: only 48% crop, 20% tree, 26% grass, 3% built. So OSM farmland polygons are a loose guide to what is really there; WorldCover could correct ground colour (fields vs grass vs orchard) but only at 10 m.

### Copernicus GLO-30 (N32E034, 6 MB, already our terrain source), town box
- Our current town terrain: 3.1 to 65.0 m; median relief inside one 256 m tile 13 m, max 29 m.
- It is a surface model (DSM): cell minus 5x5 median has std 1.1 m, 5th to 95th percentile -1.5 to +2.0 m, 1.9% of cells differ by more than 3 m. So buildings and trees leave small bumps (about 1-2 m) at 30 m spacing; visible but not dramatic. A terrain-only (DTM) product such as FABDEM would flatten these, but it is the same 30 m grid. Real gain would need LiDAR, which I did not find as open data for Israel.

### Not tested (blocked hosts)
GlobalBuildingAtlas, FABDEM, 2015 orthophoto, gov.il street-tree database, Survey of Israel cadastre. See "Next steps" for what the owner can download in a browser.

## Trees
- We already use the Survey of Israel canopy polygons (2021 aerials). The owner said trees "aren't accurate". I could not download or inspect the polygons here (data.gov.il blocked), so I cannot say whether the problem is the data or our crown-splitting rule (`n = max(1, round(A / (pi * 3.5^2)))` trees per polygon, placed by rule).
- The Meta CHM cannot replace or check them (tested).
- Ideas, cheapest first: (a) review the splitting/placement rule on a screenshot of our own tiles beside the owner's memory; (b) render large merged polygons as one irregular canopy blob rather than N round trees; (c) species look from a small table by size class (the gov.il street-tree database, if it opens, lists crown and height classes) plus OSM `species`/`genus` tags where present. Species is otherwise not available openly.

## Recommended next steps
1. Owner downloads, in a browser, (a) GlobalBuildingAtlas LoD1/height tiles covering 32.2-32.3 N, 34.85-34.91 E and (b) the 2015 orthophoto sheet(s) covering Even Yehuda, into `data/raw/`. I then run the height comparison and the per-building roof-colour sampling on a small area (about 1 hour each).
2. Coder/design: pick one CC0 pack (Kenney Suburban first) and test a house model on the town centre. This is the largest visible change per hour.
3. Map: add Overture places and Microsoft-only footprints behind a flag, only if the owner wants more shops/sheds; keep every named place out of crime targeting.
4. Keep Copernicus GLO-30. Do not spend time on terrain.
5. Trees: review the crown-split rule first (see Trees) before getting new data.

## Open questions for the owner
1. Download the GlobalBuildingAtlas tiles and the 2015 orthophoto in a browser (the sandbox cannot reach those hosts), or allow the hosts for this session?
2. Is Google Open Buildings (Google Research, CC BY 4.0, heights at 4 m) acceptable under the "no Google Maps/Earth/Street View" rule? I left it out.
3. Which look do you want for houses: a few CC0 model types matched by our guessed `type`/`roof`, or keep primitives? (Design choice, not decided.)
4. Is the Overture/Meta place list (about 335 more businesses, some named after people) wanted for signs?
5. What exactly looks wrong with the trees (too many, wrong places, wrong size, too regular)?

## Decisions I made (owner asleep, no questions allowed)
- Treated blocked hosts as blocked; did not try workarounds. Marked those sources untested rather than guessing.
- Excluded Google Open Buildings and Mapillary from testing (rule wording and an earlier decision).
- Used Overture via anonymous S3 reads with pyarrow in a venv in the scratchpad; kept only small cropped outputs. The Meta tile was 90 MB (limit was about 50 MB) because tiles cannot be split; I deleted it after cropping.
- Ranked on realism per effort with the untested items ranked by expected gain, not proven gain.
- Did not edit data/ or src/, did not commit.

## Pending for docs/sources.md
| Source | Link | License | Date | Required credit | Used for |
|---|---|---|---|---|---|
| Overture Maps Foundation, release 2026-11-18.0 (buildings, places, addresses, base land_cover; tested only) | https://docs.overturemaps.org ; s3://overturemaps-us-west-2/release/2026-11-18.0/ | per theme: buildings ODbL (OSM, Microsoft ML Buildings); places CDLA-Permissive 2.0 / per source; base CC BY 4.0 per source (verify before use) | release 2026-11-18.0, fetched 2026-12-13 | "(c) Overture Maps Foundation" plus OSM and Microsoft credits if used | research sample only, nothing shipped |
| Meta and WRI High Resolution Canopy Height Maps, tile 122112223 | https://registry.opendata.aws/dataforgood-fb-forests/ | CC BY 4.0 | acquisition 2019-09-06 | Meta and World Resources Institute | research test only, rejected |
| ESA WorldCover 2021 v200, tile N30E033 | https://esa-worldcover.org | CC BY 4.0 | 2021 | "(c) ESA WorldCover project / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium" | research sample only |
| Copernicus DEM GLO-30, tile N32E034 (re-read for roughness test) | https://registry.opendata.aws/copernicus-dem/ | Copernicus free, full and open | 2011-2015 | already logged | roughness test only |
