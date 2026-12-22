# <Project name>

Read KNOWLEDGE.md before planning. It says what worked and failed last time.

## The project
- What you do in it: <one sentence>
- Area: <first street>, then <area or whole town>
- Look: matches <reference picture>
- Must run on: <phone model> at 30 fps, desktop at 60 fps
- Languages: Hebrew (right to left) and English
- Private, for me and a few friends. Zero spending beyond my Claude plan.

## How we work
- One street finished and approved before anything town-wide.
- Base map first: nothing is placed until outlines and roads match the aerial.
- One schema for all map data. The build fails on unknown words or values.
- Sources are never edited. Winner per fact: my correction > measured > photo >
  aerial > OSM > rule. Every fact stores its source; guesses are marked.
- Fix the script that made the mistake; don't add one that patches its output.
- Anything visual is shown next to the real photo before release.
- Test on the real phone after every big addition.
- One session by default. Ask me before starting other agents.
- Two documents only: this file for rules, STATUS.md for where we are. Replace old
  text, don't append.
- Ask me about big choices with the question form, and decide small ones yourself.

## Limits
- GovMap: only after the Survey of Israel confirms this project is covered. Imagery one
  tile at a time, at least 1.5 s apart, about 1,500 a day, stop on any error, never
  fetch twice, never commit or publish raw imagery, credit the Survey.
- No Google Street View, Google Earth, image scraping or Apple Look Around.
- No faces, license plates or residents' names. No crimes or fights against real
  businesses or people.
- Log every source with its license and credit. Credit OpenStreetMap in the game.
- Secrets never go in chat or git.
