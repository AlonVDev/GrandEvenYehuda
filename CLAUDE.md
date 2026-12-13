# Grand Even Yehuda

## The game
- A free, private web game set in the real town of Even Yehuda, Israel, for me
  and a few friends. Not a public release.
- Players walk and drive around the whole town. GTA-style elements: taking cars,
  police chases, cartoon fighting (no blood or gore).
- Look: low-poly cartoon for now. Future direction: semi-realistic, once better
  sources are available (e.g. the GovMap API). Until then, keep the low-poly look.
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
Record every answer in docs/decisions.md and read it before starting work.

## Rules
- Never copy, trace, screenshot or build models from Google Maps or Street View.
- Licenses are not a blocker (private game), but every source is still logged in
  docs/sources.md (link, license, date of the imagery, required credit) and
  credited in the game where possible.
- Credit OpenStreetMap in the game.
- No identifiable faces, license plates or residents' names in the game.
- Crimes and fights must not target a real, named business or person. Real shop
  names on signs are fine (see docs/decisions.md).
- Folders: map data in data/, game code in src/, research in docs/.
  Ask before editing another agent's folder.
- Commit small, working changes.
