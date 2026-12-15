# Tree positions and canopy from imagery: what we may use

> **Update 2026-12-15:** the owner received explicit permission from the Survey of Israel to use GovMap for this game (CLAUDE.md, "Permits"; docs/permits/). Statements below that GovMap cannot be used are superseded.

Date of research: 2026-12-13. Question: which satellite or aerial imagery source can we legally use to place real trees in Even Yehuda for a free public game? Nothing was downloaded; only terms pages, catalogue metadata and API metadata were read.

## Short answer

GovMap imagery itself: NO. Its terms forbid exactly what we would do, and the 2026-12-13 rejection was correct.
But the same agency (Survey of Israel, "MAPI") publishes a ready-made, openly licensed **national tree canopy layer** on data.gov.il, derived from its own 2021 aerial photos. That gives the owner what he asked for (Survey of Israel aerial imagery, high quality) legally, and with no permission request. Recommended: Option A below.

## 1. GovMap / Survey of Israel

### 1a. GovMap terms of use (the imagery in the viewer)
Source: the "תנאי שימוש" panel of https://www.govmap.gov.il/ (menu, bottom list), read 2026-12-13. Key clauses (Hebrew original, short quotes):

- Copyright is reserved: "אין להעתיק, להפיץ, להוציא לאור, להציג או לפרסם את החומר המוגן, ללא הסכמה מראש ובכתב של מנכ"ל המרכז למיפוי ישראל" (no copying, distributing, publishing or displaying without prior written consent of the MAPI director).
- No commercial or non-personal use: "אין לעשות כל שימוש מסחרי ו/או שאינו אישי או פרטי במידע" (no commercial use and no non-personal or non-private use); MAPI "may condition approval on payment".
- No scraping, and no use for machine learning: "אין לעשות שימוש באתר ... לתהליכי לימוד מכונה פיתוח אלגוריתם לבינה מלאכותית וכו, אלא בהסכמת המרכז בכתב ומראש".
- No bulk download: "הורדה מותרת רק לשימוש אישי ולא מסחרי"; downloading many maps/layers for analysis is banned without written approval.
- Screenshots: "חל איסור מוחלט על ביצוע צילומי מסך של תכני האתר" (absolute ban), with a narrow personal/educational exception.
- "Re-stitching": no databases built on site content, no mixing site data with other sources to make new content, without written approval.
- Only carve-out: media outlets may show a map for an event or place with the credit "המפה באדיבות המרכז למיפוי ישראל", no commercial ads inside the map frame.

Verdict: deriving tree positions from GovMap orthophotos (by screenshot, tile download or API) and shipping them in a public game is **not allowed without written approval from the MAPI director**. A public free game is not "personal or private" use. This confirms the earlier rejection. The GovMap terms say nothing about an open-data licence for the imagery.

