# Genesys VTT 0.1.2052-qa.2 – local QA candidate

*Quality assured by rats.* No live rats participated in this software testing.

## Changes since QA.1

- Character Creator: drag a local image onto the portrait and open Tome Token Builder with the original File; native Portrait & Token Forge remains the fallback if Tome is absent. Upload occurs on save, not drop.
- Background replaces Concept, accepts multiline text, grows with content and remains optional. Existing draft text is preserved.
- Completed PCs go into the root Actor folder PC; create it once when necessary. Drafts and older unmarked PCs are not moved. With a player and no active GM, missing-folder placement is deferred until a GM connects.
- Characteristics: optional world house rule (on by default) allows moving starting characteristic points; a free point never consumes XP, and removing a purchased level refunds its original cost. Existing drafts retain the policy on which they were started. Unused starting points must be reassigned before completion. Ordinary creation max 5, minimum 1. No effect on already completed PCs.
- GM-only PC header Edit XP: correct starting, earned and spent totals and see the resulting available XP. Preserve purchase data and audit each change in the XP Ledger. Starting XP does not contribute to earned-XP Heroic progression.
- Request Roll: both GM selection and configuration dialogs use the native Foundry modal option so other windows cannot intercept their clicks. Existing non-request pickers and forms remain non-modal.

## Verification

- 142 tests in the 2052 integration regression with the RC14 fixture and 17 focused Creator/GM XP/Request Roll UX tests.
- All 11 new or modified JS files checked for syntax; actual Foundry v13.351 and v14.371 Handlebars libraries compile all 6 system templates. Manifest dependencies and relative static imports checked.
- Archived 2051 tests are not the current acceptance suite: they stop at the old manual Additional Target expectation, also reproduced on QA.1. The 2052 tests cover native multi-target casting instead.
- Real client QA of the new code is pending. The published QA.1 GM live test of Career Guide, Characteristic requests and Dice Vault passed; it is not a QA.2 verification.
- Test actual GM/player Character Creator, draft restore, free points and XP purchase/refund, portrait drop/save via updated Tome, folder creation/ownership, XP editor and ledger, and modal overlap on both Foundry versions. The existing compatibility declarations are retained, not new certification.
- No change to external testserver, GitHub, GAP or Tome. No new import approval gate. This is a local candidate only.

Existing special-rule limitations remain in the section workstates. Do not equate complete file import with executable mechanics for every source record.
