# Official image-search APIs for building photos (2026-12-14)

Question: the owner wants Google Images as a photo source. Google forbids scraping Google Images, so which OFFICIAL image-search APIs can we use at zero cost?

How this was checked: web search summaries only. developers.google.com, brave.com and firecrawl.dev did not resolve from this session (not on the allowlist), so no official Google page was read. Everything about Google/Brave/Bing terms below is UNVERIFIED against the primary page. Direct tests (no key, one try each):
- `www.googleapis.com/customsearch/v1`: reachable, returns 403 PERMISSION_DENIED (expected without a key; also what a project without access gets).
- `commons.wikimedia.org/w/api.php`: reachable, but answered 429 (too many requests) on a bare curl. Needs a descriptive User-Agent and low rate (see Wikimedia API rate limits). Query itself not yet tested.
- `api.openverse.org`, `api.search.brave.com`, `serpapi.com`, `yandex.com`: proxy blocked (403, not on allowlist). Not tried further.

## Key finding: Google's own API is closing

- Custom Search JSON API (Programmable Search Engine): UNVERIFIED but consistent across about 10 sources and Google's page snippet ("not available for new customers", page updated 2026-11-19): CLOSED TO NEW CUSTOMERS (sources say 2026-01-20; one says 2025) and DISCONTINUED 2027-01-01, 18 days from today. An owner who creates a key now will most likely get 403 "Permission denied", like new projects on the forum thread. Old quota was 100 queries/day free, then $5 per 1,000; irrelevant now.
- Google's stated replacement: Vertex AI Search (now "Agent Search"). It searches only sites/data you register (up to about 50 domains), not the whole web, and no source confirms an image-search-the-open-web mode. Free tier reported as about 10,000 queries/month but needs a Google Cloud project with billing enabled (a card), which breaks "zero spending" risk-free. For "whole web images" Google says to contact them about a full-web solution (partner-only, not free).
- Conclusion: there is no usable official Google Images API for a new free customer. Do not ask the owner to create a key and cx; it would fail or die in 18 days. (If the owner already has an old Custom Search key/cx from before the closure, it would work until 2027-01-01 at 100/day; ask only if he has one.)

## Other official APIs

| API | Free quota | Key | Terms on storing results | Hosts to allow | Hebrew/local quality |
|---|---|---|---|---|---|
| Wikimedia Commons (MediaWiki API, `generator=search`, `prop=imageinfo`) | Free, no key; polite use with User-Agent, ~1-5 req/s | No | Files carry their own free licences; metadata and thumbnails storable with credit | commons.wikimedia.org, upload.wikimedia.org (already allowed) | Good for named landmarks (water tower, council) when a photo exists; sparse for ordinary streets. Hebrew query works in Commons search |
| Openverse (`/v1/images/`) | Free; anonymous throttled (about 100/day-level per sources, UNVERIFIED); free OAuth registration raises it | Optional (client id/secret, free) | CC/public-domain only; results include licence, creator, source link; requires attribution as per licence | api.openverse.org (blocked now), plus thumbnails from the source hosts (mostly upload.wikimedia.org, live.staticflickr.com) | It indexes Commons and Flickr. Mostly overlaps Commons; adds Flickr CC photos. Hebrew text search works but few results for a small town |
| Brave Search API (images) | No real free tier since Feb 2026 (UNVERIFIED): $5 monthly credit (about 1,000 searches), card required | Yes, plus a card | Storing results needs a "storage rights" plan; no rights to third-party content granted | api.search.brave.com | Own index, decent Hebrew; but card and storage clause make it a poor fit |
| Bing Image Search API | Retired 2025-08-11; successor is Azure "Grounding with Bing", not raw image URLs | n/a | n/a | n/a | Not available |
| Yandex Search API / Images | Paid Yandex Cloud, needs account and phone/card; unclear image API (UNVERIFIED) | Yes | Unknown | yandex.cloud / yandex.com | Skip: also political/sanction risk for an Israeli private game |
| SerpApi, Serper, Apify, etc. | Free trials only (SerpApi about 100 searches/month, UNVERIFIED), then paid | Yes | They scrape Google on our behalf: same terms problem, so not "official" | serpapi.com | Real Google results, but violates the spirit of the standing rule. Not recommended |
| Flickr API (extra idea) | Free non-commercial key | Yes (free, no card) | Per-photo licence; non-commercial OK for us; keep credit | api.flickr.com, live.staticflickr.com | Geotag search (`lat/lon/radius`, `license` filter) finds photos near Even Yehuda regardless of language. Not checked (host and terms UNVERIFIED) |
| Wikidata/Commons `geosearch` (extra idea) | Free, no key | No | As Commons | commons.wikimedia.org | `list=geosearch&gsnamespace=6&gscoord=...` returns Commons files near a point; best fit for pinning photos to buildings |

