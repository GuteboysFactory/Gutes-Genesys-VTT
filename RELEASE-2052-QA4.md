# Genesys VTT 0.1.2052-qa.4 — local QA candidate

*Quality assured by rats. No live rats participated in this software testing.*

## FireVisor feedback: skill-review dice controls

- The existing Skill Roll review dialog (PC, NPC and encounter actions) shows explicit minus and plus buttons for all six dice types. The die face also supports right-click to add and left-click to remove. Ordinary keyboard button activation and single-tap work without a context menu.
- Visible, normal buttons for positive/negative Upgrade and Downgrade replace the dependency on Shift+right-click (Firefox can intentionally show its browser menu for that combination). The original mouse shortcuts remain unchanged; Shift+right-click upgrades, Shift+left-click downgrades where the browser permits it.
- The existing preview, base-pool calculations, Story Point/automatic modifiers, Dice Vault, manual delta/shift order, limits, confirmation, and reset remain in place. Buttons are disabled at the existing zero/30-dice and 24-shift bounds as applicable.
- No alterations to actors, game data, adventure imports, Heroic Abilities, or Tome.

## Send to Chat — separate Tome fix

FireVisor's recorded NPC header menu matches Adventurer's Tome's universal-sharing.js. The visible hint `All players need access to post publicly` corresponds to the existing native document link access guard. The checked local Tome source was 2.1.33 (not independently confirmed against the installed latest QA), so do not claim a live fix. Tome owns the header button and must handle this feedback in its own patch: explain unavailable public document links; when the GM wants to share the NPC's player-safe presentation, build an explicit snapshot from the approved Observer fields only, never raw Actor data, Vault contents or unapproved identity. Public snapshot must not require Actor Observer access; native links and targeted whispers must retain their own recipient checks, and errors must be visible. No ownership changes, extra import gates, or duplicate Genesys header feature.

## Verification

- 142 integration regression tests including RC14 fixture, 17 Character Creator/GM XP/Request Roll UX tests, 10 QA.3 focused tests, 8 focused touchpad dialog tests: **177 passed**.
- Template precompilation with installed Handlebars 4.7.8, manifest assets and relative JS references verified.
- The touchpad tests use the actual skill-review handlers and modeled form/DOM events; no physical touchpad, Firefox browser or live Foundry play session was tested for this version. Existing Foundry 13.351/14.371 compatibility declaration retained, not newly certified.
- Local candidate only; nothing published/installed, no live world changes.

## Live acceptance

Open any PC or NPC Skill Roll. Use only a touchpad/single click or keyboard: add/remove each die; upgrade/downgrade each side; verify final counts and Reset, cancel and Roll. Repeat as GM and player. Check narrow laptop viewport and Firefox with no Shift+right-click needed. Separately test Tome's public/whisper sharing of a deliberately player-safe NPC profile with restricted Actor ownership after its own fix.
