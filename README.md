# Grand Even Yehuda

Explore a walkable, browser-based 3D recreation of Even Yehuda, Israel.

**[Explore the live map](https://alonvdev.github.io/GrandEvenYehuda/)**

## Explore the town

Walk around a defined play area with a surrounding visual buffer: see textured roads, crossings, sidewalks and bridges; buildings and local landmarks; trees, grass, fields and parks; and sports pitches, playgrounds and pools. Street furniture uses our own models, with a few pieces built in code: street lights (lit at night), traffic and pedestrian signals and bus stops; street-name poles stand at junctions. There are no shop signs; only a few landmark name boards from the building specs. Trees are our own models per species (ficus, palms, olive, cypress, citrus, jacaranda, pine and eucalyptus). A day–night cycle changes the sky and lighting. The minimap and larger map help with orientation; menus are available in Hebrew and English.

On desktop, click to look, use **WASD** or the arrow keys to move, **Shift** to run, **Space** to jump, **Z** to change camera view, **M** for the map and **Esc** for the menu. Touch controls and standard gamepads are supported; the in-game help shows their controls.

## Run locally

Use **Node.js 24**, the version used by the deployment workflow. The committed map chunks are enough to run the application; regenerating the underlying data is a separate process.

```sh
git clone https://github.com/AlonVDev/GrandEvenYehuda.git
cd GrandEvenYehuda
npm ci
npm run dev
```

Open the local URL printed by Vite, normally `http://localhost:5173/`.

```sh
npm test             # Node's tests
npm run build        # TypeScript check and Vite production build
npm run preview      # serve the production build locally
```

The production and preview base path is `/GrandEvenYehuda/`; use the URL printed by Vite for the preview. Vite serves `data/chunks/` during development and copies it to `dist/chunks/` at build time.

### Measure on a real device

Open the game with `?debug` and press **Measure**. The player runs a fixed 30-second route from the council street, then one screen shows the average fps, the slowest 1% and the worst frame, draw calls, triangles, the picture size and the graphics chip's name. Take a screenshot of it; nothing is sent anywhere. Results are kept in `docs/perf/`.

## Deployment

[GitHub Actions](.github/workflows/pages.yml) runs on pushes to `main` or manual dispatch. It installs dependencies on Node 24, runs tests and the build, checks for `dist/chunks/index.json`, then uploads and deploys `dist/` to GitHub Pages. [A check workflow](.github/workflows/check.yml) runs the same tests and build on pull requests without deploying. The deploy build gets the `GOVMAP_TOKEN` secret as `VITE_GOVMAP_TOKEN`; it is used only by the hidden developer page `dev/govmap.html` (GovMap's JS API for headless scripts, not linked from the game). Builds without the secret work the same, with that page reporting no token. Both build and deploy jobs succeeded for commit `abf6a27` in [run #52](https://github.com/AlonVDev/GrandEvenYehuda/actions/runs/49540971462).

## Data, attribution and licenses

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the [Open Database License (ODbL) 1.0](https://opendatacommons.org/licenses/odbl/). The map tiles are an OSM-derived database; consult the ODbL before redistributing or modifying them. OSM also underlies the Overture-derived roads and land use in three buffer tiles.

Other important inputs include:

- **Terrain:** Copernicus DEM GLO-30. Contains modified Copernicus DEM GLO-30 data © European Union / ESA.
- **Trees:** Survey of Israel National Tree Canopy, via [data.gov.il](https://data.gov.il/dataset/nationalcanopytrees), modified by this project; not endorsed by the State of Israel. Portal terms apply.
- **Places:** © Overture Maps Foundation; the places dataset is listed as CDLA Permissive 2.0 in the source log.
- **Land cover:** © ESA WorldCover project / Contains modified Copernicus Sentinel data (2021) processed by the ESA WorldCover consortium; CC BY 4.0.
- **Aerial reference:** Survey of Israel / GovMap imagery informed a pilot area; raw imagery is not shipped. The repository records owner-reported permission, but its exact wording and conditions are not recorded.
- **Building-height hints:** GlobalBuildingAtlas, Zhu et al., *Earth System Science Data* 17, 6647–6668 (2025), [doi:10.5194/essd-17-6647-2025](https://doi.org/10.5194/essd-17-6647-2025). The source log identifies the heights as CC BY-NC 4.0; review restrictions before commercial use.
- **Materials and models:** ambientCG and Poly Haven textures include CC0 assets. Sketchfab and other model-site models were removed on 2026-12-16; models are being rebuilt by the project itself. Wikimedia Commons photos were used as references, with per-file licenses.

See [docs/sources.md](docs/sources.md) and [public/models/manifest.json](public/models/manifest.json) for full source, creator, license and attribution details. No repository-wide code license is specified in the inspected snapshot; do not assume the code is licensed for reuse.

## Project structure

```text
src/                 App, UI, camera, player and physics
src/input/           Keyboard, touch and gamepad input
src/world/           Tile streaming, worker, terrain, trees and props
src/world/buildings/ Procedural building generation
src/world/streets/   Roads, crossings, bridges and surfaces
data/chunks/         Committed map tiles, index, skyline and road graph
data/scripts/        Data-fetching and processing scripts
data/specs/          Building specifications and survey notes
public/models/       Models, textures and asset manifest
docs/                Sources, decisions, plans and QA
.github/workflows/   GitHub Pages deploy and pull-request check
```

## Known gaps

- This is an approximation, not a surveyed digital twin. Many building heights, roof styles, tree species, crossings, lamps and other details are inferred by rules; bridge deck heights are estimates too.
- Roof looks, measured road widths, and corrected road, building, crossing and tree positions come from the 2026 GovMap aerial photo only where its tiles have been captured; elsewhere positions follow the measured surroundings or stay as in OpenStreetMap (`pos` field, see data/README.md). The project records permission as relayed by the owner; exact terms still need documenting.
- The playable boundary has a visual buffer rather than an unrestricted surrounding world. Some English shop names are unavailable in source data.
- The road graph does not model turn restrictions or access tags; the documented driving milestone was on hold. The source log also flags non-commercial restrictions on GlobalBuildingAtlas height inputs.

For tile formats and data-processing notes, see [data/README.md](data/README.md); check the current scripts and source log before regenerating data, as raw inputs and special permissions may be required.
