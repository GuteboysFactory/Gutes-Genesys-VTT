import assert from 'node:assert/strict';

const listeners = new Map();
globalThis.Hooks = {
    once(name, fn) { this.on(name, fn); },
    on(name, fn) { const rows = listeners.get(name) ?? []; rows.push(fn); listeners.set(name, rows); },
    callAll(name, ...args) { for (const fn of listeners.get(name) ?? []) fn(...args); }
};
globalThis.document = { addEventListener() {}, querySelectorAll: () => [] };
globalThis.MutationObserver = class { observe() {} disconnect() {} };
globalThis.CONFIG = {};
globalThis.game = { user: { id: 'gm', isGM: true }, users: { activeGM: { id: 'gm' } }, actors: new Map(), folders: { contents: [] } };
let created = 0;
globalThis.foundry = { documents: { Folder: { async create(data) { created++; const folder = { ...data, id: `folder-${created}` }; game.folders.contents.push(folder); return folder; } } } };

const { wireCreatorPortraitDrop, initialState, stepRequirements, renderIdentity, fitCreatorBackground } = await import('./dist/module/character-creator-wizard.js');
const { PC_FOLDER_PLACEMENT, placeFinishedPC, findPCFolder } = await import('./dist/module/character-creator-pc-folder.js');

let tests = 0;
async function test(name, fn) { await fn(); tests++; console.log('PASS', name); }

await test('Background remains optional and existing saved Concept text keeps its multiline content', () => {
    const background = '\nBorn in Sandpoint.\n\nNow travelling with <friends>.\n';
    const state = initialState({ wizard: { identity: { name: 'Jul', concept: background } } });
    assert.equal(state.identity.concept, background);
    assert.deepEqual(stepRequirements({ state }), []);
    const markup = renderIdentity({ state });
    assert.match(markup, /Background<textarea rows="1" data-creator-field="identity\.concept"/);
    assert.ok(markup.includes('\n\nBorn in Sandpoint.\n\nNow travelling with &lt;friends&gt;.\n</textarea>'));
    assert.match(markup, /background is optional and can be added later on the character sheet/);
    state.identity.concept = '';
    assert.deepEqual(stepRequirements({ state }), []);
    assert.doesNotMatch(renderIdentity({ state }), /data-creator-background[^>]*\brequired\b/);
});

await test('Background textarea expands and contracts to its actual content height', () => {
    const field = { style: {}, getClientRects: () => [{}], offsetHeight: 35, clientHeight: 33, scrollHeight: 33 };
    fitCreatorBackground(field); assert.equal(field.style.height, '35px');
    field.scrollHeight = 186; fitCreatorBackground(field); assert.equal(field.style.height, '188px');
    field.scrollHeight = 33; fitCreatorBackground(field); assert.equal(field.style.height, '35px');
});

const callbacks = new Map(), passed = [], warnings = [], classes = new Set();
const portrait = { classList: { add: c => classes.add(c), remove: c => classes.delete(c) }, contains: () => false };
const dialog = { addEventListener: (name, fn) => { callbacks.set(name, fn); } };
wireCreatorPortraitDrop(dialog, file => { passed.push(file); }, warning => { warnings.push(warning); });
function drag(files, { target = portrait, types = ['Files'] } = {}) {
    return { target: { closest: () => target }, dataTransfer: { files, types }, prevented: false, stopped: false, preventDefault() { this.prevented = true; }, stopPropagation() { this.stopped = true; } };
}
const image = new File(['mock-image'], 'jul.png', { type: 'image/png' });
await test('Portrait drop consumes the OS file and forwards the exact File object once', async () => {
    const hover = drag([]); callbacks.get('dragover')(hover);
    assert.equal(hover.prevented, true); assert.equal(hover.dataTransfer.dropEffect, 'copy'); assert.ok(classes.has('creator-art-dragover'));
    const drop = drag([image]); await callbacks.get('drop')(drop);
    assert.equal(drop.prevented, true); assert.equal(drop.stopped, true); assert.deepEqual(passed, [image]); assert.ok(!classes.has('creator-art-dragover'));
});
await test('Non-image and multiple-file drops are rejected, without navigating away', async () => {
    const invalid = drag([new File(['test'], 'readme.txt', { type: 'text/plain' })]); await callbacks.get('drop')(invalid);
    const multi = drag([image, image]); await callbacks.get('drop')(multi);
    assert.equal(invalid.prevented, true); assert.equal(multi.prevented, true); assert.equal(warnings.length, 2); assert.equal(passed.length, 1);
});
await test('Empty MIME from OS can use a recognized image extension; Foundry text drag is untouched', async () => {
    const file = new File(['mock-image'], 'portrait.webp'); await callbacks.get('drop')(drag([file])); assert.equal(passed.at(-1), file);
    const text = drag([], { types: ['text/plain'] }); await callbacks.get('drop')(text); assert.equal(text.prevented, false);
    const outside = drag([image], { target: null }); await callbacks.get('drop')(outside); assert.equal(outside.prevented, false);
});

