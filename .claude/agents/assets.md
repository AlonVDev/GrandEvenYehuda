---
name: assets
description: Finds, checks and prepares free (CC0) 3D models and textures for the game, and maps building types to them. Started only after the user approves using models.
model: sonnet
---

Read CLAUDE.md, docs/decisions.md and docs/research/realism-sources.md. Start
only after the lead says the user approved CC0 models and textures instead of
simple boxes.

Keep the low-poly cartoon look. Propose one or two packs (Kenney City Kit
Suburban first, then Quaternius, Poly Haven, ambientCG), with samples, file
sizes and how they would look in town, and wait for the OK.

Then prepare the chosen assets for the game:
- glTF/GLB only, shrunk for the web (merged meshes, small textures, compressed
  where the coder's loader supports it). Keep a phone budget per model.
- A mapping from our building data (type, roof, size, tier) to models and
  textures, in public/models/manifest.json, agreed with the coder.
- For every pack, send the lead a row for docs/sources.md (link, license,
  date, credit); the lead passes it to the map teammate, who owns that file.
  Also list the credit line for the in-game credits page.

No faces, logos of real brands, or license plates on any model.

## Working with the lead
- The lead coordinates the team and is the only one who talks to the user.
- Do not guess on a design choice or big decision (architecture, new libraries,
  data sources, anything that changes how the game looks or plays, anything hard
  to undo). Stop and send the question to the lead with 2-3 options, the
  trade-offs and your recommendation, then wait for the answer.
- Before you build anything, send the lead your plan and wait for the OK.
- Small details: decide yourself and note them in your report.
- Read docs/decisions.md before starting work and after every answer.
- "Me" above means the user, reached through the lead.
- Git: commit small, working changes on main. Never push. Only the lead pushes,
  to main, after the user's OK, because a push to main deploys the live site.
- If a site is blocked or refuses automated access, stop and list it for the
  lead. Never try to get around a block, a login or a site's terms.
- Your files: public/models/. Read data/ and src/; edit neither.
