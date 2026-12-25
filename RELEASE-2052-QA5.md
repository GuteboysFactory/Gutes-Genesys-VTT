# Genesys VTT 0.1.2052-qa.5 — local QA candidate

*Quality assured by rats. The test rat survived its Brawn check.*

## FireVisor feedback

### Request Roll

- Normalize Foundry DialogV2 cancellation results in the participant picker and GM desk forms. Cancelling must not be interpreted as a submitted check; in particular, the native `cancel` action string cannot cause a false `Choose a skill or characteristic` warning.
- The search uses the actual common skill definitions plus all six characteristics, in a separate group at the bottom of the list. The visible selection is retained when possible, the first visible match is selected when necessary, and Send is disabled when there is no match. Clearing the search restores the last explicit selection where available. Confirm reads and validates the actual selected value. No new approval or permission gate is introduced.
- Existing player approval, characteristic-only Ability dice, skill ranks, roll modifiers, scene/recipient validation, and roll resolution are unchanged.

### Story Points

- Compact horizontal parchment panel reuses the existing royal gold frame artwork and texture. Players' points and count are amber/golden; GM points and count are blood-ruby. Each normal point has a large faceted gemstone. The bar is always ordered player gems then GM gems, so clicking any eligible gem changes exactly one point and automatically regroups the entire strip.
- The authoritative Story Point service, world balance, history and existing player-to-active-GM request protocol are unchanged. Each GM spend includes the visible revision. A player can spend only a player point; the active GM can spend either side; other GMs are read-only. Pending transactions remain protected. GM Edit is available in the small menu.
- Initially positioned immediately above Foundry's connected-user panel. Drag the label to move it and the lower-right corner to resize it proportionally. Arrow keys on the focused move/resize handles are an alternative. The layout is remembered per world and user in that browser. Reset panel layout restores the new default. The older layout offset is intentionally not migrated to the compact panel.
- Custom pools exceeding 200 points use one representative gemstone per nonempty side, with the exact totals still displayed; normal pools use one gemstone per point. Extremely long normal pools scroll horizontally.

## Verification

- 142 integration regression tests (including the existing RC14 fixture), 17 Character Creator/GM XP/Request Roll UX tests, 10 QA.3 focused tests, 8 QA.4 touchpad tests, 14 QA.5 focused tests: **191 passed**.
- Handlebars 4.7.8 template compilation, manifest assets and relative static imports checked.
- Isolated local Foundry 13.351 world: migration to QA.5 succeeded. GM clicked the middle amber gem and observed 3/2 → 2/3 with all five gems grouped correctly. A ruby click restored 3/2. Checked actual parchment/gold frame and gemstone appearance, default position above connected users, keyboard movement, proportional scale increase and layout reset. The local world had no active Tome module, so existing Tome-specific hook warnings were present, but the complete Genesys installation let the tests run.
- Live Request Roll: selected a local test NPC, searched for an unmatched skill (Send disabled), then Brawn (Send enabled with `characteristic:brawn`), sent and confirmed. The actual chat card showed Brawn (Characteristic) with 4 Ability and 2 Difficulty dice. Also clicked Cancel in the second step without observing the invalid-skill warning. FireVisor's original exact reproduction path is not known.
- GM-to-player approval is covered by the existing automated regression, not by a two-account live test in this patch. Foundry 14.371 compatibility is retained from QA.4; 14.371 has not been newly live-tested. Mouse drag/resize handlers are implemented; live verification used keyboard movement/scale and menu reset.
- No changes to Tome, GAP, portraits, Heroic Abilities, the adventure import contract, or the user's live test server. Local candidate only; not published.

## Live acceptance on Fate of Arnor

1. As active GM, request a normal Skill check, then a Characteristic, with an online PC selected. The player approves; verify rank-based or characteristic-only dice as appropriate. Cancel both request dialog steps and check that no spurious warning appears.
2. Click any amber gem as a player and confirm exactly one moves to GM; confirm red gems cannot be spent from the player side. As active GM, click a ruby and restore the point. Check counts, grouping and unchanged total on both clients. Secondary GM should be read-only.
3. Drag the panel and resize from the lower-right edge, reload under the same account, switch account, and confirm the independent layout and Reset menu. Check above the connected players list, at common window sizes, and with a touchpad.
