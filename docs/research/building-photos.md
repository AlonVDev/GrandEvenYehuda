# Photo and fact sources for describing Even Yehuda's buildings

> **Update 2026-12-15:** the owner received explicit permission from the Survey of Israel to use GovMap for this game (CLAUDE.md, "Permits"; docs/permits/). Statements below that GovMap cannot be used are superseded.

Plan step 1 (docs/plans/buildings.md). Researcher, 2026-12-14, second pass with network access.
Read-only research: no code or data changed. Test downloads and query results are in the scratchpad, not the repo.

**Decision from the owner (via the lead): Mapillary is dropped.** The owner checked by hand: no Mapillary imagery inside Even Yehuda, only on Route 4 and Route 553 outside the town. No token will be requested. The first draft of this file recommended Mapillary; that is withdrawn.

Marks: MEASURED = I ran it this session. UNVERIFIED = not checked (reason given).

## 1. Sources table (what actually covers the town)

| Source | Coverage of the town | Dates | Licence | Credit | Access | Effort |
|---|---|---|---|---|---|---|
| Wikimedia Commons, category walk (Even Yehuda, all sub-categories, Hadassim, Hadassim water tower) | MEASURED: 309 files reached by categories, 113 of them are one category (American school, Kfar Shemaryahu campus, outside the town) so about 196 relevant. Plus 105 geotagged files in the play-area box (a 5 km geosearch hit its 500-file cap, so the box count may be slightly low). 53 files are in both. Union about 250 files, of which most are signs, museum interiors, aerials, events and portraits | 2014-2025, most 2018-2021 | per file: CC BY-SA 4.0, CC BY 2.5 (PikiWiki), CC BY-SA 3.0, public domain, CC0 (counts for the 92 logged files are in docs/sources.md) | author + licence + link per file | `commons.wikimedia.org/w/api.php`, images from `upload.wikimedia.org`. No token. Rate limit: HTTP 429 after a burst, so keep requests slow | Low |
| Wikidata | MEASURED: 3 items located in Even Yehuda: Rishonim museum (Q20501921), American international school (Q7966873), Hadassim youth village (Q12408533). None has floors, architect or inception. 66 items within 4 km are mostly other towns, roads, prisons, malls in Netanya | - | CC0 | courtesy | `query.wikidata.org` (SPARQL), `www.wikidata.org` | Low, but gives almost no building facts |
| Wikipedia he/en | MEASURED: he article "Even Yehuda" (8k characters) gives history and founding dates, no building specs. he geosearch within 3.5 km: the town, Rishonim museum, American school, Hadassim, Dror school, Bnei Dror, Hadassim reserve, no other buildings. Rishonim museum article is empty (0 characters) | - | CC BY-SA 4.0 | article link | `he.wikipedia.org`, `en.wikipedia.org` | Low, little value for floors/roofs |
| OSM tags in the town box | MEASURED (api.openstreetmap.org, 2916 buildings): `building:levels` 6, `height` 1, `name` 16, `wikidata` 1 (Rishonim museum), `image` 1 on a building (sports hall, Commons file) and 3 `image` tags on other features (Commons "IHM" files, a Wikimedia Israel project). `building:colour`, `building:material`, `roof:shape`, `wikimedia_commons`, `mapillary`: 0 | - | ODbL | OSM credit (already in game) | api.openstreetmap.org map call (bbox under 0.25 square degrees). overpass-api.de refused here (see 4) | Done |
| KartaView | MEASURED (api.kartaview.org, 576 bbox-grid queries, 100 m radius, 2026-12-14): at least 265 photos in 13 sequences inside the town box, about 7.7 km of road covered. Captured 2018-02 (80 photos), 2022-04 (58), 2025 (127: March, June, August). All marked BLURRED (faces/plates auto-blurred). Only 29 of 2914 OSM buildings in the box have a photo within 30 m and 85 within 50 m; the sequences are mostly long through-roads, so this is facade-visible coverage of roughly 1-3%. The API returns one photo per sequence per query, so counts are from a dense grid and are a lower bound on photos, not on road length | 2018, 2022, 2025 | CC BY-SA 4.0 (per KartaView) | "Imagery (c) KartaView contributors, CC BY-SA 4.0" | `api.kartaview.org/2.0/photo/?lat=&lng=&radius=` (radius 1-500 m, no token for public photo reads). Image files are on `storage13.openstreetcam.org` (and probably other `storageNN.openstreetcam.org` hosts): refused here (tried once), so I could not view an image. Sequence details need a login ("Restricted access") | Low to fetch; small value |
| Panoramax | MEASURED: zero pictures in a 15 km by 17 km box around the town (api.panoramax.xyz search, bbox 34.80-34.95, 32.20-32.35). The same query returns pictures in Tel Aviv, so the service and query work | - | CC BY-SA 4.0 | contributors | `api.panoramax.xyz`, no token | Nothing to use |
| Flickr (CC, geotagged) | NOT MEASURED. `api.flickr.com` answers but needs a free API key (the test call said "Invalid API Key") | - | per photo | per photo | a Flickr API key (free) | Low expected value: few photos in this town |
| Council site (evenyehuda.muni.il) | NOT CHECKED. Both names are now on the allowed list, but the proxy answers 502 "connect_unreachable" (no public DNS or host down), so the site and its terms are unreadable from here. This is not a block I can fix by allowing hosts | - | UNVERIFIED | - | host blocked | By hand, see section 5 |
| Hadassim site (www.hadassim.org.il) | MEASURED: home page loads (30 kB); footer only says "(c) 2026"; I found no terms or privacy page link on the home page. Treat the images as all rights reserved. Use the site for facts only (what the buildings are), never download images | - | none stated | none | reachable | Low value |
| Malls, schools, synagogues, businesses | NOT CHECKED (not in the allowed list). Their images are copyrighted; read as facts only | - | - | - | - | - |
| Owner photo walk (later) | Only the owner's pictures; the only source that can reach ordinary houses | - | owner's | none | none | Owner's time |
| Mapillary | DROPPED by the owner (no imagery in town) | - | - | - | - | - |
| Google Street View / Maps, GovMap | OUT by their terms | - | - | - | - | - |

