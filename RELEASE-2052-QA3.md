# Genesys VTT 0.1.2052-qa.3 - local QA candidate

*Quality assured by rats.* No live rats participated in this software testing.

## Fixes from the QA.2 game session

- Attack and magic target lists no longer expose the complete world Actor catalog to players. The existing Foundry ownership/Observer permissions and locally visible, non-hidden current-scene tokens determine available targets. GM retains the full world list. Portrait-only (Limited) access alone is not an off-scene combat target grant. Visible token aliases and existing protected Actor presentation rules remain in use. Stale selections are cleared on visibility changes or rejected by target resolution. Narrative Dice Vault recipient discovery follows the same selection rule. No new import approval, ownership changes, or authorization service.
- Character Creator now persists all skill rows in the selected, registered rules profile, including untrained rank-zero non-career skills. Existing sparse character records can purchase these immediately; missing rows are persisted with successful purchases. XP costs, career-only magic restrictions, custom skill ranks, existing positive ranks and source IDs remain intact. No XP grant or paid-rank change during preview.
- Optional Story Notes from Character Creator are carried into the character sheet's Notes field. For completed QA.2 wizard PCs, the active GM can repair matching stored Story Notes once, without overwriting existing Biography Notes or restoring text the player subsequently clears. Blank Notes stay optional. Background remains a separate field.

## Verification

- 142 integration regression tests with the RC14 fixture, 17 Character Creator/GM XP/Request Roll UX tests, and 10 focused QA.3 tests (169 total). The legacy non-owner magic relay test fixture now models an Observer target, retaining the remote/pending behavior without granting ownership.
- Focused campaign-sized mock test: GM retains all 216 other Actors; a player sees only the shared Actor and locally visible token, plus self for magic, instead of the hidden/off-scene Actor list. Tests also cover visibility changes, stale references, Dice Vault, rank-zero skill costs/XP and Notes migration.
- Existing Foundry v13.351/v14.371 compatibility declarations retained. Runtime QA.3 browser testing on the actual test world remains pending; mocked Foundry permissions and vision do not constitute a real multiplayer certification.
- No changes to the hosted test world, GitHub, GAP or Tome. Local candidate only; publish/install on explicit request.

## Live acceptance after installation

1. As ordinary player owning Test Rat 2052, open Quick Attack, Compose Spell and Dice Vault. Verify that only authorized Actors and visible tokens are listed. Hide or move a token and check the open selection. Compare to GM's full list.
2. Verify a missing non-career skill Athletics can be purchased for 10 XP from rank 0 to 1 without resetting any existing ranks, and verify remaining XP.
3. Check Story Notes on Test Rat 2052 and create a fresh PC with multiline Story Notes or empty notes. Confirm Notes remain independent of Background and editable later.