Also read but not usable: a Survey of Israel gov.il service "request a licence to publish a MAPI product" (https://www.gov.il/he/service/license-for-advertising-product-survey-of-israel) exists; the page returned 403 to our fetch, so we did not read its conditions. Decisions.md already says no data requests to Survey of Israel for v1.

Imagery date: GovMap's own terms give none (dates are in per-layer metadata we could not open without the viewer). The open canopy layer below states 2021 aerial photos.

### 1b. Survey of Israel open data on data.gov.il (the useful find)
Dataset: "מיפוי חופות עצים - מאגר גיאוגרפי לאומי" (National tree canopy mapping, national geographic database).
- Page/API: https://data.gov.il/dataset/nationalcanopytrees (API: https://data.gov.il/api/3/action/package_show?id=nationalcanopytrees)
- Publisher: המרכז למיפוי ישראל (Survey of Israel). Created 2023-02-06, last modified 2023-09-12, resource file dated 2023-03-23.
- Description (from the API, translated): a geographic file with the outline of all tree canopies in Israel. "The canopy layer was created by a machine-learning model run on MAPI's **2021 aerial photos**, to identify canopies in the **built-up areas of local authorities**." Even Yehuda is a local council, so it should be covered; **not verified** (the file is 358.8 MB ZIP, "NationalCanopyTreesV2.zip", and we were told not to download).
- Licence field on the dataset: "Other (Open)" (id `other-open`, listed as open-definition conformant in https://data.gov.il/api/3/action/license_list). No dataset-specific licence file is attached.
- The portal's own licence applies, since none other is attached. Source: https://data.gov.il/he/terms-of-use (updated 2025-08-30), which says "ככל שלמאגר מידע מוצמד רישיון שימוש השונה ... יגבר הרישיון המוצמד" (a licence attached to the dataset wins, otherwise this one applies). Key text:
  - "אתה רשאי להעתיק את המידע, להפיץ אותו, להעמיד אותו לרשות לציבור, לשדר אותו, לבצע שינויים טכניים במידע וליצור ממנו יצירות נגזרות בכל מדיום או פורמט. אתה רשאי לעשות שימוש במידע באופן מסחרי ובאופן שאינו מסחרי." (copy, distribute, derive, commercial and non-commercial all allowed)
  - Worldwide, royalty-free, perpetual, non-exclusive.
  - Credit: "בשימוש במידע, עליך לציין את מקור המידע" (state the source of the data).
  - Prohibited: misleading display or distortion; unlawful use; harming a person's privacy, including by cross-referencing with other data; implying state endorsement ("העדר גושפנקא או חסות").
  - Provided "as is".
  - The licence excludes third-party rights the office may not release, and the state emblem/logos.
- Fit with our rules: licence allows use in a public game (CLAUDE.md rule). Canopy polygons are tree crowns, not residents' names, faces or plates. Privacy clause: placing generic trees is fine; we should not publish anything that identifies a person.
- Open check for the owner/map teammate: the "Other (Open)" label is a generic tag, and the dataset page itself shows no attached licence text; the general portal licence is our basis. If a lawyer-level certainty is wanted, ask data.gov.il / MAPI support to confirm (a one-line email, not a data request).
- Caveat on the data: the canopy layer is **polygons of canopy**, not tree points. Single trees on streets and in gardens that do not touch neighbours appear as separate blobs; touching crowns merge. Tree count must be estimated (split by area, or local maxima inside a polygon). Canopy size comes free from the polygon area. Accuracy is that of an ML model on 2021 photos, uncounted here. Tree height is not given.

Suggested credit line: "Tree canopy: Survey of Israel (המרכז למיפוי ישראל), National Tree Canopy dataset, data.gov.il, from 2021 aerial photos". The licence also says to tag the date of the data; add "data from 2023".

## 2. Open alternatives

| Source | Resolution | Single trees in town? | Licence | Credit | Free? | Link |
|---|---|---|---|---|---|---|
| Meta + WRI High Resolution Canopy Height Maps | 1 m pixels, height in metres, from Maxar imagery (credit says "(c) 2016 Maxar"; the S3 files carry per-tile observation dates) | Yes mostly: 1 m canopy height shows individual large crowns and heights. Small trees blur; Mediterranean town density is mid-quality. Imagery up to 2016-2020, older than the 2021 MAPI photos. | CC BY 4.0 | Cite "Meta and World Resources Institude (WRI) - 2024. High Resolution Canopy Height Maps (CHM)." (their spelling) and imagery "(c) 2016 Maxar" | Yes (AWS Open Data, no account) | https://registry.opendata.aws/dataforgood-fb-forests/ |
| ESA WorldCover 2021 v200 | 10 m land cover class (tree cover, built-up, etc.) | No. A 10 m pixel cannot show a single tree; at best it flags tree-covered zones. | CC BY 4.0 | "(c) ESA WorldCover project / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium" | Yes | https://worldcover2021.esa.int/download and https://registry.opendata.aws/esa-worldcover-vito/ |
| Sentinel-2 (NDVI) | 10 m | No (same limit as WorldCover; only green-zone masks) | Copernicus free, full and open data policy; PDF legal notice at https://sentinels.copernicus.eu/documents/247904/690755/Sentinel_Data_Legal_Notice (we could not extract its text; the attribution wording above is the one ESA publishes) | "Contains modified Copernicus Sentinel data [year]" | Yes | same |
| Esri World Imagery | ~0.3-1 m | Pixel-wise yes, legally no | "This work is licensed under the Esri Master License Agreement" (item https://www.arcgis.com/home/item.html?id=10df2279f9684e4a9f6a7f08febac2a9, "Esri, Vantor, Earthstar Geographics, and the GIS User Community"). The item says it is not intended for exporting tiles; we did not read the full MLA. Esri's use for deriving data in a public product is not granted by anything we found. | n/a | Viewing yes; deriving no clear right | listed |
| Bing Maps aerial | ~0.3 m | Pixel-wise yes, legally no | Bing Maps Platform terms list as prohibited "tracing or extracting features from Microsoft's maps" (https://www.microsoft.com/en-us/maps/bing-maps/product/terms-may-2018, quoted via search result). The OSM wiki says Bing's special permission covers only tracing for OSM, not other use (https://wiki.openstreetmap.org/wiki/Bing_Maps) | n/a | No for our use | listed |

Esri and Bing: both are out. Their permissions are for viewing or OSM editing, not for deriving data for a separate game.

## 3. Options

### Option A (recommended): Survey of Israel national canopy polygons (data.gov.il)
- What: download the 359 MB ZIP once (dev-only, gitignored), clip to the town boundary plus margin, turn each polygon into 1 or more tree records (position, crown radius), write into the chunk files as `trees[]`.
- Pros: the owner's wish fulfilled (Survey of Israel aerial photos, 2021, very sharp); licence explicitly allows derivatives and public use; credit is one line; polygons give true crown sizes; best match to the real street trees. No permission needed.
- Cons: polygons, not points (need a rule to split merged crowns); ML errors (shadows, roofs, shrubs counted as trees); no height; coverage of Even Yehuda must be checked after download (description says "built-up areas of local authorities"); one dataset-level licence text is the generic "Other (Open)" so credit wording should stay generous.
- Cost: free. Work: a small Python/GDAL/shapely script (those are already approved dev tools). Download needs the owner's OK per the "download" rule, if the team lead has not given it.

### Option B: Meta/WRI 1 m canopy height map
- What: pull only the tiles around Even Yehuda from the open AWS bucket (a few MB), find local height maxima as tree points, use height for crown scale.
- Pros: CC BY 4.0 is a clean, standard licence; gives height; point-style trees by peak detection; a tiny download.
- Cons: older imagery (credit says 2016 Maxar); known to under-detect small trees in cities; fiddly maxima detection merges or splits crowns; lower fidelity than Option A for gardens. Less aligned with the owner's request.
- Best used as the fallback or to add height to Option A trees.

### Option C: Coarse masks only (WorldCover 10 m, Sentinel-2 NDVI) and scatter trees procedurally
- Pros: lightest; legally trivial; works everywhere.
- Cons: cannot see single trees; trees would be randomly placed in green zones, not "real"; does not meet the stated goal.
- Use only if A and B fail.

Not an option: GovMap, Esri, Bing (legal reasons above).

### Recommendation
Do A. Use B only to attach tree heights if A looks too flat. Skip C unless both fail. Credit text for the in-game credits screen (add to docs/sources.md when the map teammate uses it): Survey of Israel / data.gov.il canopy layer (2021 aerial photos, published 2023), plus Meta/WRI if B is used.

## Open questions for the owner
1. OK to download the 359 MB canopy ZIP (dev-only, not shipped)? This is the single check that tells us whether Even Yehuda is covered.
2. Is "Other (Open)" plus the portal licence enough legal comfort, or should we email data.gov.il/MAPI to confirm in writing? (This is a licence confirmation, not a data request; decisions.md says no data requests to Survey of Israel for v1, so we need his OK.)
3. Does he want exact tree locations, or is a "realistic tree density with the right crown sizes" enough? Polygons give the latter more reliably than the former.

## Not checked
- The Survey of Israel licence-request page (403) and the full Esri Master License Agreement.
- The Copernicus legal notice text (PDF could not be extracted here); the attribution wording is from the ESA WorldCover page.
- Even Yehuda coverage inside the canopy ZIP; actual accuracy of the ML polygons.
