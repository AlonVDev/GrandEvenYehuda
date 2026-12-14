# Photo and fact sources for describing Even Yehuda's buildings

Plan step 1 (docs/plans/buildings.md). Researcher, 2026-12-14. Read-only research: no code or data changed.

## Read this first: what I could and could not check
This session's network blocked **every** outside host I tried once (HTTP 403 from the proxy, not a site refusal):
commons.wikimedia.org, www.wikidata.org, he/en.wikipedia.org, graph.mapillary.com, images.mapillary.com, cdn.mapillary.com,
www.mapillary.com, kartaview.org, api.openstreetcam.org, api.panoramax.xyz, api.flickr.com, www.openstreetmap.org,
overpass-api.de, www.evenyehuda.muni.il, www.hadassim.org.il. I did not retry or work around any of them.
So **nothing about Mapillary, KartaView, Wikidata, Wikipedia, Flickr, Panoramax or the council pages was tested on the real town.**
Everything below that is not from the repo is from general knowledge of those services and is marked UNVERIFIED.
What I did verify is the repo's own record of Commons (docs/sources.md, data/buildings/, data/config/photo_*.json, data/reports/phase3_coverage.md).

## 1. Sources table

| Source | Coverage of Even Yehuda | Dates | Licence | Credit | Access | Effort |
|---|---|---|---|---|---|---|
| Wikimedia Commons (geosearch 5 km, already logged) | 92 files in town, **about 12 buildings** really described (11 with facts in photo_facts.json, 18 more landmark records have a photo that is unusable, aerial or uninformative). Streets: none usable | 2014-2025; most files 2018-2021 | per file: CC BY-SA 4.0 (43), CC BY 2.5 (22), CC BY-SA 3.0 (12), public domain (8), CC0 (6), CC BY 3.0 (1) | author + licence + link, per file (logged) | `commons.wikimedia.org/w/api.php` (geosearch, categories, imageinfo), image host `upload.wikimedia.org`. No token. Blocked here | Done for 92; low to add more |
| Commons, finding more | Only the 92 geosearch hits (radius 5 km from 32.268,34.880, so it includes Netanya/Kadima edge) are known. Not done: walk the categories (Category:Even Yehuda and sub-categories, Category:Hadassim, Wikidata-linked categories) and files with no geotag. UNVERIFIED how many extra exist; my guess is 20-60 more, mostly the same landmarks | - | same | same | same host | Low: one script pass over categories, then 1 hour of review |
| Mapillary | UNVERIFIED. Israel is well covered in general, and an Israeli town of this size normally has car or phone sequences on the main roads and many side streets. Real coverage must be measured with the bbox query below | UNVERIFIED (typically 2015-2024, several passes on main roads) | CC BY-SA 4.0 on the images | "Imagery (c) Mapillary contributors, CC BY-SA 4.0" plus the contributor's name per image where kept | Graph API v4 `graph.mapillary.com` needs a free client token (see 2). Images come from Mapillary's image CDN (Meta CDN, host name from the `thumb_*_url` field; UNVERIFIED which exact names). Faces and plates are auto-blurred by Mapillary, but blur is imperfect | Medium: small script, a couple of hours for the survey; reading photos is the real work |
| KartaView (ex OpenStreetCam) | UNVERIFIED; usually much thinner than Mapillary, often a few sequences per country area. Measure with a bbox query | UNVERIFIED | CC BY-SA 4.0 | "Imagery (c) KartaView contributors, CC BY-SA 4.0" | API `api.openstreetcam.org` (v2 `/2.0/photo`, `/2.0/sequence`), images on KartaView's storage hosts (names from the API response). Reads normally need no token; UNVERIFIED | Low to medium, same script as Mapillary |
| Wikidata (SPARQL / API) | Landmarks only: town, council, Hadassim, museums, synagogues, schools. Typically sparse facts (inception, architect, floors rarely) and few have an image. UNVERIFIED | - | CC0 | none needed (credit as courtesy) | `www.wikidata.org` (wbgetentities, SPARQL at `query.wikidata.org`). No token | Low |
| Wikipedia he / en | The Even Yehuda article and a few landmarks (founders' square, Rishonim museum, Dongi water tower, Hadassim). Gives history and dates, rarely floors or colours. UNVERIFIED | - | CC BY-SA 4.0 | article link | `he.wikipedia.org`, `en.wikipedia.org` REST/API. No token | Low |
| OSM tags (`image`, `wikimedia_commons`, `wikidata`, `building:levels`, `building:colour`, `roof:*`, `building:material`) | The 7 buildings in the play area already carry OSM height or levels (docs `data/README.md`). `image=*` and `wikimedia_commons=*` tags: not counted, no raw OSM on this machine (overpass blocked). UNVERIFIED but expect very few | - | ODbL | OSM credit already in game | Overpass (blocked) or an Overture/Geofabrik extract | Low |
| Council (evenyehuda.muni.il) and Hadassim (hadassim.org.il) public pages | Landmarks and institutions: council building, schools, Hadassim youth village buildings, event halls. Pages usually show official photos and build/opening dates. UNVERIFIED (blocked) | varies | Site copyright; no open licence assumed. Check terms page before use | "Photo: [site]" if ever used | Plain HTTP; hosts blocked here | Medium; reading only, no download unless terms allow |
| Malls (Kanyon Even Yehuda, Drorim Mall), schools, synagogues, businesses | Their own sites and social pages. Facts (floors, opening year, shop lists) are fine to read. Images are copyrighted; not an open licence | varies | all rights reserved unless stated | none | blocked/UNVERIFIED | Low value: use as *facts* only, look at the picture, record only the spec |
| Flickr (CC-licensed, geotagged) | UNVERIFIED. Israel has a few CC-BY photos of landmarks; unlikely to cover ordinary houses | any | per photo (use CC BY / BY-SA / CC0 filter) | per photo | `api.flickr.com` needs a free API key; blocked here | Low value |
| Panoramax | UNVERIFIED. Very new in Israel; probably nothing in the town | - | CC BY-SA 4.0 | contributor | `api.panoramax.xyz`, no token for reads; blocked | Check once, low expectation |
| Owner photo walk (later, optional) | Whatever the owner covers; the only way for most ordinary houses if street imagery is thin | - | owner's own | none | none | Owner's time |
| Google Street View / Google Maps / GovMap | OUT by their terms and by the owner's answer | - | - | - | - | - |

## 2. Mapillary access: exactly what to request
- **Token**: a Mapillary client access token (looks like `MLY|<app id>|<secret>`). Made free in a Mapillary account: Dashboard, Developers, Register application, copy the "Client Token" (the API calls it `access_token`). It is sent as `Authorization: OAuth <token>` or `?access_token=`. Read-only use is enough.
- **Hosts to allow**: `graph.mapillary.com` (API). The image files come from Meta's image CDN; the host name is in each image's `thumb_2048_url` field and is UNVERIFIED (historically `scontent-*.xx.fbcdn.net` / `*.fbcdn.net`, previously `images.mapillary.com`). After the first API call the surveyor should read the real host from that field and the lead can request exactly it. I could not test any of these.
- **How to fetch images near a facade** (UNVERIFIED, from the public API docs): `GET https://graph.mapillary.com/images?bbox=minLon,minLat,maxLon,maxLat&fields=id,captured_at,compass_angle,computed_compass_angle,geometry,thumb_2048_url,sequence,is_pano&limit=2000` with a bbox of about 40 m around the facade, then keep images whose camera is within 5-30 m of the building and whose `computed_compass_angle` points to the building (bearing from camera to the facade centre within about 40 degrees). Prefer the newest `captured_at`, drop `is_pano` unless nothing else. Coverage survey: same query over tile-sized bboxes, count by sequence and year (the API limits a bbox to a small area, so tile it).
- **Licence and rules**: images CC BY-SA 4.0 (credit contributor + Mapillary). Mapillary's API terms also apply (UNVERIFIED: attribution; no bulk re-hosting). We do not re-host or ship images, which fits.

## 3. KartaView access
Hosts: `api.openstreetcam.org` (also seen as `kartaview.org`) and the storage host(s) named in the response (UNVERIFIED). Token: none expected for reads. Calls: list photos in a bbox, group by sequence, fetch the `lth`/`proc` image URL. Licence CC BY-SA 4.0. Same facade-selection method as above.

## 4. Estimate per tier (counts from data/buildings, 2755 buildings: 45 landmark, 439 main, 2271 rest)

Today (verified from the repo): 11 landmarks have photo facts, 18 more have a Commons photo that was not usable, 16 landmarks have nothing; main 0 and rest 0 with photos.

| Tier | Today with photo spec | With Commons completion | With Commons + Mapillary (+ KartaView) | Remaining |
|---|---|---|---|---|
| Landmark (45) | 11 | 15-25 (UNVERIFIED, depends on category walk) | 35-42 (council, schools, Hadassim, malls often visible from the street) | owner photos or facts-only |
| Main street (439) | 0 | 0-5 | **220-350 (50-80%)** if Mapillary covers the main roads as expected | UNVERIFIED, measure first |
| Other (2271) | 0 | 0 | **700-1400 (30-60%)** facades visible from a street sequence; many hidden by walls and hedges, villas set back | rest gets type/area defaults |

The main and rest ranges are my estimates for a typical Israeli town, **not measured**. The first task for the surveyor is the bbox coverage count that replaces them with numbers.

## 5. Rules (to put in the surveyor's prompt)
1. Photos describe, never become textures. Only the derived spec (floors, roof, colours, materials, balconies) is stored.
2. Record no faces, no licence plates, no residents' names or house numbers tied to a person, no phone numbers. If a photo shows them, note the building from the rest of the image; do not write them down.
3. Images stay in data/raw/photos/ (gitignored), never committed, never in public/ or the build. Keep only the image id and licence in the spec's source field.
4. Every source goes in docs/sources.md (link, licence, date, credit) and the in-game credits add Mapillary / KartaView / Commons authors at "town" level ("Building descriptions derived from imagery (c) Mapillary contributors, CC BY-SA 4.0" and so on). CC BY-SA applies to the images; a spec with numbers and colours is a fact, but credit anyway.
5. Respect each site's API terms and rate limits; use a generic User-Agent; no bulk scraping beyond the bbox queries needed; stop if a host refuses.
6. Business and council/mall pages: read facts, do not download or republish images unless the terms say so.
7. Shop and sign text: real business names are fine; never a resident's name.
8. Google Street View, Google Maps, GovMap: not used, not even for a quick look.
9. Mark each spec field `photo` (seen) or `fact` (written) with the image id and capture date; older than 2020 images get lower confidence.

## 6. Recommended workflow for the surveyor
1. **Measure coverage first** (needs the Mapillary token and hosts): per tile, count images and sequences with year, per building count images within 30 m facing it. Write data/reports/photo_coverage.csv. Same for KartaView.
2. **Finish Commons**: one script over Category:Even Yehuda (+ sub-categories), Hadassim, Wikidata-linked categories and all geotagged files within 1 km of the town edge; log new files in docs/sources.md.
3. **Order**: the plan's priority list (landmark with photos, then main street with photos, then other with photos).
4. **Per building**: choose the best 1-3 images by distance, angle and date, view them, write the spec with source ids, discard the images from the working set if they show faces or plates.
5. **Facts**: Wikidata and Wikipedia first for landmarks (year, floors, architect), then council/institution pages for facts only.
6. **Pilot**: the council street at the start point, as decided; show the owner before/after.
7. **Gaps**: the unknowns list becomes the owner photo-walk list (data/reports/photo_wishlist.md already exists).

## 7. Options (for the owner to choose)
- **A. Commons only plus owner walk.** No new hosts or tokens. Nearly all ordinary houses stay default. Cheap, safe, limited: about 15-25 landmarks.
- **B. Commons + Mapillary (recommended).** One free token and one or two hosts. Likely the only route to specs for hundreds of main-street and ordinary buildings. Licence CC BY-SA with credit, images stay in data/raw.
- **C. B + KartaView + Flickr + Panoramax.** Small extra gain expected in this town, more hosts and more terms to read. Do it only if the Mapillary survey shows large gaps.

## 8. To request (through the lead, before any survey work)
- Hosts: `commons.wikimedia.org`, `upload.wikimedia.org`, `www.wikidata.org`, `query.wikidata.org`, `he.wikipedia.org`, `en.wikipedia.org`, `graph.mapillary.com`, the Mapillary image CDN host named in the API response (probably a `*.fbcdn.net` name), `api.openstreetcam.org`, `kartaview.org` (and its image storage host from the response).
- Token: one free Mapillary client token (`MLY|...`), asked from the owner through a secure form. KartaView, Commons, Wikidata, Wikipedia need none.
- Optional and later: `api.flickr.com` (free API key), `api.panoramax.xyz`, `www.evenyehuda.muni.il`, `www.hadassim.org.il` (by-hand check of their terms pages).
- By-hand check the owner could do now: open Mapillary's map at Even Yehuda and see whether the green lines cover the main roads and side streets, and which years; same on kartaview.org; read the council site's terms page.
