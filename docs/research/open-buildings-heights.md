# Google Open Buildings heights for Even Yehuda

Date: 2026-12-14. Researcher. Scratch files (manifests, 6 MB) are in `/tmp/claude-0/s/628374549565/scratchpad/research-gob/`; no data was written to `data/` or `src/`. No login was used.

## Answer: no. Open Buildings has no data for Even Yehuda

I could list and read the public Google Cloud Storage buckets (storage.googleapis.com is allowed here), so the comparison was ready to run. But the data itself does not cover the town, so there is nothing to compare against our `height_src: guess` values.

### Open Buildings 2.5D Temporal (heights, 4 m, 2016-2023)
- Bucket: `gs://open-buildings-temporal-data/v1/` (public, listable with `gsutil ls` or the JSON API, no login). It holds `geotiffs/` and `manifests/`. Bands: `building_fractional_count`, `building_height`, `building_presence`; tiles are 25000 x 25000 px at 0.5 m grid (12.5 km squares, 4 m native resolution resampled); one manifest per S2 token, UTM zone and year (2016-2023, 30 June).
- Even Yehuda is in UTM zone 36N (EPSG:32636). Only two 2023 manifests exist for that zone: `15_EPSG_32636_2023_06_30.json` (6,035 tiles) and `17_EPSG_32636_2023_06_30.json` (11,437 tiles). I read both and converted every tile's extent to lat/lon.
- Result: no tile intersects our box (32.255-32.29 N, 34.875-34.905 E; UTM 36N about E 676.6-679.4 km, N 3570.2-3574.2 km). For longitudes above 33.3 E the northernmost tile centre is 29.26 N; at 31 E coverage reaches about 32.5 N (Nile delta / Egypt). Nothing at all exists for Israel/Palestine/Jordan/Lebanon at latitude above 29.3 N and longitude 33.8-36.5 E. The 2016 manifests list the same tokens and zones, so earlier years do not help.
- The 2023 manifests name the bucket's Earth Engine asset `projects/mmeka-ee/assets/open-buildings-temporal/...`; Earth Engine needs a login and I did not use it. It cannot add coverage anyway, because the Earth Engine collection is built from these same tiles (UNVERIFIED: I did not open the Earth Engine catalogue page).

### Open Buildings v3 polygons
- Bucket: `gs://open-buildings-data/v3/` (also v1, v2). Polygons are split by S2 cell, in `polygons_s2_level_4_gzip/<token>_buildings.csv.gz` (333 files), `polygons_s2_level_6_gzip_no_header/`, `points_*`, and `polygons_single_csv/` (one huge `all_buildings.csv`). Files for the whole dataset run to hundreds of MB to over 1 GB each.
- Even Yehuda and its whole surroundings (all four corners checked, plus 32.2-32.3 N) sit in S2 level-4 cell `151`. v3 has `14f`, `15b`, `15d` but no `151`; the level-6 listing also has no `151x` file. So there are no v3 polygons here either. v3 polygons carry no heights anyway (only area, confidence, plus code); heights come only from the 2.5D Temporal product.
- The v1 and v2 buckets use the same cell scheme; I did not list them in detail for `151` beyond one wildcard check, which found nothing (v2 only).

### Licence and credit (if it had covered us)
- Open Buildings v3: CC BY 4.0 and ODbL v1.0 (dual) per the dataset's published terms. Temporal: CC BY 4.0. UNVERIFIED: the docs site `sites.research.google` returned 403 from this session's network (blocked, tried once), and the GitHub repo page was also unreachable (403). Check by hand at https://sites.research.google/open-buildings/ (and its "Open Buildings 2.5D Temporal" page).
- Credit would be: "Open Buildings, Google Research, CC BY 4.0". Moot for now.

## What I could still do: our guesses today (context, no external data)
- 2,755 buildings in `data/buildings/b_*.json`: 2,748 `guess`, 7 `osm`. Guessed heights: min 2.7 m, median 6.9 m, max 17.5 m; 10th / 90th percentile 5.8 / 9.3 m; 99th 12.2 m. By type: 2,691 `yes` (median 6.9), 42 `house` (6.5), 15 `school` (8.6), 5 `apartments` (15.6). So the guess is nearly flat: about 2-3 storeys for everything, with little spread. Real apartment blocks and the water tower are the cases where a real source would matter most.
- Even if Open Buildings had covered the town, 4 m pixels (a typical house footprint 80-120 m2 is 5-8 pixels) and Google's own accuracy statements (about 1.5 m error on 4 m resampled heights, UNVERIFIED) would make single houses unreliable; blocks of flats would have been the useful part.

## Options (for the owner to choose)

