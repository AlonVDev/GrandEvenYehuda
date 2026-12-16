# New sources and facts for Even Yehuda (2026-12-16)

Researcher work, first proactive run (owner's request of 2026-12-16 to search for new sources, facts and photos all the time).
Read-only research: no code or data changed. Rows for docs/sources.md are proposed at the end, for the map teammate to add (docs/sources.md is the map teammate's file).

Marks: READ = I read the page or PDF this session. UNVERIFIED = not checked (reason given).

## Method and limits (read first)
- This run's shell could reach only the Overture S3 bucket. Every other host (data.gov.il, commons.wikimedia.org, www.wikidata.org, api.openstreetmap.org, mavat/ags.iplan.gov.il, www.odata.org.il) was refused by the session's network settings (proxy 403, tried once, not worked around).
- Pages were read with a web fetch tool instead (one fetch per page, no bulk download, no images saved). Commons pages could not be fetched that way either, so no new Commons files were checked in this run.
- GovMap was not touched.
- No residents' names or personal data were recorded. Heritage texts name historic people; only the place names and building facts are kept here.

## 1. Best finds

### 1a. The council's real web address is `even-yehuda.muni.il` (with a hyphen)
building-photos.md (section 4) tried `evenyehuda.muni.il` and `www.evenyehuda.muni.il`, which do not answer. The council's site is **www.even-yehuda.muni.il** (READ: two PDFs under `/wp-content/uploads/`). This reopens the council as a source of facts. To use it from the shell, `even-yehuda.muni.il` and `www.even-yehuda.muni.il` would need to be allowed in the environment (owner's decision).

### 1b. Council public-facilities programme, June 2026 (READ)
"פרוגרמה יישובית לצרכי ציבור", Even Yehuda local council, June 2026:
https://www.even-yehuda.muni.il/wp-content/uploads/2026/07/פרוגרמה-אבן-יהודה-2026.pdf

What it gives the map: the **use and address of every public building**, which our building records do not have (no names or addresses in data/buildings; `type` only). Institutions, not people.
- Elementary schools: Rishonim (HaEla), Avi (HaAtzmaut), Bachar (HaShomron), with class counts (23, 25, 27).
- Secondary: Hadassim (youth village), American School (HaShomron), Democratic Sharon.
- 21 kindergartens with street and number, grouped in clusters: HaAhuza 21 (2), HaMachtera 56 (2), Dodaim 8 (2), HaHadarim 120 (2), Ofrit 3 (2), Vatikim 30, HaSharon 48 (2), HaSharon 67 (3), HaAlon 31 (2), Marbad HaKesamim 39, HaShalom 5 (2).
- Community: Shabazi community centre (Shabazi 1), library (HaMeyasdim), youth house (Tel Tzur 9), Rishonim auditorium (HaAhuza), Bet Waldman (HaHadarim 11), seniors' day centre (HaMachtera 57), seniors' club (HaShomron 41).
- Health: clinics at Assuta 4 (two), HaMeyasdim 62, HaMeyasdim 41; mother-and-child clinic at Ayelet HaShachar 4.
- Sports: halls at Rishonim school (HaAhuza 37), Bachar school (HaShomron 43), Ralph Klein hall (HaShomron 63); three pools; American School ground (HaShomron 65). 22 sports facilities in all.
- Religion: 20 synagogues and 2 mikvaot, addresses listed in the PDF (not copied here).
- Town figures: 15,675 residents, 4,129 homes (council data, 2025).
- No floor areas, floors or build years.

Use: the map teammate can match these addresses to buildings (OSM addresses or the Overture places) to set `type` (school, kindergarten, clinic, sports hall, synagogue) and pick better defaults (flat roofs, 1-3 floors, fenced yards for kindergartens). The surveyor can add the schools and halls to the priority list.

### 1c. Planning documents give real height rules (READ)
Israel's planning system publishes each plan's regulations ("takanon") as PDFs at `apps.land.gov.il/IturTabotData/takanonim/merkaz/<id>.pdf` (found through the XPLAN plan search). Plans for Even Yehuda are numbered `457-...`. Rules read so far:

| Plan | Where | What it says that the map can use |
|---|---|---|
| 457-0652867 ([4051583](https://apps.land.gov.il/IturTabotData/takanonim/merkaz/4051583.pdf)), printed 2021-10-28 | Between HaAtzmaut and HaShiza, 42 dunams, two-family houses | **Flat roof up to 7 m, pitched tile roof up to 9 m**, from the entrance level. Flat or tiled roofs both allowed |
| 457-0443382 ([4052321](https://apps.land.gov.il/IturTabotData/takanonim/merkaz/4052321.pdf)), 2021-11-02 | HaShiach 4 / HaAtzmaut | Detached or semi-detached houses; flat-roof parapet up to 1.3 m; solar collectors built into a pitched roof with the tank inside, or screened on a flat roof |
| 457-0834341 ([4051989](https://apps.land.gov.il/IturTabotData/takanonim/merkaz/4051989.pdf)), 2021-04-20 | HaNoter 3 | Same solar-heater rule; base residential plan is "100/1/1" |
| 457-0758003 ([4051933](https://apps.land.gov.il/IturTabotData/takanonim/merkaz/4051933.pdf)), 2021-04-21 | HaShomron 45, pool and school plots | Public buildings **up to 4 storeys, flat roof with parapets up to 3 m**; facades of stone, metal, HPL, curtain wall or exposed concrete, plaster allowed; pool roof opens over about half the water |
| 457-1124841 ([4053243](https://apps.land.gov.il/IturTabotData/takanonim/merkaz/4053243.pdf)), 2023-03-14 | HaEla 27, industrial zone | **Two floors plus a gallery, about 10.5 m**; silo up to 12 m (table partly garbled) |

Use (analyzer and map): the 7 m / 9 m caps match our data median of 7.2 m and support "two floors, flat at 7 m or tiled at up to 9 m" for houses; public buildings flat-roofed up to 4 floors; industrial units about 10.5 m. These are single-plot plans; the town-wide base plan (100/1/1) was not found yet (see section 4). The building-rights tables in these PDFs extract badly as text, so floor counts per plot need a look at the PDF itself.

### 1d. Urban-renewal blocks: the existing buildings are 3-4 floors (READ)
News reports on two approved renewal plans give facts about **today's** apartment blocks (rebuilding starts no earlier than the second half of 2027, so the game keeps the current buildings):
- **"Maccabi" compound**, between Tel Tzur and Maccabi streets, 17 dunams: today **7 residential buildings of 3-4 floors, 102 homes**. Plan: 9 buildings up to 9 floors, 320 homes (Shikun & Binui; approved for deposit, reported 2025-11-05). [nadlancenter.co.il/article/13185](https://www.nadlancenter.co.il/article/13185)
- **HaAtzmaut / Ben Gurion**, about 20 dunams: today about **8 buildings of 3-4 floors** (114 homes per a second report). Plan: 8 buildings up to 10 floors, about 360 homes (Aura; approved, reported 2026-06-04; works from the second half of 2027). [nadlancenter.co.il/article/14665](https://www.nadlancenter.co.il/article/14665)
- Town outline plan (approved for deposit, reported 2021-10-20): new building up to 9 floors in three new areas in the west of town, renewal in the Ben Gurion and Maccabi neighbourhoods. [nadlancenter.co.il/article/4455](https://www.nadlancenter.co.il/article/4455)

Use: check that the apartment blocks on Tel Tzur/Maccabi and HaAtzmaut/Ben Gurion are 3-4 floors in the data ("never lowering obvious apartment blocks", decisions 2026-12-14).

### 1e. Build dates and first uses of heritage buildings (READ)
From the Council for the Preservation of Heritage Sites signs, as recorded on streetsigns.co.il and the Beit HaRishonim museum site (rishonim-e-y.org.il). Facts only: both sites' photos are copyrighted (streetsigns.co.il forbids reuse without written permission), so no images.

| Building | Address on the sign | Facts |
|---|---|---|
| Local council building | HaMeyasdim 53 | Built **1933-1936**; the colony's first public building; school, shelter and event hall; summer events held on its (flat) roof; council seat since 1952-1953 |
| Main synagogue | HaMeyasdim 68 | Started 1944, cornerstone **1946** |
| Bank Leumi | HaMeyasdim 64 | 1930s home of the HaNotea company; later village committee, first post office, arms store; inscription "Kupat Milve" on the facade |
| Beit Yechiel / Beit HaRishonim | Ayelet HaShachar 1 (shimur.org: 2) | Built **1964** for the Farmers' Association; later youth and culture centre; museum plus event hall today |
| Guard house (Beit HaShomer) | HaNoter | **Two floors**: a water well below, the orchard manager's home above; one of three western guard posts |
| Water pool and Dongi well | Tsabar 5 | Southern guard post with signalling; the well dates from about 1936 |

Specs already hold the 1933 date (w1083704041) and the 1936 well (w1082901629). New for the surveyor: council 1933-1936 and the flat roof used for events, synagogue 1946, Beit Yechiel 1964, guard house two floors with a well below.

## 2. Checked and not useful (do not repeat)
- **Overture**: no release newer than 2026-11-18.0 on S3 (checked 2026-12-16). Check again in January.
- **shimur.org** Beit HaRishonim page: only "built in the 1960s", no materials or floors.
- **Hod HaSharon tower plan** (Maariv, 2026-11-30): came up in searches for Even Yehuda; it is in Hod HaSharon, not ours.
- **A national open building-height layer**: searches found no data.gov.il download of Survey of Israel building heights. The building layer seems to be GovMap-only (permitted, but not used in this run).

## 3. Leads not checked yet (for the next run)
- **Commons files not in the photo catalogue** (data/photos/catalogue.json): Founders' Square PikiWiki series 97231-97242, "Heritage sites in Even Yehuda" 60811-60815, Hadassim water tower 59069-59071, war memorial PikiWiki 9945, Gan HaBanim, Becher Garden, Gili Square. Commons was unreachable from this run; the geographer can pick these up.
- **Museum heritage pages**: rishonim-e-y.org.il/mitamar, /mleumi, /msynagogue, /mwaterpool, /mshomer, /mbeit_yehiel (facts only; no licence shown).
- **More plan regulations**: the search listed takanonim 4051794, 4053013, 4023332, 4053909, 4053187, 4052876, 4053812, 4054053, 4050885, 4023905 and 4051527; the town outline plan and base plan 100/1/1 are the most useful to find (zone heights for the whole town).
- **Council PDFs**: other files under even-yehuda.muni.il/wp-content/uploads/ (engineering department, heritage list, street works) once the host is allowed.

## 4. Questions for the owner (through the lead)
1. Allow `even-yehuda.muni.il` and `www.even-yehuda.muni.il` in the environment, for reading the council's pages and PDFs?
2. Allow `apps.land.gov.il` (plan regulation PDFs) in the environment, so plan rules can be read by script instead of one page at a time?
3. Wikimedia Commons, data.gov.il and api.openstreetmap.org were refused in this cloud session, though earlier runs used them. Allow them again for the daily research run?

## 5. Where a daily run should look next
In order of value per request:
1. Plan regulations for the town outline plan and base plan 100/1/1 (zone heights and roof rules for the whole town).
2. The Commons files in section 3, then any Commons file added since the last run (Commons "recent uploads" in the Even Yehuda categories).
3. Council site: engineering and heritage pages, new public buildings.
4. New Overture release (monthly) and OSM changes inside the play area since `osm_snapshot`.
5. News on construction in town (new buildings that already stand, so the map is not behind the 2026 aerials).

## Pending for docs/sources.md (for the map teammate)
| Source | Link | License | Date | Required credit | Used for |
|---|---|---|---|---|---|
| Even Yehuda local council, public-facilities programme (פרוגרמה יישובית לצרכי ציבור) | https://www.even-yehuda.muni.il/wp-content/uploads/2026/07/פרוגרמה-אבן-יהודה-2026.pdf | unknown (council document; facts only) | June 2026 | "Even Yehuda Local Council" | use and address of public buildings |
| Israel Land Authority / Planning Administration plan regulations (takanonim 457-0652867, 457-0443382, 457-0834341, 457-0758003, 457-1124841) | https://apps.land.gov.il/IturTabotData/takanonim/merkaz/ | public planning documents (facts only) | 2021-2023 | "Israel Planning Administration" | height and roof rules |
| Council for the Preservation of Heritage Sites signs, via streetsigns.co.il and rishonim-e-y.org.il | https://www.streetsigns.co.il/signDetails.asp?s=2627 | facts only; site photos are copyrighted, not used | signs photographed 2020 | "Council for the Preservation of Heritage Sites in Israel" | build dates and first uses of heritage buildings |
| nadlancenter.co.il news on renewal plans | https://www.nadlancenter.co.il/article/13185 ; https://www.nadlancenter.co.il/article/14665 | facts only | 2025-11-05, 2026-06-04 | none needed (facts) | floors of existing apartment blocks |
