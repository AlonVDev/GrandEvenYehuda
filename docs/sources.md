# Sources

| Source | Link | License | Date | Required credit | Used for |
|---|---|---|---|---|---|
| OpenStreetMap (via Overpass API, overpass-api.de) | https://www.openstreetmap.org | ODbL 1.0 | snapshot time in `data/chunks/index.json` `osm_snapshot` (fetched 2026-12-13) | "Map data (c) OpenStreetMap contributors, ODbL" shown in the game; derived database must stay ODbL | roads, sidewalks, buildings, areas, POIs, trees, town boundary (relation 1395619, Israel Ministry of Interior 2020) |
| Copernicus DEM GLO-30 (AWS open data bucket copernicus-dem-30m, tile N32 E034) | https://registry.opendata.aws/copernicus-dem/ | Copernicus free, full and open license | acquisition 2011-2015, product 2019+ | "Contains modified Copernicus DEM GLO-30 data (c) European Union / ESA" | terrain elevation (tile re-downloaded 2026-12-14 with fetch_dem.py, for the 3 play-area ring tiles) |
| Survey of Israel National Tree Canopy (data.gov.il, dataset nationalcanopytrees, file NationalCanopyTreesV2.zip, shapefile dated 2023-03-23) | https://data.gov.il/dataset/nationalcanopytrees | portal terms of use https://data.gov.il/he/terms-of-use (copy, derive and public use allowed, credit the source, no implied state endorsement); dataset licence field "Other (Open)" | MAPI aerial photos of 2021; published 2023 | "Tree canopy: Survey of Israel (the Mapping Center of Israel), National Tree Canopy dataset from 2021 aerial photos, via data.gov.il; modified by this project, not endorsed by the State of Israel" (also in index.json attribution) | tree positions and crown radii (`trees_v2`). Downloaded by the owner in a browser (the portal blocks scripted downloads); kept only in gitignored data/raw/canopy/. GovMap itself is NOT used. |
| Overture Maps places, release 2026-11-18.0 (anonymous S3 `s3://overturemaps-us-west-2/release/2026-11-18.0/theme=places/type=place`, read with pyarrow by `data/scripts/fetch_overture_places.py`) | https://docs.overturemaps.org/guides/places/ | CDLA Permissive 2.0 (places; source datasets include Meta and Microsoft, per-record `sources` in the raw file) | release 2026-11-18.0, fetched 2026-12-14 | "Shop names: places data (c) Overture Maps Foundation" (also in index.json attribution) | 134 shop/business POIs inside the play area with name, category and confidence (`src: overture`, protected from crime targets); filters in data/reports/overture_places.md. Only name, category and position are used; the owner wants the real sign designs later. |
| Overture Maps transportation segments and base land_use, release 2026-11-18.0 (same bucket, themes `transportation`/`base`; OSM-derived, used because Overpass is blocked) | https://docs.overturemaps.org/guides/transportation/ | ODbL 1.0 (OpenStreetMap contributors) | release 2026-11-18.0, fetched 2026-12-14 | covered by the OpenStreetMap credit | roads and farmland areas in the 3 terrain-only ring tiles (data/scripts/fetch_ring_overture.py, fill_ring_tiles.py) |
| GlobalBuildingAtlas (TUM), tile e030_n35_e035_n30: GBA.ODbLPolygon and GBA.LoD1, streamed from Hugging Face by `data/scripts/fetch_gba.py`, crop kept in gitignored data/raw/gba_crop.json | https://mediatum.ub.tum.de/1782307 ; https://huggingface.co/datasets/zhu-xlab/GBA.LoD1 ; https://huggingface.co/datasets/zhu-xlab/GBA.ODbLPolygon | heights CC BY-NC 4.0 (private, non-commercial use only); polygons ODbL 1.0 (Microsoft ML footprints) | published 2025-09-02; data to 2025-04-30 | Zhu et al., GlobalBuildingAtlas, ESSD 17, 6647-6668 (2025), doi 10.5194/essd-17-6647-2025 (also in index.json attribution) | weak relative nudge of rule heights by one floor for outliers against neighbours (improve_heights_gba.py; 94 buildings); never used as a height, never shipped |
| ambientCG textures (Plaster002, PaintedPlaster017, Bricks084, Concrete034, RoofingTiles012A, Asphalt031, PavingStones149; colour maps only, shrunk) | https://ambientcg.com ; licence https://docs.ambientcg.com/license/ | CC0 1.0 | 2026-12-14 | "Textures: ambientCG.com (CC0)" (not required) | building and ground materials in public/models/tex/ (assets teammate) |
| Sketchfab model "Chinese Banyan (Ficus Microcarpa)" by Valery.Li (via the Sketchfab API) | https://sketchfab.com/3d-models/chinese-banyan-ficus-microcarpa-2a0dbcdf8f5d48f5ad79987c7a8170ce | CC BY 4.0 | 2026-12-15 | "Chinese Banyan (Ficus Microcarpa)" by Valery.Li, CC BY 4.0, via Sketchfab | tree model in public/models/trees/ (near, far and phone versions made by the assets teammate) |
| Sketchfab model "Washingtonia Robusta Palm_03" by Andre Murrugarra (via the Sketchfab API) | https://sketchfab.com/3d-models/washingtonia-robusta-palm-03-d63d13e51e1d4925b9eb6b984431762b | CC BY 4.0 | 2026-12-15 | "Washingtonia Robusta Palm_03" by Andre Murrugarra, CC BY 4.0, via Sketchfab | tree model in public/models/trees/ (near, far and phone versions made by the assets teammate) |
| Sketchfab model "Realistic HD Canary Island date palm (31/40)" by PlantCatalog (via the Sketchfab API) | https://sketchfab.com/3d-models/realistic-hd-canary-island-date-palm-3140-622ffb9dc2904166a1b6f58de6cee854 | CC BY 4.0 | 2026-12-15 | "Realistic HD Canary Island date palm (31/40)" by PlantCatalog, CC BY 4.0, via Sketchfab | tree model in public/models/trees/ (near, far and phone versions made by the assets teammate) |
| Sketchfab model "Old olive tree" by massive-graphisme (via the Sketchfab API) | https://sketchfab.com/3d-models/old-olive-tree-6328df8a0f214143a880a72b86db2ab4 | CC BY 4.0 | 2026-12-15 | "Old olive tree" by massive-graphisme, CC BY 4.0, via Sketchfab | tree model in public/models/trees/ (near, far and phone versions made by the assets teammate) |
| Sketchfab model "Cypress tree" by ElectroNick (via the Sketchfab API) | https://sketchfab.com/3d-models/cypress-tree-249d8cb553a8469e9d645713f8e96ed1 | CC BY 4.0 | 2026-12-15 | "Cypress tree" by ElectroNick, CC BY 4.0, via Sketchfab | tree model in public/models/trees/ (near, far and phone versions made by the assets teammate) |
| Wikimedia Commons | https://commons.wikimedia.org | per file, logged individually | Phase 3 | per file | landmark photos (none downloaded yet) |

