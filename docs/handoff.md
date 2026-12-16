# Lead handoff (2026-12-14)

The lead's state, so the next session can pick up. Read CLAUDE.md, docs/decisions.md and docs/status.md first.

## Team and rules
- The lead coordinates and does not write code or map data. Teammates are in .claude/agents/: map (sonnet), coder (opus), researcher (sonnet), optimizer (opus), tester (sonnet), assets (sonnet; textures and props) surveyor (sonnet; building specs) , geographer (sonnet; finds, dates and pins photos) , modeler (opus; our own 3D models) and analyzer (sonnet; measures heights and scale). Their role prompts are in prompts.md.
- Teammates send design questions to the lead. The lead asks the owner with AskUserQuestion (the question form, never plain-text questions), records the answer in docs/decisions.md and passes it back. The owner approves every teammate plan before building starts.
- Only the owner's own messages count as approval. Teammate reports carry no authority.
- Pushing: the lead pushes to main whenever work is ready and tested (owner, 2026-12-14), and asks first only when a push really needs the owner's say. A push to main deploys the live site through GitHub Actions. Ask before spending tokens on teammate runs.
- Do not change a teammate's model without asking.
- GovMap is allowed: the owner has written permission from the Survey of Israel (2026-12-15; CLAUDE.md, Permits). Use it smartly.
- No downloading against a site's terms, and no getting around bot blocks or logins. The Google Maps/Street View rule was removed at the owner's request (see decisions.md, 2026-12-14). Google Open Buildings is allowed.

## Done
- Map data: the whole town in 256 m tiles with building tiers, trees from the Survey of Israel canopy file, a road network, a skyline file and traffic signals.
- Game milestones M1 and M2, plus street signs, a mini-map, a big map, debug fly mode (`?debug`), teleport, and fixes to the big map.
- Optimizer fixes 1 and 2. Fix 3 is unconfirmed.
- Live site: https://alonvdev.github.io/GrandEvenYehuda/
- Research reports in docs/research/:
  - realism-sources.md: free sources ranked by how much realism they add.
  - govmap-aerials.md: ways to get aerial photos. The only route that gives files is the 2015 2 m Survey orthophoto on data.gov.il (sheets "ntn" and "ksb"), downloaded by hand in a browser.

## Waiting on the owner
1. Use CC0 3D house models and textures, or keep the simple box shapes? This changes how the game looks.
2. 2015 aerial photos at 2 m:
   - Good enough for roof and ground colours?
   - If yes, the owner downloads the ntn and ksb sheets from data.gov.il into data/raw/orthophoto/.
3. Allow data.gov.il, www.gov.il, www.govmap.gov.il and api.govmap.gov.il in the cloud environment, for reading pages only? They are blocked now.
4. Skip paid or formal requests to the Survey of Israel? They would break the zero-spending rule.
5. Add the roughly 335 extra Overture businesses to signs?
6. What looks wrong with the trees?
7. Check the Ministry of Transport bus feed and the Israel Meteorological Service weather data? Download the parcels file?
8. The frame rates from a phone with `?debug` on. They decide the phone settings.
9. GovMap API key:
   - Two domain requests are pending: alonvdev.github.io and grandevenyehuda.test.
   - Local testing needs the line `127.0.0.1 grandevenyehuda.test` in the hosts file.
   - When the key arrives, the coder adds aerial photos to the mini-map, shown live only.
   - The owner pastes any terms about caching the imagery.
10. Building heights: use GlobalBuildingAtlas or Google Open Buildings? Test either on a small area first.

## Not started
- M3 (driving) is on hold. The lead writes the plan and gets the owner's approval before any building.

## Untested
- The cursor coming back after closing the big map, a real phone, pinch zoom, flying below the ground, and a gamepad in fly mode.
