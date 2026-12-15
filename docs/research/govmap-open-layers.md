# GovMap layers vs open downloads for Even Yehuda

> **Update 2026-12-15:** the owner received explicit permission from the Survey of Israel to use GovMap for this game (CLAUDE.md, "Permits"; docs/permits/). Statements below that GovMap cannot be used are superseded.

Date: 2026-12-13. Researcher. No data downloaded; no GovMap content read beyond its landing page.

## Method and limits
- GovMap (govmap.gov.il) is a script-driven page. Its landing page exposes no layer list to a plain read, and reading the catalogue panel would need clicking through the map UI. I stopped there to stay inside its terms (no extraction). So the "GovMap layer name" column below is general knowledge of what GovMap hosts (about 340 layers from 45+ bodies per a third-party guide, unverified), not a verified catalogue. A person can read the layer menu themselves.
- Open sources were checked through the public data.gov.il catalogue API (publisher: Survey of Israel / Israel Mapping Center, 117 datasets) and by keyword search.
- data.gov.il portal terms: https://data.gov.il/he/terms-of-use (copy, derive, public use; credit; no implied endorsement). Many Survey of Israel datasets have an empty licence field. The portal terms are the working licence (same basis as the canopy layer already in use).

## Table
| Theme | GovMap layer (likely) | Open source (link) | Licence | Format | Date | What it adds vs now |
|---|---|---|---|---|---|---|
| Parcels (gush/helka) | Parcels, blocks | New Cadastre: https://data.gov.il/dataset/modern-cadaster (ZIP ~448 MB, whole country, updated daily). Old: https://data.gov.il/dataset/shape (~667 MB) | "Other (Open)" | ZIP (GIS layers, ArcMap variant too) | updated 2026-12-12 | Plot boundaries: fences, garden edges, plot-based ground and lawn, more accurate building-to-plot grouping. Not in OSM. |
| Aerial imagery | Orthophoto | Aerial photo 2015, 2 m, sheet Netanya: https://data.gov.il/dataset/ntn (also ksb Kfar Saba, hdr Hadera, rsh). ZIP URL: https://e.data.gov.il/dataset/583a907a-1d6c-4d44-b384-575fd6f26c0e/resource/7d27b330-0d4b-43c8-bdc6-f23c641ba97f/download/ntn.zip | none stated (portal terms) | ZIP (size not shown) | imagery 2015, 2 m | Ground colour for fields, lawns, bare land and sand; tells where green areas are. Old and coarse; not for tracing buildings. |
| Trees | Tree canopy | https://data.gov.il/dataset/nationalcanopytrees | Other (Open) | ZIP ~359 MB | 2021 aerials, 2023 | Already in use. |
| Roads | Roads | Road layer with coordinates: http://mapi.gov.il/professionalinfo/softwaretodownload/documents/datagov/roadLIsr.xml (dataset 931). National road numbers: https://data.gov.il/dataset/roadnumbers | 931: none, flagged not open; roadnumbers: CC BY | XML; SHP/KML | 931 created 2015 | Little. OSM roads are better and newer. roadnumbers only labels main roads (e.g. 4, 444, 5). |
| Street names | Streets | Israel Streets List: https://data.gov.il/dataset/321 (Population Authority) | none stated | CSV, XML, XLSX | not shown | Official Hebrew street name spellings per locality (no geometry). Useful to check OSM names. |
| Settlement name data | Place names | Geographic names book 1997: https://data.gov.il/dataset/1997 ; settlement points: dataset setl-mid-point | Other (Open) | ZIP ~41 MB; CSV | 2024 | Marginal (old names, field names). |
| Public buildings | Schools etc. | School list: dataset `school` (CSV); parking lots: dataset `parkinglots` (CSV); yeshivot, academic (CSV) | none / Other (Open) | CSV | 2023 | Lists, mostly no coordinates in the metadata; unverified. OSM POIs likely cover schools already. |
| Building footprints, heights, floors | Buildings (MAPI topographic layer) | None found for Even Yehuda. Only Beer-Sheva municipality publishes building outlines (https://data.gov.il/dataset/buildings-br7). Survey of Israel topographic building layers are not on the portal. | n/a | n/a | n/a | Nothing open. Keep OSM footprints plus the existing rule-based heights. |
| Addresses with house numbers | Addresses (points) | None found open as points. | n/a | n/a | n/a | Nothing open. |
| Land use / planning | Plans (Mavat) | Not found for Even Yehuda on the portal (only Beer-Sheva zoning). | n/a | n/a | n/a | Nothing open. |
| Sports fields, parks | Parks, open space | Nothing national found. OSM leisure tags already used. | n/a | n/a | n/a | Use imagery/canopy to check OSM parks. |
| Elevation | Not asked | Copernicus DEM (already in use) | | | | |

Searches for buildings, addresses and parcels by Hebrew keywords on data.gov.il returned no other Israel-wide geographic building or address layer. I only skimmed partial lists of results (the API output was truncated), so a missed dataset is possible.

## Options
1. Add parcels only (modern-cadaster). Trade-off: 448 MB download for the whole country (dev-only, filter to Even Yehuda with GDAL, ship a few hundred KB). Gives real plot lines; no visual change unless the coder uses them. Cheapest real gain.
2. Parcels plus the 2015 Netanya orthophoto (2 m). Adds a ground-colour map (grass, fields, dirt). Trade-off: 2015 is a decade old, 2 m is blurry, the Netanya sheet may only partly cover the town (the Kfar Saba sheet may also be needed), the file may be large and the georeferencing is not described in the metadata (portal flags it non-geographic); recolouring ground from it is inferred data, not a trace. Also needs a Survey-of-Israel-style credit.
3. Stay as is (OSM, DEM, canopy, Wikimedia). Trade-off: no work, no risk, but no plot boundaries and a flat ground colour. Building heights stay guesses; no open source exists for them.

## Recommendation
Option 1 first (parcels from modern-cadaster). Then option 2 only if the owner wants varied ground colour; try the Netanya sheet and check coverage and file size before committing. Do not wait on footprints, heights, floors or addresses: no open source exists, and GovMap's terms rule out getting them there.

## Open questions for the owner
- Is a GovMap layer menu check by the owner (reading names only) wanted, to confirm whether any building-height layer exists? Even if it exists, it is not downloadable under GovMap terms.
- Approve a dev-only download of modern-cadaster (~448 MB) into data/raw/? data.gov.il blocks scripted downloads, so the owner would need to download it in a browser, as for the canopy layer.
- Is the 2015 2 m orthophoto good enough to want, or skip imagery?
- Should a request to the Survey of Israel for building heights be considered? (Decisions currently say no for v1.)
