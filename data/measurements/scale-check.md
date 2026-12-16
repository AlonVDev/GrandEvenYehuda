# Scale check, council street (partial, 2026-12-16, analyzer)

Done: heights of 6 landmarks from Commons photos, shadow heights for buildings with clean shadows (council-street.json). Not done (stopped to save usage): road/sidewalk/lane/car widths on the aerial, and the in-game player/door/floor measurement.

## Findings
- Landmarks are lower in reality than in our data: council 6.9 m (ours 8.5), bank 6.5 (8.0), synagogue 6.0 (7.5), museum 4.3 (5.5), Beit Yechiel hall 4.8 (5.5), guard house 8.2 (8.0). Two-storey public buildings are about 6.5-7 m, so the rule of 3.0 m per floor plus a roof/parapet is too tall by about 1-1.5 m for these. Uncertainty 0.5-0.9 m.
- Shadow heights of ordinary houses are noisy but mostly lower than our 7.0-7.4 m guesses (see file, +-1.5 m); treat as a hint only.
- Door 2.1 m, floor-to-floor ~3.0-3.3 m seen in photos; a 1.76 m player at a 2.1 m door is the right ratio, so the error is in building heights, not the player (not verified in game).
- Sun from shadows: shadow azimuth ~80 deg, effective shadow/height ratio ~1.0 (+-0.2). This does not match the stated capture date 2026-11-11; recheck the date.
- Aerial has building lean of ~0.25 h toward the east (west faces visible); roof outline is displaced from the wall base accordingly.
