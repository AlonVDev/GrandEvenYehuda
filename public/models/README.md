# public/models (owner: assets teammate)
CC0 materials and props for the generated buildings and street props. Low-poly cartoon look: small tileable colour maps (256-512 px JPG) tinted per building in code; no normal or roughness maps.
- tex/: colour maps only, from ambientCG (CC0), shrunk with ImageMagick (see docs/plans/assets-proposal.md for the source asset ids).
- manifest.json: material files, tile size in metres, tintable flag, wall/roof/ground maps, props (empty for now), credits. Draft until the coder confirms.
- Props: simple shapes are built in code; Kenney/Quaternius packs will be added as GLB when provided.
Sources and credits: docs/sources.md and the manifest credits list. Do not add files with faces, brand logos or license plates.
