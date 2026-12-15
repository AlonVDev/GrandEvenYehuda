# Work plan: every building as close to the real one as we can

Owner's request (2026-12-14): the exact shape of every house, built in order of how
much we know about it, made to look like the real building using every photo and
fact we can find. Photos are used to *describe* a building (floors, roof, colours,
materials, balconies), never pasted on as textures. Free CC0 models are used for
props, and CC0 textures for materials.

Status: draft by the lead. Steps marked **owner** need an answer before they start.

## What "exact" can mean, honestly
- **Footprint (2D shape):** already exact for most buildings, from OpenStreetMap.
- **Height and floors:** guessed today (2,748 of 2,755). Better guesses are being made
  now; real heights may come from GlobalBuildingAtlas (being tested).
- **3D shape and look** (roof form, setbacks, balconies, pillars, windows, colours,
  materials): only where a photo or a written fact exists. Today that is about a dozen
  landmarks (Wikimedia Commons). For ordinary houses the main sources would be the
  owner's own photos and open street-level imagery (see step 1).
- Buildings with no information get a good *default* in the local style (white/cream
  plaster, flat roof with solar water heaters, or red tiles on villas), varied by
  neighbourhood and type, and clearly marked as guessed.

## The building spec (one record per building)
Each building gets a spec in data/buildings/b_*.json (extending today's records).
Every field carries its source and confidence (`photo`, `osm`, `fact`, `rule`).
- Shape: footprint, parts (e.g. a lower wing, a stairwell tower), floors per part,
  floor height, ground-floor pillars (pilotis), roof form (flat, hipped, gable,
  shed) and roof height, parapet/railing.
- Look: wall colour and material (plaster, Jerusalem stone, concrete, brick),
  accent colours, roof colour and material, window pattern (count per floor and
  facade, shutters), balconies (which facade, size), solar water heaters and
  water tanks, AC units.
- Surroundings: garden wall/fence type and height, hedges, gate, driveway, pergola.
- Signs: shop name boards (real names allowed), never residents' names.
- Rules kept: no faces, plates or residents' names anywhere; photos stay in data/raw/
  (not shipped); only the derived spec goes into the game.

## Priority list
A script (map teammate) scores every building by how much we know and how much it is
seen, then sorts them. Output: data/reports/building_priority.csv.
- Information points: number of usable photos, written facts (Wikipedia, council,
  Commons captions), OSM tags (height, levels, roof, material, colour, name),
  being a named place or shop.
- Visibility points: landmark tier, main-street frontage, near the start point,
  size.
- Order: landmarks with photos → main-street buildings with photos → other
  buildings with photos → main-street buildings without photos → the rest.

## Steps and who does them
1. **Photo sources (researcher)** – one report, docs/research/building-photos.md:
   all in-town Wikimedia Commons files (92 known), Wikidata, the council's and
   institutions' public pages (terms checked), and open street-level imagery:
   Mapillary (CC BY-SA; excluded in the first source decision, **owner** to revisit)
   and KartaView (CC BY-SA). Coverage of Even Yehuda for each, and the rules.
   GovMap is allowed (Survey of Israel permission, 2026-12-15; CLAUDE.md, Permits).
   Google Street View stays out by its terms.
2. **Spec format (map + coder)** – agree the fields above in a short schema, with
   defaults for unknown values. Map writes it; coder reads it.
3. **Priority list (map)** – the scoring script and the first list.
4. **Better defaults (map)** – heights (now in progress), roof type and colour by
   neighbourhood and type, so even "no information" buildings look local.
5. **Building generator (coder)** – generate the 3D building from the spec in the
   realistic/semi-realistic style: parts, floors, pillars, roofs, parapets, windows, balconies,
   solar heaters, fences. Merged and instanced so the town stays at 60 fps desktop
   / 30 fps phone, with a simpler version at distance.
6. **Materials and props (assets)** – CC0 textures (plaster, stone, concrete, roof
   tiles, glass) and CC0 props (fences, gates, solar heaters, AC units, benches,
   street lights, bus stops, cars), shrunk for the web.
7. **Pilot street (all)** – one street end to end, e.g. the council street at the
   start point. **Owner** judges it against the real street before anything goes
   town-wide.
8. **Fill specs in priority order (surveyor, new agent – owner)** – reads the photos and
   facts for each building and writes its spec, with sources, a batch at a time.
   Each batch gets a before/after picture for the owner.
9. **Owner photo walk (owner, optional)** – a list per neighbourhood of the buildings
   that most need a photo (front facade from the street, no people, no plates).
   This is the only way most ordinary houses can become recognisable.
10. **Landmarks by hand (coder/assets)** – the water tower, council, Hadassim
   buildings, malls: modelled one by one from photos.
11. **Performance (optimizer)** – measure after the pilot and after each batch.

## Order
Now: player height and scale fix, edge, better heights (in progress).
Next: steps 1-4 and 6 in parallel, then 5 and the pilot (7).
Then: 8 and 10 in priority order, batch by batch, with 11 after each.
M3 driving waits until the owner is happy with the map.

## Questions for the owner
1. Street-level imagery: allow Mapillary (you excluded it at the start) and/or
   KartaView as photo sources for describing buildings?
2. A new **surveyor** agent (sonnet, reads photos and writes building specs): OK to
   create it?
3. Will you do a photo walk later? It decides how far ordinary houses can go.
4. Pilot street: the council street at the start point, or another street you know
   well?