await test('Standalone Forge opens with the dropped image in memory, without persisting an object URL or uploading', async () => {
    const { openPortraitTokenForge } = await import('./dist/module/portrait-token-forge-v1780.js');
    const sourceLabel = { textContent: '' };
    const handlers = new Map();
    const modal = { open: false, querySelector: key => key === '[data-forge-source-label]' ? sourceLabel : null,
        addEventListener(name, fn) { handlers.set(name, fn); }, showModal() { this.open = true; },
        close() { this.open = false; handlers.get('close')?.(); }, remove() {} };
    document.createElement = () => modal;
    document.body = { append() {} };
    globalThis.Image = class { set src(value) { this.loadedSrc = value; queueMicrotask(() => this.onload()); } };
    const session = openPortraitTokenForge({ wizardName: 'Jul', file: image });
    await new Promise(resolve => setImmediate(resolve));
    assert.ok(session.image); assert.match(session.image.loadedSrc, /^blob:/); assert.equal(sourceLabel.textContent, image.name);
    await assert.rejects(fetch(session.image.loadedSrc)); // object URL was disposed after decoding
    assert.equal(session.wizardInput, null); modal.close();
});

function actor(id, { type = 'character', role = 'pc', status = 'complete', marker = 'pending', owner = true } = {}) {
    const flags = { characterCreationDraft: { status, wizard: { version: 1 } }, [PC_FOLDER_PLACEMENT]: marker };
    const value = { id, type, system: { role }, isOwner: owner, folder: null, updates: [], getFlag: (_s, key) => flags[key], async update(change) { this.updates.push(change); this.folder = change.folder; flags[PC_FOLDER_PLACEMENT] = change[`flags.genesys-vtt.${PC_FOLDER_PLACEMENT}`]; } };
    game.actors.set(id, value); return value;
}
await test('Drafts, NPCs, existing completed actors without marker and synthetic actor are never moved', async () => {
    const cases = [actor('draft', { status: 'draft' }), actor('npc', { type: 'npc', role: 'nemesis' }), actor('old', { marker: 'done' }), actor('synthetic')]; game.actors.delete('synthetic');
    for (const a of cases) assert.equal(await placeFinishedPC(a), false);
    assert.equal(created, 0);
});
await test('First simultaneous finalized PCs create exactly one root Actor folder PC', async () => {
    game.folders.contents.push({ id: 'item-pc', name: 'PC', type: 'Item', folder: null }, { id: 'nested-pc', name: 'PC', type: 'Actor', folder: { id: 'parent' } });
    const a = actor('first'), b = actor('second');
    assert.deepEqual(await Promise.all([placeFinishedPC(a), placeFinishedPC(b)]), [true, true]);
    assert.equal(created, 1); assert.equal(findPCFolder().id, 'folder-1'); assert.equal(a.folder, b.folder); assert.equal(a.getFlag('genesys-vtt', PC_FOLDER_PLACEMENT), 'done');
    assert.equal(await placeFinishedPC(a), false); assert.equal(a.updates.length, 1);
});
await test('Player with active GM waits for the authenticated Actor update handoff; GM places once', async () => {
    const a = actor('player'); game.user = { id: 'player', isGM: false };
    assert.equal(await placeFinishedPC(a), false); assert.equal(a.folder, null);
    game.user = { id: 'gm', isGM: true };
    Hooks.callAll('updateActor', a, { flags: { 'genesys-vtt': { [PC_FOLDER_PLACEMENT]: 'pending' } } });
    await placeFinishedPC(a); assert.equal(a.folder, 'folder-1'); assert.equal(a.updates.length, 1); assert.equal(created, 1);
});
await test('No active GM: existing folder can be used by owner; missing folder defers until GM connects', async () => {
    const a = actor('offline'), b = actor('offline2'), c = actor('not-owner', { owner: false }); game.users.activeGM = null; game.user = { id: 'player', isGM: false };
    assert.equal(await placeFinishedPC(a), true); assert.equal(await placeFinishedPC(c), false);
    game.folders.contents = []; assert.equal(await placeFinishedPC(b), false); assert.equal(created, 1);
    game.user = { id: 'gm', isGM: true }; game.users.activeGM = { id: 'gm' };
    Hooks.callAll('userConnected'); await placeFinishedPC(b); assert.equal(b.folder, 'folder-2'); assert.equal(created, 2);
});
const creationService = await import('./dist/module/character-creation-service.js');
const { rebuildDraft, renderCharacteristics } = await import('./dist/module/character-creator-wizard.js');
const { adjustActorXpTotals } = await import('./dist/module/advancement-service.js');
const { normalizeXpProgression, ledgerBucketTotal, validateXpProgression } = await import('./dist/domain/advancement/index.js');
const { createCharacterDraft, selectDraftArchetype, selectDraftCareer, initialCharacteristicAllocation, moveCharacteristicLevel, applyCharacteristicAllocation, characteristicPointReserve, validateCharacterDraft } = creationService;
const archetype = { id: 'human', characteristics: { brawn: 2, agility: 2, intellect: 2, cunning: 2, willpower: 2, presence: 2 }, startingXp: 110, wounds: { base: 8, characteristicId: 'brawn' }, strain: { base: 12, characteristicId: 'willpower' }, silhouette: 2, defense: { melee: 1, ranged: 2 } };
const baseDraft = () => selectDraftCareer(selectDraftArchetype(createCharacterDraft(), archetype), { id: 'test', freeSkillChoices: 0 });
const base = archetype.characteristics;
const startAllocation = () => initialCharacteristicAllocation(base);

