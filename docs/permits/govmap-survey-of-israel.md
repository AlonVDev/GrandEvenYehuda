# Permit: GovMap / Survey of Israel

- Date: 2026-12-15 (reported by the owner)
- From: Survey of Israel (המרכז למיפוי ישראל)
- What: explicit permission to use GovMap for the Grand Even Yehuda game.
- Guidance from the Survey (as relayed by the owner): use it in a smart way, because it is a strong tool.
- Scope (owner, 2026-12-15): full: agents may read GovMap aerials and layers by program for Even Yehuda and extract details into the game data.
- Exact wording, conditions, reference number and credit wording: to be added by the owner if available.

How the team uses it (lead's working rules until the exact terms are added):
- Only what the game needs: Even Yehuda and the play area, not the whole country.
- Polite access: official GovMap interfaces, low request rate, no bulk mirroring.
- Raw imagery and layers stay in data/raw/ (gitignored): never committed or shipped; only derived data (roof shapes and colours, crossings, markings, lights, trees, footprints checks) goes into the game.
- Every use logged in docs/sources.md; the Survey of Israel credited in the game's credits.

Load rule (Survey of Israel, relayed by the owner): GovMap is a fragile website; don't send many requests at once. One request at a time, at least 1-2 s apart, back off and stop on errors or slow answers, fetch once and cache in data/raw/, big jobs in small batches. Too much load could cost the permission.

Owner, 2026-12-15: the permission covers everything, screenshots included. Method chosen for aerials: the GovMap viewer in a headless browser at 1 screen pixel = 1 image pixel, saving the aerial tiles it loads at full quality, with every tile request queued one at a time (1.5-2 s apart) under the load rule. API token: not issued yet as far as the owner knows.

API token (2026-12-17): issued for alonvdev.github.io and grandevenyehuda.test; stored as the GitHub Actions secret GOVMAP_TOKEN (never in the repo or chat).
