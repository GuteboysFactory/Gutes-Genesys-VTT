# Genesys VTT 0.1.2052-qa.1 – QA prerelease

**Proudly rat-tested.** No rats were harmed during development.

This candidate includes all four 2052 engine development sections and the two Fire usability features: searchable Characteristic checks at the end of Request Roll's Skill list, plus the optional color-coded Career Talent Library guidance. Ordinary purchase requirements and actor state are unchanged by recommendations.

## QA status
- 142 automated Node tests passed with local RC14 baseline fixture; 140 self-contained tests passed without the optional external fixture.
- All changed JavaScript modules checked; all 290 relative static JS import dependencies resolved.
- All six Handlebars templates precompiled with both local Foundry versions' actual Handlebars libraries (v13.351 and v14.371).
- Both isolated servers loaded 2052 development code, migrated disposable copied test worlds and served HTTP 200 on loopback. Further authenticated interactive client testing was blocked before completion by the normal Foundry license/service contact requiring explicit approval. No successful live client QA is claimed.
- Manifest compatibility retains the prior owner-approved minimum 13.351 and verified 14.371 values. Interactive testing of this exact QA build is outstanding.
- GitHub and the external testserver remain unchanged. The ZIP is a QA prerelease, not a published release.

## GM-first acceptance
Check ordinary encounter and spellcasting, creature actions and contextual Item effects, actual damage/Strain/temporary Wound receipt, no duplicate action, once/session/round/day use, and state on reload.
Verify both of Fire's features using a real GM and player: search for all six Characteristics and approve a check; confirm one roll with the actor's current characteristic. Verify Career guide Off, Recommended, Strong matches, and all-guidance colors; ordinary XP purchasing and filters must remain unchanged.
Verify existing Private Vault/Player View behavior with standard NPC attacks available and GM-only notes private. Repeat with v13.351 and v14.371.

## Known limitations
The engine implements typed, explicitly configured mechanics; it does not automatically grant incomplete source data.
Incomplete source-specific spell recipes, special procedures and bespoke item rule mappings must not be counted as automatically implemented. Individual reserve integration is not universal for every special direct harm path. No new QA toggle or extra campaign approval barrier. GAP and Tome are not part of this package.