await test('Free starting point moves between characteristics, preserving XP and archetype formulas', () => {
    let allocation = moveCharacteristicLevel(base, startAllocation(), 'brawn', -1);
    let draft = applyCharacteristicAllocation(baseDraft(), allocation);
    assert.equal(draft.characteristicPointReserve, 1);
    assert.equal(draft.characteristics.brawn, 1);
    assert.equal(draft.derived.wounds, 9);
    assert.equal(draft.derived.soak, 1);
    assert.equal(draft.xpSpent, 0);
    assert.match(validateCharacterDraft(draft).errors.join(' '), /Reassign the remaining/);
    allocation = moveCharacteristicLevel(base, allocation, 'willpower', 1);
    draft = applyCharacteristicAllocation(baseDraft(), allocation);
    assert.equal(draft.characteristics.willpower, 3);
    assert.equal(draft.derived.strain, 15);
    assert.equal(draft.derived.silhouette, 2);
    assert.equal(draft.derived.meleeDefense, 1);
    assert.equal(draft.derived.rangedDefense, 2);
    assert.equal(draft.characteristicPointReserve, 0);
    assert.equal(draft.xpSpent, 0);
    assert.equal(validateCharacterDraft(draft).valid, true);
});
await test('A free point added above an XP-paid level preserves that exact purchase cost', () => {
    let allocation = moveCharacteristicLevel(base, startAllocation(), 'brawn', 1);
    allocation = moveCharacteristicLevel(base, allocation, 'presence', -1);
    allocation = moveCharacteristicLevel(base, allocation, 'brawn', 1);
    let draft = applyCharacteristicAllocation(baseDraft(), allocation);
    assert.equal(draft.characteristics.brawn, 4);
    assert.equal(draft.xpSpent, 30);
    assert.equal(draft.xpLedger.length, 1);
    allocation = moveCharacteristicLevel(base, allocation, 'brawn', -1);
    draft = applyCharacteristicAllocation(baseDraft(), allocation);
    assert.equal(draft.xpSpent, 30);
    assert.equal(draft.characteristicPointReserve, 1);
    allocation = moveCharacteristicLevel(base, allocation, 'brawn', -1);
    draft = applyCharacteristicAllocation(baseDraft(), allocation);
    assert.equal(draft.xpSpent, 0);
    assert.equal(draft.characteristicPointReserve, 1);
});
await test('Minimum 1, maximum 5, conserved base budget, malformed allocation and XP cap', () => {
    let allocation = startAllocation();
    for (let i=0;i<5;i++) allocation = moveCharacteristicLevel(base, allocation, 'brawn', -1);
    assert.equal(allocation.brawn.length, 1);
    for (let i=0;i<5;i++) allocation = moveCharacteristicLevel(base, allocation, 'agility', 1);
    assert.equal(allocation.agility.length, 5);
    assert.equal(characteristicPointReserve(base, allocation), 0);
    const invalid = startAllocation(); invalid.willpower.push('base');
    assert.throws(() => applyCharacteristicAllocation(baseDraft(), invalid), /budget exceeded/);
    invalid.willpower = ['xp'];
    assert.throws(() => applyCharacteristicAllocation(baseDraft(), invalid), /Invalid/);
    let tooExpensive = startAllocation();
    for(let i=0;i<3;i++) tooExpensive = moveCharacteristicLevel(base, tooExpensive, 'brawn', 1);
    assert.throws(() => applyCharacteristicAllocation(baseDraft(), tooExpensive), /Not enough XP/);
});
await test('Actual wizard rebuild persists exact allocation across save/resume and renders free-point UI', () => {
    game.genesysCreation = { rules: creationService.DEFAULT_CREATION_RULES, characteristicIds: creationService.CHARACTERISTIC_IDS,
      createDraft: createCharacterDraft, selectArchetype: selectDraftArchetype, selectCareer: selectDraftCareer,
      purchaseCharacteristic: creationService.purchaseDraftCharacteristic, characteristicCost: creationService.characteristicPurchaseCost };
    game.genesysContent = {};
    let houseRule = true;
    game.settings = { get: (_s,k)=>k==='creatorRedistributeCharacteristics'?houseRule:'realms-of-terrinoth' };
    let state = initialState(null);
    state.archetypeId = 'custom:archetype';
    state.customArchetype.characteristics = {...base};
    state.customArchetype.startingXp = 110;
    let draft = rebuildDraft(state);
    assert.ok(state.characteristicAllocation);
    state.characteristicAllocation = moveCharacteristicLevel(draft.startingCharacteristics, state.characteristicAllocation, 'brawn', -1);
    draft = rebuildDraft(state);
    assert.match(renderCharacteristics({ state, draft }), /Points to move <strong>1/);
    assert.match(renderCharacteristics({ state, draft }), /free point \(0 XP\)/);
    state = initialState(JSON.parse(JSON.stringify(draft)));
    houseRule = false;
    draft = rebuildDraft(state); // already-started draft stays intact
    assert.equal(draft.characteristicPointReserve, 1);
    assert.equal(draft.characteristics.brawn, 1);
    const strict = initialState(null); strict.archetypeId = 'custom:archetype';
    strict.customArchetype.characteristics = {...base};
    strict.customArchetype.startingXp=110;
    const strictDraft = rebuildDraft(strict);
    assert.equal(strict.characteristicAllocation, null);
    assert.doesNotMatch(renderCharacteristics({state:strict,draft:strictDraft}), /Points to move/);
});

