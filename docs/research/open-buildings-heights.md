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
