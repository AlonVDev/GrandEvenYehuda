# public/models (owner: assets teammate)
CC0 materials and props for the generated buildings and street props. Low-poly cartoon look: small tileable colour maps (256-512 px JPG) tinted per building in code; no normal or roughness maps.
- tex/256/ and tex/512/: the same 8 square tileable JPGs in two sizes (flat = white layer 0, plaster, stone, concrete, clay_tile, bitumen, asphalt, paving, brick). Colour maps from ambientCG (CC0), cropped square, contrast raised so the texture is clearly visible; plaster and concrete are made light grey so the spec colour tints them. Source asset ids: docs/plans/assets-proposal.md (bitumen is Asphalt033).
- manifest.json: material files, tile size in metres, tintable flag, wall/roof/ground maps, props (empty for now), credits. Draft until the coder confirms.
- Props: simple shapes are built in code; Kenney/Quaternius packs will be added as GLB when provided.
Sources and credits: docs/sources.md and the manifest credits list. Do not add files with faces, brand logos or license plates.
- Manifest keys follow data/config/building_spec.schema.json: wall = plaster, plaster_cool, stone, concrete, brick, metal, glass; roof = clay_tile, bitumen, concrete, metal, none. metal and glass use the flat layer 0 with a default colour; plaster_cool shares the plaster layer. asphalt and paving are under groundMaterials. brick is ambientCG Bricks103 (CC0).
- trees/, props/: removed 2026-12-16 (owner: no models from Sketchfab or other model sites). The game draws code-built trees and poles until the modeler's own GLBs arrive; manifest `trees`/`props` keep the same shape (lods near/phone/far).
- ground/: 256/512 ground textures + normals + decals (ambientCG/Poly Haven CC0).
