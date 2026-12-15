# Can we download GovMap's aerial photos? Official routes only

> **Update 2026-12-15:** the owner received explicit permission from the Survey of Israel to use GovMap for this game (CLAUDE.md, "Permits"; docs/permits/). Statements below that GovMap cannot be used are superseded.

Date: 2026-12-14. Researcher. Nothing downloaded. No tiles, screenshots or scraping.

## Method and limits (read first)
- Every Israeli government host is blocked in this sandbox: data.gov.il, www.gov.il, www.govmap.gov.il, api.govmap.gov.il (proxy answered 403 "not allowed by this session's network settings"). I tried each once and stopped. Web search also returned almost nothing from these sites.
- So below, "verified" means quoted in an earlier report (docs/research/tree-imagery.md, read 2026-12-13, or govmap-open-layers.md). Everything else is marked UNVERIFIED and comes from search-result snippets only. Owner steps are given for each.
- Search snippets carry no direct quotes from the sites, so I quote only the earlier reports' text.
- If the owner wants me to read these pages, the hosts data.gov.il, www.gov.il, www.govmap.gov.il and api.govmap.gov.il must be allowed for the session. Do not allow them just to bulk-fetch imagery.

## Route 1: GovMap viewer (screenshots, tile saving, bulk download)
- Link: https://www.govmap.gov.il/ ("תנאי שימוש" panel).
- Terms (verified, quoted in tree-imagery.md section 1a, read 2026-12-13):
  - "אין להעתיק, להפיץ, להוציא לאור, להציג או לפרסם את החומר המוגן, ללא הסכמה מראש ובכתב של מנכ"ל המרכז למיפוי ישראל" (no copying, distributing, publishing or displaying without prior written consent of the MAPI director).
  - "אין לעשות כל שימוש מסחרי ו/או שאינו אישי או פרטי במידע" (no commercial or non-personal/non-private use).
  - "הורדה מותרת רק לשימוש אישי ולא מסחרי" (download only for personal, non-commercial use); many maps/layers for analysis banned without written approval.
  - "חל איסור מוחלט על ביצוע צילומי מסך של תכני האתר" (absolute ban on screenshots; narrow personal/educational exception).
  - No machine-learning or algorithm use without prior written consent.
- Verdict: not a route. Sampling colours from viewer imagery, even for a private game, is a derived database built from site content. The "personal use" wording is about one person's own copy, not feeding it into a game shared with friends. Whether a friends-only game counts is a legal call I will not make; the safe reading is no.
- Does the viewer have a download/export button for aerials? UNVERIFIED. I could not open the viewer. GovMap does have a print/export-map function (general knowledge); output is a map image for personal use, subject to the terms above. Not suitable for Even Yehuda at scale.

## Route 2: Official GovMap API (owner's token request is pending)
- Link: https://www.govmap.gov.il/apiManagement (token request); docs at api.govmap.gov.il (UNVERIFIED, blocked).
- Terms on caching/saving tiles: UNVERIFIED. I could not read the API terms. Search found only a third-party note that API access needs registration.
- What we already decided (decisions.md 2026-12-13): live display only, never saving or extracting. That stays the working assumption. The API is a map-display widget with a domain token; its purpose is live display, so I expect (not verified) that it forbids caching.
- Use: mini-map background showing live aerials. This does NOT give us pixels to sample for roof/ground colours.
- Owner action: when the token arrives, open the API terms page in the browser and check for words about caching, storing, offline use, and derived data. Paste the relevant paragraph to the lead. Effort: 10 minutes, by hand.
- Cost/time: free; approval pending.

## Route 3: Survey of Israel open data on data.gov.il (the real download route)
- Dataset: Aerial photo 2015, 2 m, sheets "ntn" (Netanya), also "ksb" (Kfar Saba), "hdr" (Hadera), "rsh".
  - https://data.gov.il/dataset/ntn
  - ZIP: https://e.data.gov.il/dataset/583a907a-1d6c-4d44-b384-575fd6f26c0e/resource/7d27b330-0d4b-43c8-bdc6-f23c641ba97f/download/ntn.zip
