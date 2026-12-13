# Grand Even Yehuda

## The game
- A free, public web game set in the real town of Even Yehuda, Israel.
- Players walk and drive around the whole town. GTA-style elements: taking cars,
  police chases, cartoon fighting (no blood or gore).
- Look: low-poly cartoon.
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

## When to ask me
Ask me about design choices and big decisions (teammates ask through the lead): architecture, new
libraries, data sources, anything that changes how the game looks or plays,
and anything hard to undo. Decide small details yourself and note them.
Record every answer in docs/decisions.md and read it before starting work.

## Rules
- Never copy, trace, screenshot or build models from Google Maps or Street View.
- Use a source only if its license allows use in a public game. Log each one in
  docs/sources.md: link, license, date of the imagery, required credit.
- Credit OpenStreetMap in the game and follow its ODbL license.
- No identifiable faces, license plates or residents' names in the game.
- Crimes and fights must not target a real, named business or person. Ask me how
  to handle signs on real shops.
- Folders: map data in data/, game code in src/, research in docs/.
  Ask before editing another agent's folder.
- Commit small, working changes.
