# Lead handoff (2026-12-14)

The lead's state, so the next session can pick up. Read CLAUDE.md, docs/decisions-current.md (the full log is docs/decisions.md) and docs/status.md first.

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
Most of the 2026-12-14 list was answered (docs/decisions.md, "Owner's answers
to the open-question list" and later entries). Still open:
1. Full GovMap capture of the play area (owner said "not now"; ask again later).
2. Modeler plan: on hold until the owner says go.
3. Uploads to a GitHub release: the canopy ZIP and the Quaternius character pack.
4. GovMap API token for vector layers: not issued yet.
5. Exact wording and conditions of the GovMap permit, for docs/permits/.
6. Later, no rush: the owner's photo walk, real-phone frame rates, the device
   checklist.

## Not started
- M3 (driving) is on hold. The lead writes the plan and gets the owner's approval before any building.

## Untested
- The cursor coming back after closing the big map, a real phone, pinch zoom, flying below the ground, and a gamepad in fly mode.