Not used (owner decision): Overture, Mapillary, GovMap/Survey of Israel, council data, Google.

Notes
- Overpass is a shared public service; fetches use a descriptive User-Agent, retry with delays, run rarely and results are cached in the gitignored `data/raw/`.
- ODbL: the tiles are a Derived Database of OSM; publish them with the attribution above and under ODbL terms.

<!-- commons-log -->
## Commons files downloaded and inspected (kept in gitignored data/raw/photos/, 1000 px copies; not shipped in the game)
Licenses are CC BY 2.5 (PikiWiki Israel) and CC BY-SA 4.0/3.0 (other authors); license, author and date per file are in the table further below. Credit: author, license, via Wikimedia Commons. The owner relaxed license limits (private game); credits still required where possible.

| File id | Result | Faces/plates check |
|---|---|---|
| 104458 https://commons.wikimedia.org/wiki/File%3A104458_even_yehuda_-_the_house_of_the_guards_PikiWiki_Israel.jpg | used | no faces/plates; exterior of guard house, info sign visible |
| 104459 https://commons.wikimedia.org/wiki/File%3A104459_even_yehuda_-_the_house_of_the_guards_PikiWiki_Israel.jpg | used (context only) | no faces/plates; close-up of info sign (its small archival photo shows tiny, unidentifiable figures) |
| 104460 https://commons.wikimedia.org/wiki/File%3A104460_even_yehuda_-_the_house_of_the_guards_PikiWiki_Israel.jpg | used | no faces/plates; side wall and eave |
| 104461 https://commons.wikimedia.org/wiki/File%3A104461_even_yehuda_-_the_house_of_the_guards_PikiWiki_Israel.jpg | used | no faces/plates; facade, door, flat slab roof |
| 78400 https://commons.wikimedia.org/wiki/File%3APikiWiki_Israel_78400_beit_yechiel_museum_rishonim_even_yehuda.jpg | used | no faces/plates; Beit Yechiel hall exterior |
| 78401 https://commons.wikimedia.org/wiki/File%3APikiWiki_Israel_78401_beit_yechiel_museum_rishonim_even_yehuda.jpg | not used | no faces/plates; courtyard exhibits, no building information |
| 78399 https://commons.wikimedia.org/wiki/File%3APikiWiki_Israel_78399_beit_yechiel_museum_rishonim_even_yehuda.jpg | UNUSABLE | info sign with archival crowd photo (identifiable faces) |
| 78402 https://commons.wikimedia.org/wiki/File%3APikiWiki_Israel_78402_beit_yechiel_museum_rishonim_even_yehuda.jpg | UNUSABLE | museum interior with a portrait photo and an exhibit vehicle plate |
| 78403 https://commons.wikimedia.org/wiki/File%3APikiWiki_Israel_78403_beit_yechiel_museum_rishonim_even_yehuda.jpg | UNUSABLE | archival photo of people |
| 94933 https://commons.wikimedia.org/wiki/File%3A94933_ibn_yehuda_center_PikiWiki_Israel.jpg | used (town style only) | night aerial; no faces; cars too small to read plates; shows flat-roofed blocks and red-tile pitched villas |
| 94934 https://commons.wikimedia.org/wiki/File%3A94934_foundersamp39_square_PikiWiki_Israel.jpg | used | night aerial of Founders' Square drum; no faces/plates |
| 94935 https://commons.wikimedia.org/wiki/File%3A94935_sderot_derech_rabin_PikiWiki_Israel.jpg | used (town style only) | night aerial of the main avenue; no faces; plates unreadable |
| 78386 https://commons.wikimedia.org/wiki/File%3APikiWiki_Israel_78386_dongi_blessing_in_even_yehuda.jpg | used | no faces/plates; Dongi water tower exterior (title mentions a blessing, image shows only the tower) |
| 78404 https://commons.wikimedia.org/wiki/File%3APikiWiki_Israel_78404_beit_yechiel_museum_rishonim_even_yehuda.jpg | not used | framed historic posters; no building information |
| 78405 https://commons.wikimedia.org/wiki/File%3APikiWiki_Israel_78405_beit_yechiel_museum_rishonim_even_yehuda.jpg | not used | museum posters; no building information |
| 78406 https://commons.wikimedia.org/wiki/File%3APikiWiki_Israel_78406_beit_yechiel_museum_rishonim_even_yehuda.jpg | not used | museum wall text; no building information |
| 78407 https://commons.wikimedia.org/wiki/File%3APikiWiki_Israel_78407_beit_yechiel_museum_rishonim_even_yehuda.jpg | not used | museum interior display; no faces/plates |
| 78408 https://commons.wikimedia.org/wiki/File%3APikiWiki_Israel_78408_beit_yechiel_museum_rishonim_even_yehuda.jpg | not used | museum display case; no faces/plates |
| 78409 https://commons.wikimedia.org/wiki/File%3APikiWiki_Israel_78409_beit_yechiel_museum_rishonim_even_yehuda.jpg | not used | museum display niche; no faces/plates |
| 94936 https://commons.wikimedia.org/wiki/File%3A94936_even_yehuda_and_netanya_PikiWiki_Israel.jpg | used (town style only) | night aerial; no faces; plates unreadable |
| council building - 1 https://commons.wikimedia.org/wiki/File%3AEven_Yehuda_-_The_local_council_building_-_1.jpg | used | no faces; car edge without readable plate |
| council building - 2 https://commons.wikimedia.org/wiki/File%3AEven_Yehuda_-_The_local_council_building_-_2.jpg | used | no faces/plates |
| council building - 3 https://commons.wikimedia.org/wiki/File%3AEven_Yehuda_-_The_local_council_building_-_3.jpg | used | no faces; car edge without plate |
| council building - 4 https://commons.wikimedia.org/wiki/File%3AEven_Yehuda_-_The_local_council_building_-_4.jpg | not used | info sign with archival photo of workers (tiny) |
| Leumi bank - 1 https://commons.wikimedia.org/wiki/File%3AEven_Yehuda_-_Leumi_bank_-_1.jpg | used | no faces/plates |
| Leumi bank - 2 https://commons.wikimedia.org/wiki/File%3AEven_Yehuda_-_Leumi_bank_-_2.jpg | used | no faces/plates |
| Leumi bank - 3 https://commons.wikimedia.org/wiki/File%3AEven_Yehuda_-_Leumi_bank_-_3.jpg | used (context) | no faces/plates; a rental sign with a phone number is deliberately NOT recorded |
| Leumi bank - 4 https://commons.wikimedia.org/wiki/File%3AEven_Yehuda_-_Leumi_bank_-_4.jpg | not used | info sign |
| main synagogue - 1 https://commons.wikimedia.org/wiki/File%3AEven_Yehuda_-_The_main_synagogue_-_1.jpg | used | no faces/plates |
| main synagogue - 2 https://commons.wikimedia.org/wiki/File%3AEven_Yehuda_-_The_main_synagogue_-_2.jpg | used | no faces/plates |
| main synagogue - 3 https://commons.wikimedia.org/wiki/File%3AEven_Yehuda_-_The_main_synagogue_-_3.jpg | UNUSABLE | info sign with archival photo of identifiable men |
| Yechiel house - 1 https://commons.wikimedia.org/wiki/File%3AEven_Yehuda_-_Yechiel_house_-_1.jpg | used | no faces/plates (museum facade) |
| Yechiel house - 2 https://commons.wikimedia.org/wiki/File%3AEven_Yehuda_-_Yechiel_house_-_2.jpg | used | no faces/plates |
| Yechiel house - 3 https://commons.wikimedia.org/wiki/File%3AEven_Yehuda_-_Yechiel_house_-_3.jpg | used | no faces/plates |
| Yechiel house - 4 https://commons.wikimedia.org/wiki/File%3AEven_Yehuda_-_Yechiel_house_-_4.jpg | UNUSABLE | info sign with archival crowd photo |
| Dongi well - 1 https://commons.wikimedia.org/wiki/File%3AEven_Yehuda_-_The_water_reservoir_and_Dongi_well_-_1.jpg | used | no faces/plates (tower) |
| Dongi well - 2 https://commons.wikimedia.org/wiki/File%3AEven_Yehuda_-_The_water_reservoir_and_Dongi_well_-_2.jpg | used | no faces/plates (tower) |
| Dongi well - 3 https://commons.wikimedia.org/wiki/File%3AEven_Yehuda_-_The_water_reservoir_and_Dongi_well_-_3.jpg | not used | info sign |
| Dongi well - 4 https://commons.wikimedia.org/wiki/File%3AEven_Yehuda_-_The_water_reservoir_and_Dongi_well_-_4.jpg | not used | pump house with a printed portrait on the wall; facts not taken (identity risk) |
| Dongi well - 5 https://commons.wikimedia.org/wiki/File%3AEven_Yehuda_-_The_water_reservoir_and_Dongi_well_-_5.jpg | not used | memorial plaque close-up |
| Dongi well - 6 https://commons.wikimedia.org/wiki/File%3AEven_Yehuda_-_The_water_reservoir_and_Dongi_well_-_6.jpg | not reviewed | duplicate view of the pump house |
| Dongi well - 7 https://commons.wikimedia.org/wiki/File%3AEven_Yehuda_-_The_water_reservoir_and_Dongi_well_-_7.jpg | not reviewed | duplicate view of the pump house |
| Dongi well - 8 https://commons.wikimedia.org/wiki/File%3AEven_Yehuda_-_The_water_reservoir_and_Dongi_well_-_8.jpg | used | no faces/plates |
| Dongi well - 9 https://commons.wikimedia.org/wiki/File%3AEven_Yehuda_-_The_water_reservoir_and_Dongi_well_-_9.jpg | used | no faces/plates (a car edge, no plate) |
| Itamar garden - 1 https://commons.wikimedia.org/wiki/File%3AEven_Yehuda_-_Itamar_garden_-_1.jpg | UNUSABLE | parked cars with readable plates; no building info |
| Itamar garden - 2 https://commons.wikimedia.org/wiki/File%3AEven_Yehuda_-_Itamar_garden_-_2.jpg | UNUSABLE | parked cars with readable plates; tree only |
| Itamar garden - 3 https://commons.wikimedia.org/wiki/File%3AEven_Yehuda_-_Itamar_garden_-_3.jpg | not reviewed | garden, no building info |
| guard house - 1 https://commons.wikimedia.org/wiki/File%3AEven_Yehuda_-_The_guard_house_-_1.jpg | used | no faces/plates; confirms 2 floors and flat roof |
| guard house - 2 https://commons.wikimedia.org/wiki/File%3AEven_Yehuda_-_The_guard_house_-_2.jpg | not reviewed | duplicate of the PikiWiki series |
| guard house - 3 https://commons.wikimedia.org/wiki/File%3AEven_Yehuda_-_The_guard_house_-_3.jpg | not reviewed | duplicate |
| guard house - 4 https://commons.wikimedia.org/wiki/File%3AEven_Yehuda_-_The_guard_house_-_4.jpg | not reviewed | duplicate |
| guard house - 5 https://commons.wikimedia.org/wiki/File%3AEven_Yehuda_-_The_guard_house_-_5.jpg | not reviewed | duplicate |
| IHM https://commons.wikimedia.org/wiki/File%3AIHM_%D7%90%D7%95%D7%9C%D7%9D_%D7%A1%D7%A4%D7%95%D7%A8%D7%98_%D7%A8%D7%9C%D7%A3_%D7%A7%D7%9C%D7%99%D7%9F.jpeg | used | low resolution; no faces/plates |
| Flight IL-13-09 https://commons.wikimedia.org/wiki/File%3AWikiAir_Flight_IL-13-09_089.jpg | used (context) | aerial, Netanya stadium area, not Even Yehuda facts |
| IL-13-10 A006 https://commons.wikimedia.org/wiki/File%3AWikiAir_IL-13-10_A006.jpg | used (town style only) | day aerial: villas with red-tile hipped roofs, apartment blocks with flat roofs; supports roof rule (c); no faces, plates unreadable |
| 94778 https://commons.wikimedia.org/wiki/File%3A94778_sunset_in_netanya_15223_PikiWiki_Israel.jpg | used (town style only) | dusk aerial: red-tile villas; no faces/plates |
| 94932 https://commons.wikimedia.org/wiki/File%3A94932_paul_wingate_at_sunset_PikiWiki_Israel.jpg | used (context) | dusk aerial of fields and greenhouses; no building facts |

