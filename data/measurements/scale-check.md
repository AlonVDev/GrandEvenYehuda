# Scale check, council street (partial, 2026-12-16, analyzer)

Done: heights of 6 landmarks from Commons photos, shadow heights for buildings with clean shadows (council-street.json). Not done (stopped to save usage): road/sidewalk/lane/car widths on the aerial, and the in-game player/door/floor measurement.

## Findings
- Landmarks are lower in reality than in our data: council 6.9 m (ours 8.5), bank 6.5 (8.0), synagogue 6.0 (7.5), museum 4.3 (5.5), Beit Yechiel hall 4.8 (5.5), guard house 8.2 (8.0). Two-storey public buildings are about 6.5-7 m, so the rule of 3.0 m per floor plus a roof/parapet is too tall by about 1-1.5 m for these. Uncertainty 0.5-0.9 m.
- Shadow heights of ordinary houses are noisy but mostly lower than our 7.0-7.4 m guesses (see file, +-1.5 m); treat as a hint only.
- Door 2.1 m, floor-to-floor ~3.0-3.3 m seen in photos; a 1.76 m player at a 2.1 m door is the right ratio, so the error is in building heights, not the player (not verified in game).
- Sun from shadows: shadow azimuth ~80 deg, effective shadow/height ratio ~1.0 (+-0.2). This does not match the stated capture date 2026-11-11; recheck the date.
- (2026-12-22: NOT confirmed town-wide, no lean correction needed; see `lean` in building-alignment.json.) Aerial has building lean of ~0.25 h toward the east (west faces visible); roof outline is displaced from the wall base accordingly.

## Update: full job (aerial widths, game ratios)
Aerial measurements (0.126 m/px, cross-section strips, +-0.3 m; picture data/review/analyzer-council-street.png, gitignored):
- HaMeyasdim east of the roundabout (955,172): asphalt 11.1 m = 2 driving lanes (~6 m left of centre line, 5 m right) plus a parking bay on one side; brick plaza/sidewalk on the right 8 m wide. Game road width 7.5 m, so the parking bays are missing (about 3.5 m of asphalt).
- HaMeyasdim west (707,184): driving lanes ~5.8 m each side of the centre line only partly counted; left sidewalk (brick) 2.1 m; angled parking on the right. Game sidewalk: 2.0 m generated.
- HaHistadrut south-east (850,292): asphalt ~7 m, sidewalk on the right 3.5 m. Game 7.5 m road matches; sidewalk 2.0 m is 1.5 m too narrow here.
- Lane width about 3.0 m. Cars: width 1.75-1.9 m, length 4.5-4.75 m (parked sedans), vans ~5 x 2.0 m.
- Kerb height cannot be measured from above (photos: red-white kerb stone about 0.15 m, game 0.15 m, OK).
In game (from code, src/player.ts, src/world/buildings/spec.ts, generate.ts; no screenshot run to save usage):
- Player 1.76 m, door default 2.2 m (real 2.1, fine), floor height = (h-1)/floors = about 3.2 m for a 7.4 m two-floor house (real 3.0-3.3, fine), sidewalk step 0.15 m (fine).
- Human-to-building ratio: correct for doors and floors. The error is total building height: our guessed 2-floor houses and public buildings are 7.0-8.5 m, real 6.5-7 m (public) and shadows suggest many houses 4-6 m (+-1.5 m). Ratio player/house is 0.24 in game vs about 0.27 real, i.e. buildings about 10-20% too tall (landmarks up to 20-25%).
- Roads: carriageway fine, parking bays and wider sidewalks (2-3.5 m, plazas up to 8 m) missing.
