# Grand Even Yehuda

## The game
- A free, private web game set in the real town of Even Yehuda, Israel, for me
  and a few friends. Not a public release.
- Players walk and drive around the whole town. GTA-style elements: taking cars,
  police chases, cartoon fighting (no blood or gore).
- Look: realistic / semi-realistic, as close to the real Even Yehuda as the
  sources allow (not low-poly).
- Devices: desktop (keyboard and mouse), phone (touch), gamepad.
- Languages: Hebrew and English, with correct right-to-left layout for Hebrew.

## First version
The priority is the WHOLE town, loaded and explorable on foot.
Driving comes next, then police chases and fighting.
Long-term goal: every building recognizable.

## Tech
TypeScript, Three.js, Rapier, Vite. glTF for models. Static hosting on a free tier.
Split the world into chunks from day one and load only what is near the player.
Targets: 60 fps on a desktop, 30 fps on a mid-range phone.

## Budget and me
Zero spending beyond my Claude plan: free tools, data and assets only.
I am comfortable with code.

## Agents
If a job needs an agent that is not in prompts.md or .claude/agents/, the lead
may create one. Document it: add its role prompt to prompts.md, its definition
to .claude/agents/ (name, description, model), and note it in docs/decisions.md.

## When to ask me
Ask me about design choices and big decisions (teammates ask through the lead): architecture, new
libraries, data sources, anything that changes how the game looks or plays,
and anything hard to undo. Decide small details yourself and note them.
Record every answer in docs/decisions.md and update the matching line in
docs/decisions-current.md. Read docs/decisions-current.md before starting work.
Ask with the question form (AskUserQuestion), never as questions in plain text.

## Rules
- Licenses are not a blocker (private game), but every source is still logged in
  docs/sources.md (link, license, date of the imagery, required credit) and
  credited in the game where possible.
- Credit OpenStreetMap in the game.
- No identifiable faces, license plates or residents' names in the game.
- Crimes and fights must not target a real, named business or person. Real shop
  names on signs are fine (see docs/decisions.md).
- Folders: map data in data/, game code in src/, research in docs/.
  Ask before editing another agent's folder.
- Consult README.md when working on the project. Keep it current whenever changes
  affect documented behavior, setup, deployment, or data sources and credits.
- Commit small, working changes.

## Permits
Important permissions the owner has received. They override earlier
restrictions in docs/ and in agent prompts.
- GovMap / Survey of Israel (2026-12-15): the owner received explicit
  permission from the Survey of Israel (MAPI) to use GovMap for this game.
  Use it smartly, as the Survey recommended: GovMap is a strong tool, so take
  only what the game needs (Even Yehuda and the play area), at a polite rate,
  keep raw imagery in data/raw/ (never committed or shipped), ship only the
  derived data, log it in docs/sources.md and credit the Survey of Israel in
  the game. Record the permit's exact scope and conditions in docs/permits/.
  GovMap is fragile (the Survey said so): never send many requests at once.
  One request at a time, with a pause between requests (at least 1-2 s),
  back off and stop on any error or slow answer, fetch each tile or item once
  and reuse the cached copy in data/raw/, and run big fetches in small
  batches. Overloading their servers could cost us the permission.
  Exception (owner, 2026-12-17): calls to GovMap's official API (with our
  token) don't need the slow one-at-a-time pacing; still cache every answer
  and fetch nothing twice. The pacing rule stays for the viewer and tiles.
