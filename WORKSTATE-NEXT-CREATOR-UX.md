# Character Creator improvements — next QA patch (local only)

## Portrait drag and drop

- Identity portrait drop target forwards exactly one browser `File` to the existing artwork editor. Tome contract: `tokenBuilder.open(actor, { portrait: true, file })`.
- The existing Tome draft-save, name prerequisite, upload permission check, editor close/return flow, and normal click-to-open behavior remain in place. The file is not put into the saved draft, and Genesys does not upload it before Tome opens.
- When Tome is absent, `Portrait & Token Forge` accepts the same file, loads it in memory, and revokes its temporary URL after decoding. No upload occurs before applying artwork.
- Invalid/multiple image drops on the portrait are rejected without navigating away. Non-file and non-portrait drops are not intercepted.

## PC folder placement

- The final successful Character Creator action marks the completed world PC for placement in the root Actor folder named `PC`. The active GM reuses or creates that folder; concurrent requests share one folder-creation promise. Drafts, pre-existing unmarked characters, NPCs and synthetic Actors are excluded.
- A player finishing without an active GM can use an existing visible folder on an owned Actor. Otherwise, pending placement is recovered when a GM connects. This uses the existing authenticated Actor document update, not a new privileged socket command. Once placement succeeds, the marker is completed and later GM reorganizations are not overridden.

## Background

- Identity labels `Concept` as `Background`, with a compact one-row multiline text area that grows or shrinks on input and recalculates on wizard rendering, opening and window resizing. The portrait does not stretch with long text.
- Updated guidance explicitly allows writing the background later on the character sheet. Only the name is required on Identity. Existing saved `identity.concept` remains the storage key, and the final character receives its multiline text in `system.profile.background`; no migration or required-field constraint is introduced.

## QA

- `node QA-2052-CREATOR-UX.mjs`: 10 pass (optional and preserved multiline background, grow/shrink sizing, file/drop routing, standalone memory preview, finalization eligibility, folder creation/reuse/concurrency, player and reconnect cases).
- `node QA-2052.mjs`: 140 standalone pass.
- `node --check`: all 3 modified/new JS modules pass.
- Browser end-to-end testing against the upcoming Tome version, including player save and actual Foundry folder permission behavior on 13.351 and 14.371, remains outstanding. The new tests use local mocks, not a live Foundry instance.
- Characteristic Point Redistribution is implemented: one point removed below the starting allocation enters a reserve; plus spends reserve first. A removed purchased level refunds its original XP cost. Level-by-level origin tracking preserves paid costs even if a free point is added above a paid level. Bounds are 1–5 in the ordinary wizard (existing archetype ratings above 5 remain intact), the total number of base points is conserved, and any unused points must be reassigned before finalization. Archetype changes reset allocation; resume and career changes preserve it. The optional world house rule is enabled by default; disabling it applies strict rules to new drafts without silently changing existing redistribution drafts. Wound/Strain formulas and Soak are recalculated from actual characteristics using their original archetype bases.
- GM-only Edit XP on the PC header permits one atomic edit of Starting, Earned and Spent totals with a live Available preview and optional reason. Each adjustment is recorded in its own ledger bucket, including Starting XP, which does not count towards Heroic progression. Rejects stale displayed totals, fractional/negative values, overspending and non-PC/unauthorized calls. Purchases, skills and characteristics are not rewritten.
- Request Roll participants and its configuration dialog use Foundry's existing modal option so underlying windows cannot intercept pointer events. Other participant pickers and desk forms are unchanged. Real dock overlap still needs browser confirmation.
- Updated regression: 142 tests with RC14 fixture, 17 Creator/GM XP/Request Roll UX tests, 11 changed/new JS files syntax checked. The old 2051 suite stops at the expected obsolete manual Additional Target assertion, identically on published QA.1; modern QA.2 coverage verifies native multi-target behavior. No claim that the archived 2051 suite passes unchanged.
- No release, installed system or test world changed.