### Option A: Keep rule-based guesses, improve the rules (recommended now)
- Keep `height_src: guess`. Cheap upgrade with our own data: use OSM `building:levels`/`height` where present (22 + 14 buildings per realism-sources.md), apply sensible heights for known landmarks (council, water tower, schools, apartment blocks) from owner knowledge or Wikimedia photos, and widen the spread slightly by neighbourhood (apartment districts vs villa districts).
- Trade-offs: no new source or licence; ready today; heights stay approximate; still "recognizable" only for landmarks.

### Option B: Switch to GlobalBuildingAtlas LoD1 heights (best real-data candidate)
- Per realism-sources.md #3: 3 x 3 m grid, global, built from 2018-2019 imagery, polygons ODbL, height maps CC BY-NC 4.0 (fine for a private game; credit TUM). Reported RMSE 1.5-8.9 m.
- I made one quick check: huggingface.co and mediatum.ub.tum.de both returned 403 from this session (blocked; not retried). Whether Israel is in the dataset is UNVERIFIED.
- What the owner can do by hand: download the GlobalBuildingAtlas LoD1 / height tiles for 32.2-32.3 N, 34.85-34.91 E in a browser (from the dataset's Hugging Face or mediaTUM page) into `data/raw/`, or ask for those two hosts to be allowed; I then run the same footprint-median comparison (about an hour).
- Trade-offs: real per-building heights and floors, ~3 m detail; needs a manual download or a host change; accuracy limited (small houses noisy, tall towers underestimated); NC licence is fine only while the game stays private.

### Option C: Use Open Buildings only as a fallback elsewhere
- Not possible for this town (no coverage). Listed only to close the question. If the play area ever extends to a region covered by the dataset, the method would be: median of `building_height` over each footprint, keep only where `building_presence` is high, floors = round(height / 3).

## Recommendation
Do A now (small, safe, no dependencies), and let the owner try B's manual download so we can test real heights. Drop Open Buildings: the dataset simply does not include Israel.

## Pending for docs/sources.md
No source was used, so nothing needs to be added now. If Option B goes ahead:

| Source | Link | License | Date | Required credit | Used for |
|---|---|---|---|---|---|
| GlobalBuildingAtlas LoD1 / building heights (TUM) | UNVERIFIED (Hugging Face `zhu-xlab/GlobalBuildingAtlas` and mediaTUM; both blocked here) | polygons ODbL; height maps CC BY-NC 4.0 (UNVERIFIED, from the paper/readme) | imagery 2018-2019 (UNVERIFIED) | TUM Earth Observation / dataset citation | per-building height and floors |

## What was checked and what was not
- Checked: both 2023 UTM 36N manifests (all 17,472 tiles) against our box; the v3 bucket listing for S2 cell `151`; our own height statistics.
- UNVERIFIED: licence text on Google's site (blocked, 403); the Earth Engine catalogue page; GlobalBuildingAtlas contents and coverage of Israel (hosts blocked); Google's stated height accuracy.
- Blocked hosts, each tried once: `sites.research.google`, `github.com/google-research-datasets/open-buildings` (403), `huggingface.co`, `mediatum.ub.tum.de`.

## Addendum 2026-12-14: GlobalBuildingAtlas (GBA) test

Compared against: no comparison was possible (see blocked hosts), so no commit of data/ was used.

### Where it is and what it covers
- Official distribution (found via the mediaTUM record https://mediatum.ub.tum.de/1782307, DOI 10.14459/2025mp1782307, published 2025-09-02, data generated to 2025-04-30; built from PlanetScope imagery with machine learning; paper: Zhu et al., ESSD 17(12), 6647-6668, 2025, doi 10.5194/essd-17-6647-2025; docs https://github.com/zhu-xlab/GlobalBuildingAtlas, which returned 403 from here).
- Three parts, 5 x 5 degree tiles named `e030_n35_e035_n30` (lon 30-35, lat 30-35):
  - GBA.ODbLPolygon, Hugging Face `zhu-xlab/GBA.ODbLPolygon` (ODbL). Tile `africa/e030_n35_e035_n30.geojson`, 975 MB.
  - GBA.Polygon and GBA.LoD1, Hugging Face `zhu-xlab/GBA.LoD1` (CC BY-NC 4.0). Tile `Polygon/africa/e030_n35_e035_n30.geojson` 5.6 GB and `LoD1/africa/e030_n35_e035_n30.json` 1.2 GB (the JSON holds heights and is joined to the polygon file by a script, `produce_lod1.py`). These polygons come from Google Open Buildings, CLSM or the authors' own derivation.
  - GBA.Height (GeoTIFF, ~3 m): mediaTUM only, via rsync or FTP at dataserv.ub.tum.de (login in the record). A representative 8 GB sample exists.
- Even Yehuda (32.27 N, 34.88 E) falls in tile `e030_n35_e035_n30`, so the dataset has a tile for it (the file exists in the repository listing). Whether it has actual building rows and heights in our box is UNVERIFIED: file contents could not be read.
- The tile files are huge (975 MB to 5.6 GB) because the repository is not cropped by area. One tile is far over the "keep downloads small" rule; a crop needs the whole file first, or a tool that streams and filters it.

### Blocked hosts (each tried once, not worked around)
- File downloads (`huggingface.co/.../resolve/...`) redirect to `us.aws.cdn.hf.co`: HTTP 403, blocked. The listing API on huggingface.co and the mediaTUM record page work.
- FTP/rsync `dataserv.ub.tum.de` (GBA.Height): no connection (the proxy passes HTTPS only).
- `tubvsig-so2sat-vm1.srv.mwn.de` (terms of use) and `github.com/zhu-xlab/GlobalBuildingAtlas`: 403.
- To unblock: allow `us.aws.cdn.hf.co` (and ideally `cdn-lfs*.hf.co`, `*.xethub.hf.co`, UNVERIFIED which hosts the other tiles use). By hand, the owner can download the tile in a browser.

### Licence and credit
- Heights and LoD1: CC BY-NC 4.0 (non-commercial; fine for a private game; do not make the game commercial). ODbL polygons: ODbL 1.0. Mixing may create licence effects (their README warns of this). The mediaTUM record states the terms of use at the blocked tubvsig site (UNVERIFIED).
- Credit: "GlobalBuildingAtlas, Zhu et al., TUM, ESSD 2025, CC BY-NC 4.0" plus OpenStreetMap for the ODbL part.

### Options (updated)
- A (still the default now): keep and improve rule-based guesses.
- B1: owner downloads the 1.2 GB LoD1 JSON and the 5.6 GB Polygon geojson in a browser (or the 975 MB ODbL file plus the GBA.Height tiles for Even Yehuda via FTP/rsync), into `data/raw/`; I crop to Even Yehuda and compare (about an hour). Needs ~7 GB of disk once; the crop is a few hundred KB.
- B2: ask for `us.aws.cdn.hf.co` to be allowed so I can stream and crop in this session. Large (1.2 to 5.6 GB) transfer, so it may be slow or time out.
- Recommendation: do A now. If real heights are wanted, B2 is the least effort for the owner; otherwise B1 with only the ODbL file (975 MB) plus the Height tile.

### Pending for docs/sources.md (replaces the earlier row)
| Source | Link | License | Date | Required credit | Used for |
|---|---|---|---|---|---|
| GlobalBuildingAtlas (GBA.Height, GBA.LoD1, GBA.ODbLPolygon) | https://mediatum.ub.tum.de/1782307 ; https://huggingface.co/datasets/zhu-xlab/GBA.LoD1 ; https://huggingface.co/datasets/zhu-xlab/GBA.ODbLPolygon | LoD1/Height CC BY-NC 4.0; ODbL polygons ODbL 1.0 | published 2025-09-02; PlanetScope imagery (year UNVERIFIED) | Zhu et al., ESSD 17, 6647-6668 (2025), doi 10.5194/essd-17-6647-2025 | NOT USED YET: candidate per-building heights |

## Addendum 2: GlobalBuildingAtlas streamed and compared (2026-12-14)

The earlier addendum said downloads were blocked. After `us.aws.cdn.hf.co` was allowed I streamed the files through a filter and kept only the crop 32.25-32.30 N, 34.86-34.92 E. No big file was saved; scratch copies (about 7 MB) are in `/tmp/claude-0/s/628374549565/scratchpad/gba/out/`.

### What was read
- `GBA.ODbLPolygon` tile `e030_n35_e035_n30.geojson` (975 MB, one feature per line, EPSG:3857): 14.3 million features read, 11,170 in the crop. All 11,170 have `source: ms` (Microsoft ML Buildings, ids like `Israel_122112223_1292`, region ISR). So Israel is covered, and the footprints in this part are Microsoft's, not OSM's.
- `GBA.LoD1` tile `LoD1/africa/e030_n35_e035_n30.json` (1.2 GB): one JSON object, id (`ms` + id + region) to `{height, var}`. Streamed in 1 MB chunks. All 11,170 ids found, so every footprint has a height and a variance.
- The 5.6 GB `Polygon` file (Google/CLSM polygons) was not needed for the join and I stopped that stream. Google-sourced polygons for Israel (if any) are therefore not in the test. UNVERIFIED.
- Data date: Microsoft footprints plus PlanetScope-based heights; the mediaTUM record says data generation ended 2025-04-30; the imagery year (2018-2020 per the paper, UNVERIFIED) is not stated on the pages I could read. Height resolution about 3 m grid, but heights are per building (one value per polygon, plus variance).

### Method
Our footprints from `data/chunks/c_*.json` rings (local tmerc frame, same projection as `data/scripts/build_tiles.py`), compared with GBA polygons converted to the same frame. For each of our buildings: the GBA polygon with the largest overlap gives its height and IoU. Guesses compared at two commits: `bab846c` (old rule: median 6.9 m, max 17.5 m, `height_src: guess`) and `b93ebf7` (map teammate's new rules and landmark heights: median 7.2 m, max 20.0 m). 2,755 buildings both times.

### Results
- Coverage: 2,650 of 2,755 (96%) overlap at least one GBA polygon; 1,998 have at least half their area covered; only 727 (26%) have IoU of 0.5 or more, and 74 have IoU 0.7 or more. Microsoft's outlines are shifted or merged against OSM, so a footprint match is often loose. 105 of ours have no GBA polygon.
- GBA height in our buildings: percentiles 5/25/50/75/95 = 2.8 / 4.2 / 5.0 / 5.9 / 7.6 m. In the whole crop (11,170): median 4.6, 95th 7.5, 99th 13.3, max 40.5. It is a narrow, low distribution.
- Versus our guesses (2,650 matched): GBA is lower by a median of 2.1 m (old) and 2.5 m (new). Within 1.5 m: 34% (old), 29% (new); within 3 m: 69% (old), 59% (new). Correlation of GBA with our guess is only 0.12 (old) and 0.15 (new), so GBA does not track our rules at all. The larger the building, the bigger the gap: footprints of 300 m2 or more (494): GBA median 5.2 m vs 8.8 old / 9.9 new; footprints under 100 m2 (144): GBA 4.0 vs 6.4 old / 4.1 new.
- Named buildings (old / new guess, GBA, IoU):

| Building | Old | New | GBA | IoU |
|---|---|---|---|---|
| Dongi water tower (w1082901629), 62 m2 | 7.5 | 20.0 | 5.0 | 0.40 |
| Council / town hall (w1083211542) | 8.5 | 8.5 | 5.6 | 0.53 |
| Museum (w1083704041) | 8.3 | 5.5 | 6.3 | 0.56 |
| Apartments w1082637267 (425 m2) | 17.5 | 13.3 | 4.9 | 0.55 |
| Apartments w1082637263 | 16.1 | 13.3 | 5.4 | 0.55 |
| Apartments w1082637264 | 15.6 | 13.4 | 4.5 | 0.57 |
| School w1082860989 (3,004 m2) | 9.5 | 8.4 | 4.7 | 0.17 |
| Largest GBA in town, w1083141734 (2,632 m2) | 8.6 | 10.8 | 13.9 | 0.61 |

  All five tagged apartment blocks get 4.5-7.2 m from GBA (our guess 10-17.5 m), which is 1.5-2 floors, clearly too low. The water tower, a tall thin cylinder, is flattened to 5 m (4 m-class resolution and a 62 m2 footprint). The tallest GBA values in town (10-14 m) sit on a few large commercial or industrial buildings near (180,-432) and (1500,-500) and I did not check them against photos.
- Reading: GBA looks like a regression-to-the-mean model. It separates "small shed" from "mid-size building" but compresses everything toward 4-7 m, and underestimates tall residential blocks and towers badly. It is not a reliable height for single buildings here.

### Options (final)
- A (recommended): keep rule-based guesses plus the teammate's landmark heights. They already look better than GBA on the two cases that matter (apartment blocks, water tower).
- B-light: use GBA only as a weak hint: where IoU is 0.7 or more and GBA is 9 m or more, raise a guess; where the guess is much above GBA on a footprint under 100 m2, lower it. About 80-100 buildings would change; modest realism gain; adds a CC BY-NC dependency and a data-prep script. Not worth it alone.
- B-full: replace guesses with GBA wherever it matches. Not recommended: low correlation, systematically lower by 2 to 3 m, and wrong on the buildings players notice.
- Recommendation: A. Keep GBA as a note only; revisit if the owner can supply real floor counts for the apartment blocks (those are the real gain). If B-light is wanted later, the crop and script are reproducible: `scripts/crop_poly.py`, `crop_h.py`, `compare.py` in the scratchpad (not in the repo; ask to have them added to `data/scripts/`).

### Pending for docs/sources.md
Unchanged from addendum 1 (GlobalBuildingAtlas row), still "not used". Credit if ever used: Zhu et al., ESSD 17, 6647-6668 (2025), CC BY-NC 4.0; Microsoft footprints are ODbL (Microsoft ML Building Footprints).

### UNVERIFIED
Imagery year of the height model; licence terms page (host blocked); Google polygons for the area; whether the 10-14 m GBA buildings are really that tall; accuracy of the new teammate heights (compared only against GBA, not ground truth).