## Usage rules for our case
- Photos only describe buildings (facts for specs); they are never shipped, not used as textures, kept in data/raw/ uncommitted. Keep source URL, creator, licence and retrieval date in the photo catalogue and docs/sources.md; credit CC photos in the in-game credits if any detail derives from them.
- Search results from commercial engines point to third-party pages; their copyright stays with those owners. Reading a photo to learn a roof shape is the use case; do not redistribute.
- Privacy: skip photos where people, faces or plates are the subject; no social-media (Facebook/Instagram) posts; no photos that identify residents or who lives where.
- Respect robots.txt/terms of each host; never fall back to scraping a search page.

## Options

A. Commons + Openverse (+ Flickr geosearch) only. Free, no card, legal, includes dates and coordinates, fits the existing geographer plan. Weakness: coverage of ordinary houses is thin; you get landmarks, not every street.
B. A (above) plus an old Google CSE key if the owner already has one. Works until 2027-01-01 only; 100 queries/day; pure bonus, not a plan.
C. A plus Brave Search images with the $5 monthly credit. Broadest web coverage, but needs a card, storage-rights plan for caching results (we could use results live without storing, but then each lookup costs credit), and the free tier is likely gone. Conflicts with "zero spending" if the card is charged beyond the credit.

## Recommendation
Option A. Google Images is not available through any official free route in 2026: the Custom Search API is closed to new customers and ends 2027-01-01, and Google's replacement covers only listed sites and needs a billing account. Spend effort instead on Commons `geosearch` and category walks (Even Yehuda categories), Openverse (free, register a client id for higher limits), and Flickr's geo search. For ordinary houses, the best remaining source is the owner's own photo walk (already deferred in decisions.md).

## Owner steps
- Option A needs nothing from the owner; only the allowlist change below. Optional: free Openverse OAuth registration (a POST to the api.openverse.org/v1/auth_tokens/register/ endpoint; the lead can do it with the owner's email via a secure form) and a free Flickr API key (flickr.com/services/apps/create, non-commercial).
- Not recommended, and likely to fail: creating a Custom Search key. If the owner insists, the steps are: Google Cloud console, new project, enable "Custom Search API", Credentials > API key; at programmablesearchengine.google.com create an engine with "Search the entire web" on and "Image search" on, copy the Search engine ID (cx). Call `GET https://www.googleapis.com/customsearch/v1?key=KEY&cx=CX&searchType=image&q=...&num=10`. UNVERIFIED that a new project can still enable it.

## Hosts to allow
- Needed for A: api.openverse.org, api.flickr.com, live.staticflickr.com (plus the already allowed commons.wikimedia.org, upload.wikimedia.org).
- Only for C: api.search.brave.com. Only for B: www.googleapis.com (already reachable) and programmablesearchengine.google.com.
- What the owner can check by hand: Google's notice at developers.google.com/custom-search/v1/overview (closed to new customers, 2027-01-01) and Brave's plans at api-dashboard.search.brave.com/app/plans (free credit, storage terms).
