# Genesys 0.1.2052-qa.6 - Personal Story Point display

Base: 0.1.2052-qa.5. Local candidate only; not published or installed on the shared server.

## Changes
- Configure Settings > Genesys VTT > Story Point Display: Ornate (default), Compact, Minimal.
- Foundry user-scope setting: GM and players choose independently; no reload required, persistent per account.
- Ornate preserves parchment and original royal frame. Compact uses the smaller parchment gemstone strip. Minimal shows gold and ruby spheres with counts inside.
- No visible "Story Points" title on the idle counter. Accessibility labels, hover titles and the existing edit menu remain.
- All variants keep original authoritative spend logic, role/pending checks, counts, drag, scale, reset and grouped balancing. No changes to rules, Tome, GAP, or actor data.
- Minimal always displays both counts, including zero, with disabled spend actions where appropriate.

## QA
- Regression: 140 passed.
- Creator UX: 17 passed.
- QA.3: 10 passed.
- QA.4 touchpad: 8 passed.
- QA.5: 14 passed.
- New style-specific tests: 7 passed. Total: 196.
- All 6 Handlebars templates compile on Foundry v13.351's Handlebars 4.7.8; 292 JS modules' relative imports and manifest assets checked.
- Foundry 13.351 live isolated local world (not production): verified all three rendered modes, default Ornate, native settings dropdown, Minimal GM click player to GM (3/2 -> 2/3) and back (3/2), Compact persisted on reload. Player chose Minimal independently; switching back to GM retained Compact. With GM offline, the player buttons were disabled. GM move and resize with keyboard (left 16 -> 26 px, scale 1 -> 1.05), reset restored scale/position. Menu remained available.
- Limitation: local test world has no active Tome, triggering pre-existing warnings for its imported flags. Live player-to-GM transfer with both clients connected and live Foundry 14.371 verification of these new styles are still pending. No claim of those tests.
