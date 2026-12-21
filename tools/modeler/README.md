# tools/modeler (owner: modeler)
Scripts that build the game's own models (no model-site models). Output: `public/models/` GLBs and their entries in
`public/models/manifest.json` (merged, other keys kept). Plan: docs/plans/models.md.

- `npm ci` here (own node_modules, gitignored; not part of the game build), then `node build.mjs [trees] [props] [landmarks]`.
- Seeded: a rebuild gives the same files. Textures are painted by code (SVG -> sharp -> WebP).
- Previews: `node preview/shoot.mjs out.png "f=/models/trees/ficus_near.glb&d=30&el=6"` (headless Chrome, SwiftShader).
- In the game: `node preview/look.mjs 405,2205 - out_ goal:prop:8:6:35:2` (Vite on port 5199; index = PROP_TYPES or SPECIES order; swaps like
  `football_goal=guardrail` show a model that has no positions yet).
- lib/: mesh builder (tubes, lathes, cards, boxes), GLB writer (one mesh, one material, WebP atlas), textures.
