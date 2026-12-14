# public/models (owner: assets teammate)
CC0 materials and props for the generated buildings and street props. Low-poly cartoon look: small tileable colour maps (256-512 px JPG) tinted per building in code; no normal or roughness maps.
- tex/256/ and tex/512/: the same 8 square tileable JPGs in two sizes (flat = white layer 0, plaster, jerusalem_stone, exposed_concrete, clay_tile, bitumen, asphalt, paving). Colour maps from ambientCG (CC0), cropped square, contrast raised so the texture is clearly visible; plaster and concrete are made light grey so the spec colour tints them. Source asset ids: docs/plans/assets-proposal.md (bitumen is Asphalt033).
- manifest.json: material files, tile size in metres, tintable flag, wall/roof/ground maps, props (empty for now), credits. Draft until the coder confirms.
- Props: simple shapes are built in code; Kenney/Quaternius packs will be added as GLB when provided.
Sources and credits: docs/sources.md and the manifest credits list. Do not add files with faces, brand logos or license plates.