function xpActor(role = 'pc') {
    return { id: 'xp-test', type: role === 'pc' ? 'character' : 'npc', system: {role, xp: { starting: 100, earned: 20, spent: 80, ledger: [] }, skills: [{id:'brawl', rank:2}], characteristics: {...base} }, updates: [],
        async update(patch) { this.updates.push(patch); for(const [key,value] of Object.entries(patch)) this.system.xp[key.split('.').at(-1)] = structuredClone(value); return this; } };
}
await test('GM edits all XP totals atomically; ledger keeps starting, earned and spent distinct', async () => {
    const a = xpActor(), existingSkills = structuredClone(a.system.skills);
    const before = normalizeXpProgression(a.system.xp);
    const result = await adjustActorXpTotals(a, {starting:110,earned:35,spent:95}, {expected:before, reason:'Session correction'});
    assert.equal(a.updates.length, 1);
    assert.equal(result.after.available, 50);
    assert.equal(result.after.ledger.filter(e=>e.kind==='gm-adjustment').length, 3);
    assert.equal(ledgerBucketTotal(result.after.ledger,'starting'),10);
    assert.equal(ledgerBucketTotal(result.after.ledger,'earned'),35);
    assert.equal(ledgerBucketTotal(result.after.ledger,'spent'),95);
    assert.equal(validateXpProgression(result.after).warnings.length,0);
    assert.deepEqual(a.system.skills, existingSkills);
    assert.ok(result.entries.every(e=>e.createdBy==='gm'));
    assert.equal((await adjustActorXpTotals(a, {starting:110,earned:35,spent:95})).entries.length,0);
    assert.equal(a.updates.length,1);
});
await test('GM XP rejects stale, unauthorized, non-PC, fractional, negative and overspent totals without writes', async () => {
    const a = xpActor(), valid = {starting:110,earned:20,spent:80};
    await assert.rejects(adjustActorXpTotals(a,valid,{expected:{starting:99,earned:20,spent:80}}), /changed/);
    await assert.rejects(adjustActorXpTotals(a,{...valid,starting:1.5}),/whole numbers/);
    await assert.rejects(adjustActorXpTotals(a,{...valid,spent:-1}),/whole numbers/);
    await assert.rejects(adjustActorXpTotals(a,{...valid,spent:200}),/cannot exceed/);
    await assert.rejects(adjustActorXpTotals(xpActor('nemesis'),valid),/Player Character/);
    game.user.isGM=false;
    await assert.rejects(adjustActorXpTotals(a,valid),/Only the GM/);
    game.user.isGM=true;
    assert.equal(a.updates.length,0);
});
await test('Request Roll uses a native modal and ordinary participant selection remains non-modal', async () => {
    const { participants } = await import('./dist/module/picker21.js');
    const seen = [];
    foundry.utils = { randomID: ()=>'qa-modal' };
    foundry.applications = {api:{DialogV2:{async wait(config){seen.push(config);return null;}}}};
    game.users.contents = [];
    globalThis.canvas = {scene:null,tokens:{placeables:[],controlled:[]}};
    Hooks.off = ()=>{};
    const target = {uuid:'Actor.qa-modal',name:'QA',system:{role:'pc'}};
    await participants([target],{request:true,title:'Request Roll',initial:[]});
    await participants([target],{request:false,title:'Add participants',initial:[]});
    assert.equal(seen[0].modal,true);
    assert.equal(seen[1].modal,false);
    assert.equal(seen[0].buttons[1].label,'Continue');
});
console.log(`${tests} Character Creator, GM XP and Request Roll UX tests passed`);
