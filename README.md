# Genesys VTT — 0.1.2050-qa.2 (M2 QA)

**Current QA build:** 0.1.2050-qa.2. Manifest compatibility: minimum Foundry 13.351, verified 14.371 (release-owner approved). This is a QA pre-release, NOT a completed M2 or production security sign-off. Independent live QA of this exact build on both Foundry versions remains outstanding.

Install/update manifest: https://raw.githubusercontent.com/GuteboysFactory/Gutes-Genesys-VTT/qa/system.json

Test protocol: [M2-TEST.txt](M2-TEST.txt). Run the standalone automated regression tests with `node QA-2050.mjs` (67 tests; 68 with installed Tome QA.23 exports and a simulated private store). The build adds protected initiative support and preserves earlier equipment, conditions, talent, magic and encounter work. The separate protected runtime remains limited; normal Standard NPC automation does not require the private attack QA adapter. No GAP campaign, live world, or private Vault data is included.

The main branch and earlier documentation remain historical; the following section describes the previous 0.0.1889 baseline.

---

# Genesys VTT — QA v0.0.1889

v1889 fixes Rules & Equipment navigation and adds three native English Journals: Core Rules overview, Realms of Terrinoth overview and a detailed user manual. Connect your full rulebook PDFs using the two Journal PDF settings in Configure Settings. The PDFs are not bundled in the public system package. See [v1889 delivery and checks](docs/V1889_JOURNALS.md).

Foundry target: v13.351. v14 remains unverified.

Combined delivery completes the three selected roadmap blocks: GM Tools; Combat, reactions and magic; Setting, rules and content. Includes source reconciliation, recovery/consumables, action economy and critical lifecycle, two-weapon combat, crafting/alchemy, mounted rules, equipment modifications and runebound shards.

- [Current roadmap](ROADMAP.md)
- [Remaining work and agreed 1.0 scope](docs/REMAINING_WORK_AFTER_V1889.md)
- [Implementation, source evidence and automation boundaries](docs/V1888_RULE_RECONCILIATION.md)
- [QA results and deferred live protocol](TEST_PROTOCOL_v0.0.1888.md)
- [Individual audit requirements](docs/v1888-audit-requirements.json)

v1888 baseline: 94 automated test files passed; one Chromium test is blocked. Live verification is deferred after 1.0 by GM decision. Native references and GM-resolved special/narrative rules are documented; this is not a claim that every published ability is automatically executed.

The notes below describe the earlier rule-engine foundation.

# Genesys VTT 0.0.14 — Talents & Rule Elements

Foundry VTT v13.351+ development build for the Genesys rules engine.

## 0.0.14A — Rule Engine Foundation

This first 0.0.14 step establishes the data and domain contracts before wiring talents into live check/combat automation.

- Adds `talent` as a first-class Item type with tier, rank/ranked, activation, source metadata, tags, notes, and structured Rule Elements.
- Adds generic Rule Element predicates, data predicates, costs, timing windows, and usage scopes (`hit`, `check`, `turn`, `round`, `encounter`, `session`).
- Adds reusable check-modifier conversion primitives for dice add/remove, upgrade/downgrade, difficulty changes, and characteristic/skill overrides.
- Adds actor Talent collection plus usage/lifecycle state stored through generic actor flags and scene/session scope keys.
- Adds development fixtures for Core Parry and Terrinoth Finesse as actual Talent Items.
- Exposes the foundation through `game.genesysRules` for deterministic live QA without replacing the verified 0.0.13 combat/reaction flow yet.

Automatic Talent-driven reaction/check integration is deliberately deferred to the next 0.0.14 substep after this foundation loads cleanly in Foundry.

## Baseline

`main` remains the verified 0.0.13 Minion/Rival/Nemesis + Encounter baseline until 0.0.14 is live-tested and approved.