## Wikimedia Commons files inside the town (metadata only; images NOT downloaded or used yet)
Each file keeps its own license; credit = author + license + link. Faces and license plates not yet checked: check before using any as a reference. Coordinates are the photo location (approximate).

| File | License | Date | Author | Lat, Lon |
|---|---|---|---|---|
| [104458 even yehuda - the house of the guards PikiWiki Israel.jpg](https://commons.wikimedia.org/wiki/File%3A104458_even_yehuda_-_the_house_of_the_guards_PikiWiki_Israel.jpg) | CC BY 2.5 | 2018 | סתיו קונשטיק | 32.2714, 34.8817 |
| [104459 even yehuda - the house of the guards PikiWiki Israel.jpg](https://commons.wikimedia.org/wiki/File%3A104459_even_yehuda_-_the_house_of_the_guards_PikiWiki_Israel.jpg) | CC BY 2.5 | 2018 | סתיו קונשטיק | 32.2717, 34.8817 |
| [104460 even yehuda - the house of the guards PikiWiki Israel.jpg](https://commons.wikimedia.org/wiki/File%3A104460_even_yehuda_-_the_house_of_the_guards_PikiWiki_Israel.jpg) | CC BY 2.5 | 2018 | סתיו קונשטיק | 32.2717, 34.8817 |
| [104461 even yehuda - the house of the guards PikiWiki Israel.jpg](https://commons.wikimedia.org/wiki/File%3A104461_even_yehuda_-_the_house_of_the_guards_PikiWiki_Israel.jpg) | CC BY 2.5 | 2018 | סתיו קונשטיק | 32.2717, 34.8817 |
| [94778 sunset in netanya 15223 PikiWiki Israel.jpg](https://commons.wikimedia.org/wiki/File%3A94778_sunset_in_netanya_15223_PikiWiki_Israel.jpg) | CC BY 2.5 | 15.2.2023 | דוידי ורדי | 32.2709, 34.8784 |
| [94932 paul wingate at sunset PikiWiki Israel.jpg](https://commons.wikimedia.org/wiki/File%3A94932_paul_wingate_at_sunset_PikiWiki_Israel.jpg) | CC BY 2.5 | 15.2.2023 | דוידי ורדי | 32.2709, 34.8784 |
| [94933 ibn yehuda center PikiWiki Israel.jpg](https://commons.wikimedia.org/wiki/File%3A94933_ibn_yehuda_center_PikiWiki_Israel.jpg) | CC BY 2.5 | 15 Februar | דוידי ורדי | 32.2697, 34.8779 |
| [94934 foundersamp39 square PikiWiki Israel.jpg](https://commons.wikimedia.org/wiki/File%3A94934_foundersamp39_square_PikiWiki_Israel.jpg) | CC BY 2.5 | 15.2.2023 | דוידי ורדי | 32.2692, 34.8805 |
| [94935 sderot derech rabin PikiWiki Israel.jpg](https://commons.wikimedia.org/wiki/File%3A94935_sderot_derech_rabin_PikiWiki_Israel.jpg) | CC BY 2.5 | 15.2.2023 | דוידי ורדי | 32.2691, 34.8804 |
| [94936 even yehuda and netanya PikiWiki Israel.jpg](https://commons.wikimedia.org/wiki/File%3A94936_even_yehuda_and_netanya_PikiWiki_Israel.jpg) | CC BY 2.5 | 15.2.2023 | דוידי ורדי | 32.2689, 34.8798 |
| [Cake Oil painting.jpg](https://commons.wikimedia.org/wiki/File%3ACake_Oil_painting.jpg) | CC0 | 2015-01-01 | Yagil Netta | 32.2744, 34.8826 |
| [Croissant oil painting.jpg](https://commons.wikimedia.org/wiki/File%3ACroissant_oil_painting.jpg) | CC0 | 2014-12-31 | Yagil Netta | 32.2744, 34.8826 |
| [Even Yehuda - Itamar garden - 1.jpg](https://commons.wikimedia.org/wiki/File%3AEven_Yehuda_-_Itamar_garden_-_1.jpg) | CC BY-SA 4.0 | 2021-03-19 | Danny Gershoni | 32.2694, 34.8897 |
| [Even Yehuda - Itamar garden - 2.jpg](https://commons.wikimedia.org/wiki/File%3AEven_Yehuda_-_Itamar_garden_-_2.jpg) | CC BY-SA 4.0 | 2021-03-19 | Danny Gershoni | 32.2694, 34.8894 |
| [Even Yehuda - Itamar garden - 3.jpg](https://commons.wikimedia.org/wiki/File%3AEven_Yehuda_-_Itamar_garden_-_3.jpg) | CC BY-SA 4.0 | 2021-03-19 | Danny Gershoni | 32.2694, 34.8894 |
| [Even Yehuda - Leumi bank - 1.jpg](https://commons.wikimedia.org/wiki/File%3AEven_Yehuda_-_Leumi_bank_-_1.jpg) | CC BY-SA 4.0 | 2021-03-19 | Danny Gershoni | 32.2697, 34.8881 |
| [Even Yehuda - Leumi bank - 2.jpg](https://commons.wikimedia.org/wiki/File%3AEven_Yehuda_-_Leumi_bank_-_2.jpg) | CC BY-SA 4.0 | 2021-03-19 | Danny Gershoni | 32.2697, 34.8881 |
| [Even Yehuda - Leumi bank - 3.jpg](https://commons.wikimedia.org/wiki/File%3AEven_Yehuda_-_Leumi_bank_-_3.jpg) | CC BY-SA 4.0 | 2021-03-19 | Danny Gershoni | 32.2697, 34.8883 |
| [Even Yehuda - Leumi bank - 4.jpg](https://commons.wikimedia.org/wiki/File%3AEven_Yehuda_-_Leumi_bank_-_4.jpg) | CC BY-SA 4.0 | 2021-03-19 | Danny Gershoni | 32.2697, 34.8883 |
| [Even Yehuda - The guard house - 1.jpg](https://commons.wikimedia.org/wiki/File%3AEven_Yehuda_-_The_guard_house_-_1.jpg) | CC BY-SA 4.0 | 2021-03-19 | Danny Gershoni | 32.2717, 34.8817 |
| [Even Yehuda - The guard house - 2.jpg](https://commons.wikimedia.org/wiki/File%3AEven_Yehuda_-_The_guard_house_-_2.jpg) | CC BY-SA 4.0 | 2021-03-19 | Danny Gershoni | 32.2714, 34.8817 |
| [Even Yehuda - The guard house - 3.jpg](https://commons.wikimedia.org/wiki/File%3AEven_Yehuda_-_The_guard_house_-_3.jpg) | CC BY-SA 4.0 | 2021-03-19 | Danny Gershoni | 32.2714, 34.8817 |
| [Even Yehuda - The guard house - 4.jpg](https://commons.wikimedia.org/wiki/File%3AEven_Yehuda_-_The_guard_house_-_4.jpg) | CC BY-SA 4.0 | 2021-03-19 | Danny Gershoni | 32.2714, 34.8817 |
| [Even Yehuda - The guard house - 5.jpg](https://commons.wikimedia.org/wiki/File%3AEven_Yehuda_-_The_guard_house_-_5.jpg) | CC BY-SA 4.0 | 2021-03-19 | Danny Gershoni | 32.2714, 34.8817 |
| [Even Yehuda - The local council building - 1.jpg](https://commons.wikimedia.org/wiki/File%3AEven_Yehuda_-_The_local_council_building_-_1.jpg) | CC BY-SA 4.0 | 2021-03-19 | Danny Gershoni | 32.2694, 34.8881 |
| [Even Yehuda - The local council building - 2.jpg](https://commons.wikimedia.org/wiki/File%3AEven_Yehuda_-_The_local_council_building_-_2.jpg) | CC BY-SA 4.0 | 2021-03-19 | Danny Gershoni | 32.2694, 34.8883 |
| [Even Yehuda - The local council building - 3.jpg](https://commons.wikimedia.org/wiki/File%3AEven_Yehuda_-_The_local_council_building_-_3.jpg) | CC BY-SA 4.0 | 2021-03-19 | Danny Gershoni | 32.2694, 34.8883 |
| [Even Yehuda - The local council building - 4.jpg](https://commons.wikimedia.org/wiki/File%3AEven_Yehuda_-_The_local_council_building_-_4.jpg) | CC BY-SA 4.0 | 2021-03-19 | Danny Gershoni | 32.2694, 34.8883 |
| [Even Yehuda - The main synagogue - 1.jpg](https://commons.wikimedia.org/wiki/File%3AEven_Yehuda_-_The_main_synagogue_-_1.jpg) | CC BY-SA 4.0 | 2021-03-19 | Danny Gershoni | 32.2697, 34.8883 |
| [Even Yehuda - The main synagogue - 2.jpg](https://commons.wikimedia.org/wiki/File%3AEven_Yehuda_-_The_main_synagogue_-_2.jpg) | CC BY-SA 4.0 | 2021-03-19 | Danny Gershoni | 32.2700, 34.8883 |
| [Even Yehuda - The main synagogue - 3.jpg](https://commons.wikimedia.org/wiki/File%3AEven_Yehuda_-_The_main_synagogue_-_3.jpg) | CC BY-SA 4.0 | 2021-03-19 | Danny Gershoni | 32.2700, 34.8883 |
| [Even Yehuda - The water reservoir and Dongi well - 1.jpg](https://commons.wikimedia.org/wiki/File%3AEven_Yehuda_-_The_water_reservoir_and_Dongi_well_-_1.jpg) | CC BY-SA 4.0 | 2021-03-19 | Danny Gershoni | 32.2692, 34.8844 |
| [Even Yehuda - The water reservoir and Dongi well - 2.jpg](https://commons.wikimedia.org/wiki/File%3AEven_Yehuda_-_The_water_reservoir_and_Dongi_well_-_2.jpg) | CC BY-SA 4.0 | 2021-03-19 | Danny Gershoni | 32.2700, 34.8850 |
| [Even Yehuda - The water reservoir and Dongi well - 3.jpg](https://commons.wikimedia.org/wiki/File%3AEven_Yehuda_-_The_water_reservoir_and_Dongi_well_-_3.jpg) | CC BY-SA 4.0 | 2021-03-19 | Danny Gershoni | 32.2697, 34.8847 |
| [Even Yehuda - The water reservoir and Dongi well - 4.jpg](https://commons.wikimedia.org/wiki/File%3AEven_Yehuda_-_The_water_reservoir_and_Dongi_well_-_4.jpg) | CC BY-SA 4.0 | 2021-03-19 | Danny Gershoni | 32.2700, 34.8847 |
| [Even Yehuda - The water reservoir and Dongi well - 5.jpg](https://commons.wikimedia.org/wiki/File%3AEven_Yehuda_-_The_water_reservoir_and_Dongi_well_-_5.jpg) | CC BY-SA 4.0 | 2021-03-19 | Danny Gershoni | 32.2700, 34.8850 |
| [Even Yehuda - The water reservoir and Dongi well - 6.jpg](https://commons.wikimedia.org/wiki/File%3AEven_Yehuda_-_The_water_reservoir_and_Dongi_well_-_6.jpg) | CC BY-SA 4.0 | 2021-03-19 | Danny Gershoni | 32.2700, 34.8847 |
| [Even Yehuda - The water reservoir and Dongi well - 7.jpg](https://commons.wikimedia.org/wiki/File%3AEven_Yehuda_-_The_water_reservoir_and_Dongi_well_-_7.jpg) | CC BY-SA 4.0 | 2021-03-19 | Danny Gershoni | 32.2700, 34.8847 |
| [Even Yehuda - The water reservoir and Dongi well - 8.jpg](https://commons.wikimedia.org/wiki/File%3AEven_Yehuda_-_The_water_reservoir_and_Dongi_well_-_8.jpg) | CC BY-SA 4.0 | 2021-03-19 | Danny Gershoni | 32.2700, 34.8853 |
| [Even Yehuda - The water reservoir and Dongi well - 9.jpg](https://commons.wikimedia.org/wiki/File%3AEven_Yehuda_-_The_water_reservoir_and_Dongi_well_-_9.jpg) | CC BY-SA 4.0 | 2021-03-19 | Danny Gershoni | 32.2703, 34.8844 |
| [Even Yehuda - Yechiel house - 1.jpg](https://commons.wikimedia.org/wiki/File%3AEven_Yehuda_-_Yechiel_house_-_1.jpg) | CC BY-SA 4.0 | 2021-03-19 | Danny Gershoni | 32.2700, 34.8861 |
| [Even Yehuda - Yechiel house - 2.jpg](https://commons.wikimedia.org/wiki/File%3AEven_Yehuda_-_Yechiel_house_-_2.jpg) | CC BY-SA 4.0 | 2021-03-19 | Danny Gershoni | 32.2700, 34.8856 |
| [Even Yehuda - Yechiel house - 3.jpg](https://commons.wikimedia.org/wiki/File%3AEven_Yehuda_-_Yechiel_house_-_3.jpg) | CC BY-SA 4.0 | 2021-03-19 | Danny Gershoni | 32.2700, 34.8856 |
| [Even Yehuda - Yechiel house - 4.jpg](https://commons.wikimedia.org/wiki/File%3AEven_Yehuda_-_Yechiel_house_-_4.jpg) | CC BY-SA 4.0 | 2021-03-19 | Danny Gershoni | 32.2697, 34.8856 |
| [Haaretz press,Tel Yitzhak.jpg](https://commons.wikimedia.org/wiki/File%3AHaaretz_press%2CTel_Yitzhak.jpg) | CC BY-SA 4.0 | 2018-06-23 | דוד שי | 32.2543, 34.8732 |
| [IHM אולם ספורט רלף קלין.jpeg](https://commons.wikimedia.org/wiki/File%3AIHM_%D7%90%D7%95%D7%9C%D7%9D_%D7%A1%D7%A4%D7%95%D7%A8%D7%98_%D7%A8%D7%9C%D7%A3_%D7%A7%D7%9C%D7%99%D7%9F.jpeg) | CC BY-SA 4.0 | 2020-09-27 | ramiguitar | 32.2662, 34.8813 |
| [IHM בנות ובני המושבה.jpeg](https://commons.wikimedia.org/wiki/File%3AIHM_%D7%91%D7%A0%D7%95%D7%AA_%D7%95%D7%91%D7%A0%D7%99_%D7%94%D7%9E%D7%95%D7%A9%D7%91%D7%94.jpeg) | Public domain | 2025-09-29 | Tsur Halamish | 32.2696, 34.8885 |
| [IHM פארק בהקמה 1.jpeg](https://commons.wikimedia.org/wiki/File%3AIHM_%D7%A4%D7%90%D7%A8%D7%A7_%D7%91%D7%94%D7%A7%D7%9E%D7%94_1.jpeg) | Public domain | 2025-03-14 | VELOCITY_club | 32.2850, 34.8790 |
| [IHM פארק בהקמה 2.jpeg](https://commons.wikimedia.org/wiki/File%3AIHM_%D7%A4%D7%90%D7%A8%D7%A7_%D7%91%D7%94%D7%A7%D7%9E%D7%94_2.jpeg) | Public domain | 2025-03-14 | VELOCITY_club | 32.2851, 34.8790 |
| [IHM פארק בהקמה.jpeg](https://commons.wikimedia.org/wiki/File%3AIHM_%D7%A4%D7%90%D7%A8%D7%A7_%D7%91%D7%94%D7%A7%D7%9E%D7%94.jpeg) | Public domain | 2025-03-14 | VELOCITY_club | 32.2850, 34.8790 |
| [IHM שלוליות חורף - בהקמה.jpeg](https://commons.wikimedia.org/wiki/File%3AIHM_%D7%A9%D7%9C%D7%95%D7%9C%D7%99%D7%95%D7%AA_%D7%97%D7%95%D7%A8%D7%A3_-_%D7%91%D7%94%D7%A7%D7%9E%D7%94.jpeg) | Public domain | 2025-03-14 | VELOCITY_club | 32.2562, 34.8816 |
| [IHM שלולית חורף.jpeg](https://commons.wikimedia.org/wiki/File%3AIHM_%D7%A9%D7%9C%D7%95%D7%9C%D7%99%D7%AA_%D7%97%D7%95%D7%A8%D7%A3.jpeg) | Public domain | 2025-02-16 | VELOCITY_club | 32.2562, 34.8816 |
| [IHM שמורת הדסים.jpeg](https://commons.wikimedia.org/wiki/File%3AIHM_%D7%A9%D7%9E%D7%95%D7%A8%D7%AA_%D7%94%D7%93%D7%A1%D7%99%D7%9D.jpeg) | Public domain | 2025-03-14 | VELOCITY_club | 32.2837, 34.8793 |
| [Kadima-Tzoran entrance.jpg](https://commons.wikimedia.org/wiki/File%3AKadima-Tzoran_entrance.jpg) | CC BY-SA 4.0 | 2016-12-23 | דוד שי | 32.2831, 34.8967 |
| [Kfar Netter - The clinic and the club - 1.jpg](https://commons.wikimedia.org/wiki/File%3AKfar_Netter_-_The_clinic_and_the_club_-_1.jpg) | CC BY-SA 4.0 | 2021-03-25 | Danny Gershoni | 32.2739, 34.8744 |
| [Kfar Netter - The clinic and the club - 2.jpg](https://commons.wikimedia.org/wiki/File%3AKfar_Netter_-_The_clinic_and_the_club_-_2.jpg) | CC BY-SA 4.0 | 2021-03-25 | Danny Gershoni | 32.2742, 34.8744 |
| [Kfar Netter - The mixing warehouse - 2.jpg](https://commons.wikimedia.org/wiki/File%3AKfar_Netter_-_The_mixing_warehouse_-_2.jpg) | CC BY-SA 4.0 | 2021-03-25 | Danny Gershoni | 32.2736, 34.8744 |
| [Mapeak Winter pools.jpeg](https://commons.wikimedia.org/wiki/File%3AMapeak_Winter_pools.jpeg) | Public domain | 2026-06-19 | Tsur Halamish | 32.2566, 34.8809 |
| [Neve Hadasa entrance.jpg](https://commons.wikimedia.org/wiki/File%3ANeve_Hadasa_entrance.jpg) | CC BY-SA 4.0 | 2018-06-23 | דוד שי | 32.2508, 34.8756 |
| [Neve Hadasa.jpg](https://commons.wikimedia.org/wiki/File%3ANeve_Hadasa.jpg) | CC BY-SA 4.0 | 2018-06-23 | דוד שי | 32.2513, 34.8754 |
| [Ombre Rose Cake.jpg](https://commons.wikimedia.org/wiki/File%3AOmbre_Rose_Cake.jpg) | CC BY-SA 4.0 | 2020-02-14 | CakeLovesMe | 32.2645, 34.8853 |
| [PikiWiki Israel 78386 dongi blessing in even yehuda.jpg](https://commons.wikimedia.org/wiki/File%3APikiWiki_Israel_78386_dongi_blessing_in_even_yehuda.jpg) | CC BY 2.5 | 2021-05-11 | israel zeller | 32.2696, 34.8847 |
| [PikiWiki Israel 78399 beit yechiel museum rishonim even yehuda.jpg](https://commons.wikimedia.org/wiki/File%3APikiWiki_Israel_78399_beit_yechiel_museum_rishonim_even_yehuda.jpg) | CC BY 2.5 | 2021-05-11 | israel zeller | 32.2698, 34.8857 |
| [PikiWiki Israel 78400 beit yechiel museum rishonim even yehuda.jpg](https://commons.wikimedia.org/wiki/File%3APikiWiki_Israel_78400_beit_yechiel_museum_rishonim_even_yehuda.jpg) | CC BY 2.5 | 2021-05-11 | israel zeller | 32.2698, 34.8857 |
| [PikiWiki Israel 78401 beit yechiel museum rishonim even yehuda.jpg](https://commons.wikimedia.org/wiki/File%3APikiWiki_Israel_78401_beit_yechiel_museum_rishonim_even_yehuda.jpg) | CC BY 2.5 | 2021-05-11 | israel zeller | 32.2700, 34.8861 |
| [PikiWiki Israel 78402 beit yechiel museum rishonim even yehuda.jpg](https://commons.wikimedia.org/wiki/File%3APikiWiki_Israel_78402_beit_yechiel_museum_rishonim_even_yehuda.jpg) | CC BY 2.5 | 2021-05-11 | israel zeller | 32.2700, 34.8860 |
| [PikiWiki Israel 78403 beit yechiel museum rishonim even yehuda.jpg](https://commons.wikimedia.org/wiki/File%3APikiWiki_Israel_78403_beit_yechiel_museum_rishonim_even_yehuda.jpg) | CC BY 2.5 | 11.5.2021 | israel zeller | 32.2700, 34.8859 |
| [PikiWiki Israel 78404 beit yechiel museum rishonim even yehuda.jpg](https://commons.wikimedia.org/wiki/File%3APikiWiki_Israel_78404_beit_yechiel_museum_rishonim_even_yehuda.jpg) | CC BY 2.5 | 2021-05-11 | israel zeller | 32.2700, 34.8860 |
| [PikiWiki Israel 78405 beit yechiel museum rishonim even yehuda.jpg](https://commons.wikimedia.org/wiki/File%3APikiWiki_Israel_78405_beit_yechiel_museum_rishonim_even_yehuda.jpg) | CC BY 2.5 | 11.5.2021 | israel zeller | 32.2700, 34.8860 |
| [PikiWiki Israel 78406 beit yechiel museum rishonim even yehuda.jpg](https://commons.wikimedia.org/wiki/File%3APikiWiki_Israel_78406_beit_yechiel_museum_rishonim_even_yehuda.jpg) | CC BY 2.5 | 2021-05-11 | israel zeller | 32.2700, 34.8860 |
| [PikiWiki Israel 78407 beit yechiel museum rishonim even yehuda.jpg](https://commons.wikimedia.org/wiki/File%3APikiWiki_Israel_78407_beit_yechiel_museum_rishonim_even_yehuda.jpg) | CC BY 2.5 | 2021-05-11 | israel zeller | 32.2700, 34.8860 |
| [PikiWiki Israel 78408 beit yechiel museum rishonim even yehuda.jpg](https://commons.wikimedia.org/wiki/File%3APikiWiki_Israel_78408_beit_yechiel_museum_rishonim_even_yehuda.jpg) | CC BY 2.5 | 2021-05-11 | israel zeller | 32.2700, 34.8861 |
| [PikiWiki Israel 78409 beit yechiel museum rishonim even yehuda.jpg](https://commons.wikimedia.org/wiki/File%3APikiWiki_Israel_78409_beit_yechiel_museum_rishonim_even_yehuda.jpg) | CC BY 2.5 | 11.5.2021 | israel zeller | 32.2700, 34.8861 |
| [Pizza oil painting.jpg](https://commons.wikimedia.org/wiki/File%3APizza_oil_painting.jpg) | CC0 | 2015-04-06 | Yagil Netta | 32.2743, 34.8827 |
| [Sausage oil painting.jpg](https://commons.wikimedia.org/wiki/File%3ASausage_oil_painting.jpg) | CC0 | 2014-12-30 | Yagil Netta | 32.2744, 34.8827 |
| [Sushi oil painting.jpg](https://commons.wikimedia.org/wiki/File%3ASushi_oil_painting.jpg) | CC0 | 2014-12-31 | Yagil Netta | 32.2745, 34.8825 |
| [Tel Yitzhak entrance.jpg](https://commons.wikimedia.org/wiki/File%3ATel_Yitzhak_entrance.jpg) | CC BY-SA 4.0 | 2018-06-23 | דוד שי | 32.2549, 34.8724 |
| [WikiAir Flight IL-13-09 011.jpg](https://commons.wikimedia.org/wiki/File%3AWikiAir_Flight_IL-13-09_011.jpg) | CC BY-SA 3.0 | 2013-09-15 | אסף שגיא | 32.2560, 34.8923 |
| [WikiAir Flight IL-13-09 012.jpg](https://commons.wikimedia.org/wiki/File%3AWikiAir_Flight_IL-13-09_012.jpg) | CC BY-SA 3.0 | 2013-09-15 | אסף שגיא | 32.2600, 34.8930 |
| [WikiAir Flight IL-13-09 013.jpg](https://commons.wikimedia.org/wiki/File%3AWikiAir_Flight_IL-13-09_013.jpg) | CC BY-SA 3.0 | 2013-09-15 | אסף שגיא | 32.2730, 34.8955 |
| [WikiAir Flight IL-13-09 088.jpg](https://commons.wikimedia.org/wiki/File%3AWikiAir_Flight_IL-13-09_088.jpg) | CC BY-SA 3.0 | 2013-09-15 | אסף שגיא | 32.2795, 34.8959 |
| [WikiAir Flight IL-13-09 089.jpg](https://commons.wikimedia.org/wiki/File%3AWikiAir_Flight_IL-13-09_089.jpg) | CC BY-SA 3.0 | 2013-09-15 | אסף שגיא | 32.2630, 34.8917 |
| [WikiAir Flight IL-13-09 090.jpg](https://commons.wikimedia.org/wiki/File%3AWikiAir_Flight_IL-13-09_090.jpg) | CC BY-SA 3.0 | 2013-09-15 | אסף שגיא | 32.2585, 34.8908 |
| [WikiAir Flight IL-13-09 091.jpg](https://commons.wikimedia.org/wiki/File%3AWikiAir_Flight_IL-13-09_091.jpg) | CC BY-SA 3.0 | 2013-09-15 | אסף שגיא | 32.2512, 34.8887 |
| [WikiAir IL-13-10 A006.jpg](https://commons.wikimedia.org/wiki/File%3AWikiAir_IL-13-10_A006.jpg) | CC BY-SA 3.0 | 2013-12-15 | Amos Meron | 32.2648, 34.8933 |
| [WikiAir IL-13-10 A099.jpg](https://commons.wikimedia.org/wiki/File%3AWikiAir_IL-13-10_A099.jpg) | CC BY-SA 3.0 | 2013-12-15 | Amos Meron | 32.2564, 34.8875 |
| [WikiAir IL-13-10 A100.jpg](https://commons.wikimedia.org/wiki/File%3AWikiAir_IL-13-10_A100.jpg) | CC BY-SA 3.0 | 2013-12-15 | Amos Meron | 32.2523, 34.8864 |
| [WikiAir IL-13-10 B009.jpg](https://commons.wikimedia.org/wiki/File%3AWikiAir_IL-13-10_B009.jpg) | CC BY-SA 3.0 | 2013-12-15 | Amos Meron | 32.2550, 34.8910 |
| [בית הראשונים אבן יהודה.jpg](https://commons.wikimedia.org/wiki/File%3A%D7%91%D7%99%D7%AA_%D7%94%D7%A8%D7%90%D7%A9%D7%95%D7%A0%D7%99%D7%9D_%D7%90%D7%91%D7%9F_%D7%99%D7%94%D7%95%D7%93%D7%94.jpg) | CC BY-SA 3.0 | 2013-09-26 | Gzyaniv | 32.2699, 34.8858 |
| [המגזין גלובס 27.8.1993.jpg](https://commons.wikimedia.org/wiki/File%3A%D7%94%D7%9E%D7%92%D7%96%D7%99%D7%9F_%D7%92%D7%9C%D7%95%D7%91%D7%A1_27.8.1993.jpg) | CC BY-SA 4.0 | 2022-06-25 | Ranziv5 | 32.2738, 34.8920 |
| [כפר הנוער נווה הדסה, תל יצחק - panoramio.jpg](https://commons.wikimedia.org/wiki/File%3A%D7%9B%D7%A4%D7%A8_%D7%94%D7%A0%D7%95%D7%A2%D7%A8_%D7%A0%D7%95%D7%95%D7%94_%D7%94%D7%93%D7%A1%D7%94%2C_%D7%AA%D7%9C_%D7%99%D7%A6%D7%97%D7%A7_-_panoramio.jpg) | CC BY 3.0 | Taken on 2 | ‫יודקה yudkey‬‎ | 32.2507, 34.8759 |
| [תמונה עופר ישראלי.jpg](https://commons.wikimedia.org/wiki/File%3A%D7%AA%D7%9E%D7%95%D7%A0%D7%94_%D7%A2%D7%95%D7%A4%D7%A8_%D7%99%D7%A9%D7%A8%D7%90%D7%9C%D7%99.jpg) | CC0 | 2025-11-06 | ניצהלוי | 32.2668, 34.8869 |