## 2. What the Commons walk found that was not already logged
Categories with building content: Yechiel house (34 files, same as before plus info signs), water reservoir and Dongi well (19), Founders' Square (13, PikiWiki series 97231-97242, probably not geotagged, so the geosearch missed them), guard house (13), Leumi bank (9), Itamar garden (9), council building (8), Gan HaBanim (6), main synagogue (5), Becher Garden (4), Gili Square (3), "Heritage sites in Even Yehuda" (4 PikiWiki photos 60811-60815), Even Yehuda water tower (PikiWiki 64015), Hadassim water tower (PikiWiki 59069-59071), American school (2 in town), Council for Conservation of Heritage Sites signs (20 info-sign photos, many with archival photos of people: low use, faces risk). Hadassim category: 11 files, mostly JNF/archival photos and architectural plans (ZKluger collection), one Hadassim photo. Not found: any photo of an ordinary street, apartment block or villa.

Conclusion: Commons adds perhaps 3-6 new buildings (Founders' Square drum area, two water towers, Gan HaBanim/Becher garden structures, heritage-site photos) to the 11 already described. It will never describe ordinary houses.

## 3. Estimate per tier (counts from data/buildings: 45 landmark, 439 main street, 2271 other)

| Tier | Today with photo spec | Realistic with everything open and measured | How |
|---|---|---|---|
| Landmark (45) | 11 | 15-20 | Commons walk, two water towers, institution pages for facts, owner walk for the rest |
| Main street (439) | 0 | 10-40 | KartaView gives a photo within 30 m of 29 buildings town-wide (85 within 50 m), mostly on through-roads; Mapillary and Panoramax have none. The owner walk is the only real lever |
| Other (2271) | 0 | 0 | defaults by type and neighbourhood, plus OSM levels where tagged (6 buildings) |

So: **no open street-level source covers the town streets; KartaView touches about 1-3% of buildings**. The big lever is the owner's photo walk (section 6), and OSM `building:levels` plus the existing aerial/footprint rules for defaults. KartaView is now measured: a small help, not a source for the town.

## 4. Hosts: tried, result
- Worked: commons.wikimedia.org, upload.wikimedia.org (redirects), www.wikidata.org, query.wikidata.org, he.wikipedia.org, en.wikipedia.org, api.panoramax.xyz, www.hadassim.org.il, api.openstreetmap.org, kartaview.org (web app only), api.flickr.com (needs key). graph.mapillary.com answers HTTP 500 without a token (moot now).
- Now working: api.kartaview.org.
- Refused (proxy 403, tried once, not worked around): `storage13.openstreetcam.org` (KartaView image files; other `storageNN.openstreetcam.org` names likely), api.openstreetcam.org, overpass-api.de.
- Allowed but unreachable (proxy 502, host has no public answer): evenyehuda.muni.il, www.evenyehuda.muni.il.
- To request only if KartaView images are wanted: `storage13.openstreetcam.org` (and any other storage host named in the results). No tokens are needed for any source that is left. A Flickr key is optional and low value.

## 5. Rules
1. Photos describe, never become textures. Only the derived spec (floors, roof, colours, materials, balconies) is stored.
2. Record no faces, no licence plates, no residents' names or phone numbers. Heritage info signs often carry archival photos of people: use the building facts, not the people.
3. Images stay in data/raw/photos/ (gitignored), never committed, never shipped. The spec keeps only the file title and licence.
4. Every source goes in docs/sources.md and is credited in the game (Commons authors and licences by file; OSM already credited).
5. Polite use: a generic User-Agent, slow requests (Commons returned 429 after a burst), nothing against a site's terms. Council and Hadassim pages: read facts only, no image downloads, unless their terms say otherwise. Terms of the council site are unread (host blocked): the owner can check its footer or "terms of use" page by hand.
6. Real shop names on signs are fine; never resident names.
7. Google Street View, Google Maps and GovMap are not used.

## 6. Recommendation and surveyor workflow
Options for the owner:
- **A. Commons + facts + defaults only.** No new hosts. 15-20 landmarks get photo specs, everything else uses rules. Cheapest, honest.
- **B (recommended). A plus the owner's photo walk** for the main streets, in the order of data/reports/photo_wishlist.md (council street first, as decided). This is the only way to reach the 439 main-street buildings. The surveyor reads each batch of the owner's photos and writes specs.
- **C. B plus KartaView** (measured: 29 buildings within 30 m of a photo). Needs the image host `storage13.openstreetcam.org`. Gain is small: use it to check or add to a few main-street buildings.

Surveyor workflow:
1. Finish the Commons set: fetch the roughly 25 building-relevant new files listed in section 2 (slowly), check faces and plates, log in docs/sources.md.
2. Write landmark specs from photos plus Wikipedia/Wikidata facts; use OSM `building:levels` (6 buildings) as given.
3. Pilot street with the owner's photos once available; show before/after.
4. Rank everything else by the priority list; unknowns become the owner's walk list.
5. KartaView: only if its image host is allowed; the 29 + 85 near-photo buildings are listed from the measured grid (scratchpad, regenerate with the 2.0/photo grid query).

## 7. Street-level views of Routes 4 and 553 (decor ring, low priority)
Mapillary has imagery there (owner's check) but is dropped. No open alternative measured: Panoramax has nothing in the 15 km box; Commons has no street views; KartaView has sequences on through-roads (the ones measured above include road sections at the town box edge, not separated by road number). For decor-ring roadsides the existing OSM and aerial rules are enough; if street views are ever wanted there, the owner's decision to re-allow Mapillary for Routes 4/553 only would be the cheapest route (a token would then be needed).