- Years and resolution: 2015, 2 m (from govmap-open-layers.md, from the catalogue API; I could not re-check). File size and georeferencing format not shown in the metadata. Whether Even Yehuda is in "ntn" or "ksb" is UNVERIFIED: the town is at about 32.26 N, 34.89 E, near the border of both sheets, so check both.
- Terms (verified, tree-imagery.md, https://data.gov.il/he/terms-of-use updated 2025-08-30): "אתה רשאי להעתיק את המידע, להפיץ אותו, להעמיד אותו לרשות לציבור, לשדר אותו, לבצע שינויים טכניים במידע וליצור ממנו יצירות נגזרות בכל מדיום או פורמט. אתה רשאי לעשות שימוש במידע באופן מסחרי ובאופן שאינו מסחרי." Credit: "בשימוש במידע, עליך לציין את מקור המידע". A licence attached to the dataset overrides this; many Survey of Israel datasets have none attached (empty licence field), so the portal terms apply (same basis as the canopy layer already used). I did not re-read the ntn dataset's licence field today.
- Allowed to save and use in a private game: yes, under the portal terms, with credit to Survey of Israel / MAPI.
- Owner by hand? Yes. data.gov.il blocks scripted downloads (as with the canopy ZIP). Steps: open https://data.gov.il/dataset/ntn in a browser, press download on the ZIP resource, save to data/raw/orthophoto/ntn.zip. Repeat for dataset "ksb". Then tell the lead the sizes. Effort: about 10 minutes plus download time.
- Quality limits: 2015, 2 m ground sampling means a 10 m house is 5 pixels; roof colour sampling is rough and there are no sharp ground textures. Not suitable for ground textures; fine for coarse ground colour and rough roof colour.

## Route 4: Newer or sharper years on data.gov.il / mapi.gov.il
- Search found no other Survey of Israel orthophoto dataset on the open portal (UNVERIFIED; search engine returned no data.gov.il pages, and the earlier catalogue check listed only the 2015 sheets and the 2021-derived canopy layer).
- Related (verified): the 2021 aerials are not published, only the canopy layer derived from them (nationalcanopytrees).
- A 2022 ISPRS paper by Survey of Israel staff describes a national standard producing ortho imagery at several GSDs (so sharper products exist internally). Not an open download.
- Owner action: on data.gov.il, publisher filter "Survey of Israel / המרכז למיפוי ישראל", search "תצלום אוויר" / "אורתופוטו" / "orthophoto", and list any years newer than 2015. Effort: 10 minutes, by hand. Also check the mapi.gov.il (mr.gov.il) download pages in a browser; I could not.

## Route 5: Order from Survey of Israel (request forms)
All UNVERIFIED (search snippets only).
- a) National Aerial Photo Archive order: https://www.gov.il/he/service/ordering-aerial-photography-products-national-archives. Per the snippet: order form, pay for items, submit online; digital colour aerial photos, scans, enlargements; delivery within 4 business days; digital files via a Google Drive link for 14 days; eligibility "all citizens of the State of Israel". Price: not found. Licence: not found. Historical photos (archive holds 600,000+); may not include the latest orthophoto.
- b) Custom map: https://www.gov.il/he/service/appliying-for-customised-map-soi. Per the snippet: pick an area; map with or without aerial imagery, orthophoto, parcels, addresses; fee depends on map type; digital copy within 3 business days. Likely a printable map, not a georeferenced raster, and probably with personal-use terms.
- c) Licence to publish a MAPI product: https://www.gov.il/he/service/license-for-advertising-product-survey-of-israel (403 to an earlier fetch; conditions unread).
- d) Written consent from the MAPI director (the route the GovMap terms themselves name). Contact by email through mapi.gov.il. Cost may be charged ("may condition approval on payment" per terms). Time: unknown. decisions.md 2026-12-13 says no data requests to the Survey of Israel for v1; this would need the owner to reverse that.
- Owner by hand: yes, all of these. Costs money in cases a, b, d probably, which conflicts with the zero-budget rule in CLAUDE.md.

## Comparison
| Route | Years / resolution | Save and use in private game? | Owner by hand? | Effort | Verdict |
|---|---|---|---|---|---|
| 1 GovMap viewer screenshots, tiles, export | current, high | No (written consent needed) | n/a | n/a | Do not |
| 2 GovMap API with token | current, high | Live display only (assumed; terms unread) | Yes, to read terms | 10 min | Mini-map only, no pixels |
| 3 data.gov.il 2015 2 m sheets | 2015, 2 m | Yes, portal terms, credit | Yes (browser download) | 20 min | Best available now |
| 4 Newer open orthophoto | none found | n/a | Yes, to look | 10 min | Check once |
| 5 Order or consent from Survey of Israel | newer, sharper possible | Depends on licence granted | Yes | days, maybe paid | Only if 2015 is too poor |

## Recommendation
Route 3 now (download ntn and ksb in a browser), with the owner doing one check of Route 4 in the same sitting. Use the API (Route 2) for a live mini-map only. Do not use Route 1. Go to Route 5d only if the owner decides 2 m is not good enough and accepts a request that may cost money.

## Open questions for the owner (not decided here)
1. Download the 2015 sheets (ntn, ksb) into data/raw/orthophoto/ in a browser? Is 2 m acceptable for colour sampling only, with no ground textures?
2. Reverse the "no requests to Survey of Israel" decision to ask the MAPI director for written consent or a newer orthophoto, accepting possible cost and delay?
3. When the API token arrives, will the owner read and paste its caching terms?
4. Allow the four Israeli hosts in the sandbox so the researcher can read the pages (reading only)?
5. Is a roof-colour map from a 2015 image acceptable when many roofs have changed since?

## Sources
- docs/research/tree-imagery.md (GovMap terms quotes, portal terms quotes).
- docs/research/govmap-open-layers.md (2015 sheet links).
- Search snippets, unread pages: https://www.gov.il/he/service/ordering-aerial-photography-products-national-archives ; https://www.gov.il/he/service/appliying-for-customised-map-soi ; https://isprs-archives.copernicus.org/articles/XLIII-B2-2022/65/2022/isprs-archives-XLIII-B2-2022-65-2022.pdf
