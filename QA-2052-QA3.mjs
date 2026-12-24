import assert from 'node:assert/strict';

const listeners = new Map();
globalThis.Hooks = { on(n, f) { const list = listeners.get(n) ?? []; list.push(f); listeners.set(n, list); }, once(n, f) { this.on(n, f); }, callAll(n, ...a) { for (const f of listeners.get(n) ?? []) f(...a); } };
globalThis.game = { user: { id: 'gm', isGM: true }, users: { activeGM: { id: 'gm' } }, settings: { get: () => 'core-only' }, actors: new Map(), world: { id: 'qa3' }, modules: new Map() };
globalThis.canvas = { ready: true, scene: { id: 'scene' }, tokens: { placeables: [] } };
globalThis.document = { addEventListener() {}, querySelectorAll: () => [], createElement: () => ({}) };
globalThis.ui = { windows: {}, notifications: { warn() {}, info() {} } };
globalThis.CONFIG = {};
globalThis.foundry = { utils: { deepClone: structuredClone, randomID: () => crypto.randomUUID() } };
const { REALMS_OF_TERRINOTH_MAGIC_RULES } = await import('./dist/module/content-packs/realms-of-terrinoth-skills-magic.js');
game.genesysContent = { getMagicRules: id => id === 'realms-of-terrinoth' ? REALMS_OF_TERRINOTH_MAGIC_RULES : {} };
const { getActorSkillDefinitions, completeProfileSkillRows } = await import('./dist/module/skills-service.js');
const { draftActorUpdate, createCharacterDraft } = await import('./dist/module/character-creation-service.js');
const { repairCreatorNotes } = await import('./dist/module/character-creation-heroic-motivation.js');
const { evaluateActorSkillPurchase, purchaseActorSkill, actorAvailableXp } = await import('./dist/module/advancement-service.js');
const { listCombatTargets, resolveCombatTargetReference, bindCombatTargetSelectors } = await import('./dist/module/combat-service.js');
const { listMagicTargets, resolveMagicTarget } = await import('./dist/module/magic-resolution-service-v1800.js');
const { listNarrativeDiceRecipients, sendNarrativeDice } = await import('./dist/module/narrative-dice-transfer-v1818.js');
const { actorTargetAllowed } = await import('./dist/module/target-visibility-v2052.js');
const sid = 'genesys-vtt';
const gm = game.user, player = { id: 'player', isGM: false };
let tests = 0;
async function test(name, fn) { await fn(); tests++; console.log('PASS', name); }
function actor(id, { type = 'character', role = 'pc', permission = 0, name = id } = {}) {
    const a = { id, uuid: `Actor.${id}`, name, type, permission, writes: [], flags: { [sid]: { rulesProfile: 'realms-of-terrinoth' } }, items: [], system: { role, profile: { notes: '' }, motivations: { notes: '' }, xp: { starting: 110, earned: 0, spent: 60, ledger: [] }, skills: [{ id: 'arcana', rank: 2, career: true, sourceId: 'creation' }, { id: 'discipline', rank: 0, career: true, sourceId: 'career' }, { id: 'custom-lore', rank: 1, career: false, sourceId: 'custom' }], wounds: { value: 0, threshold: 10 }, strain: { value: 0, threshold: 10 }, } ,
        get isOwner() { return game.user.isGM || this.permission >= 3; },
        testUserPermission(user, level) { return user.isGM || this.permission >= ({ LIMITED: 1, OBSERVER: 2, OWNER: 3 }[level] ?? 4); },
        getFlag(s, k) { return this.flags[s]?.[k]; },
        async update(patch) { this.writes.push(structuredClone(patch)); for (const [k,v] of Object.entries(patch)) { const parts = k.split('.'); let cur = this; for (const part of parts.slice(0,-1)) cur = cur[part] ??= {}; cur[parts.at(-1)] = structuredClone(v); } return this; },
    };
    game.actors.set(id, a); return a;
}
const rat = actor('rat', { permission: 3, name: 'Test Rat 2052' });
const rows = () => rat.system.skills;
const rank = id => rows().find(r => r.id === id)?.rank;
const notes = 'A rat begins its journey.\n\nCheese awaits.';

await test('New Terrinoth draft has every defined skill, retains ranks and source and does not invent ranks', () => {
    const draft = createCharacterDraft({ settingId: 'realms-of-terrinoth' });
    draft.skills = { arcana: { rank: 2, career: true, sourceId: 'creation' }, 'custom-lore': { rank: 1, career: false, sourceId: 'custom' } };
    draft.motivation = { notes };
    const update = draftActorUpdate(draft), skills = update['system.skills'];
    assert.equal(getActorSkillDefinitions(rat).length, 33);
    assert.equal(skills.length, 34);
    assert.deepEqual(skills.slice(0, 33).map(r => r.id), getActorSkillDefinitions(rat).map(r => r.id));
    assert.equal(skills.find(r => r.id === 'arcana').rank, 2);
    assert.equal(skills.find(r => r.id === 'arcana').sourceId, 'creation');
    assert.equal(skills.find(r => r.id === 'athletics').rank, 0);
    assert.equal(skills.find(r => r.id === 'custom-lore').rank, 1);
    assert.equal(update['system.profile.notes'], notes);
    draft.motivation.notes = '';
    assert.ok(!('system.profile.notes' in draftActorUpdate(draft)));
});

await test('Sparse existing PC previews an untrained non-career skill without editing Actor or XP', () => {
    game.user = player;
    const check = evaluateActorSkillPurchase(rat, 'athletics', 1);
    assert.equal(check.allowed, true); assert.equal(check.cost, 10); assert.equal(check.currentRank, 0);
    assert.equal(rows().length, 3); assert.equal(rat.writes.length, 0); assert.equal(actorAvailableXp(rat), 50);
});

await test('Owner buys missing Athletics rank and later next rank at the correct XP cost', async () => {
    await purchaseActorSkill(rat, 'athletics', 1);
    assert.equal(rank('athletics'), 1); assert.equal(actorAvailableXp(rat), 40); assert.equal(rows().length, 34);
    assert.equal(rank('arcana'), 2); assert.equal(rank('custom-lore'), 1); assert.equal(rows().find(r => r.id === 'arcana').sourceId, 'creation');
    await purchaseActorSkill(rat, 'athletics', 2); assert.equal(rank('athletics'), 2); assert.equal(actorAvailableXp(rat), 25);
    await purchaseActorSkill(rat, 'discipline', 1); assert.equal(rank('discipline'), 1); assert.equal(actorAvailableXp(rat), 20);
});

await test('Existing rule restrictions and ownership still apply, no writes on rejected purchases', async () => {
    const before = rat.writes.length;
    assert.equal(evaluateActorSkillPurchase(rat, 'divine', 1).allowed, false);
    await assert.rejects(purchaseActorSkill(rat, 'divine', 1), /career skill/);
    await assert.rejects(purchaseActorSkill(rat, 'fake-skill', 1), /Unknown actor skill/);
    await assert.rejects(purchaseActorSkill(rat, 'athletics', 5));
    rat.permission = 2;
    await assert.rejects(purchaseActorSkill(rat, 'discipline', 2), /permission/);
    rat.permission = 3;
    assert.equal(rat.writes.length, before);
});

await test('Legacy completed creator notes restored once, preserves manual edits and optional blank notes', async () => {
    game.user = gm;
    function legacy(id, profileNotes = '', saved = notes, status = 'complete') {
        const a = actor(id); a.flags[sid].characterCreationDraft = { status, motivation: { notes: saved } };
        a.system.profile.notes = profileNotes; a.system.motivations.notes = saved; return a;
    }
    const old = legacy('old'); assert.equal(await repairCreatorNotes(old), true); assert.equal(old.system.profile.notes, notes);
    old.system.profile.notes = ''; assert.equal(await repairCreatorNotes(old), false); assert.equal(old.system.profile.notes, '');
    const edited = legacy('edited', 'My later text'); assert.equal(await repairCreatorNotes(edited), true); assert.equal(edited.system.profile.notes, 'My later text');
    const incomplete = legacy('incomplete', '', notes, 'draft'); assert.equal(await repairCreatorNotes(incomplete), false);
    const blank = legacy('blank', '', ''); assert.equal(await repairCreatorNotes(blank), false);
    const changed = legacy('changed'); changed.system.motivations.notes = 'New notes'; assert.equal(await repairCreatorNotes(changed), false);
    const otherGM = legacy('otherGM'); game.user = { id:'gm2', isGM:true }; assert.equal(await repairCreatorNotes(otherGM), false);
    game.user = player; assert.equal(await repairCreatorNotes(otherGM), false); game.user = gm;
});

// Reproduce a campaign-sized world with only one owner, one shared target,
// and locally visible scene tokens. No off-scene or hidden target names.
game.actors.clear(); game.actors.set(rat.id,rat);
const ally = actor('ally', { permission: 2, name:'Shared Ally' });
const limited = actor('limited', { permission: 1, type:'npc', role:'rival', name:'Limited portrait' });
const seen = actor('seen', { type:'npc', role:'rival', name:'Secret actor name' });
const hidden = actor('hidden', { type:'npc', role:'rival', name:'Hidden NPC' });
const fog = actor('fog', { type:'monster', role:'nemesis', name:'Fog NPC' });
const distant = actor('distant', { type:'monster', role:'nemesis', name:'Other scene NPC' });
for (let i=0; i<210; i++) actor(`spoiler${i}`, { type:'npc', role:'rival', name:`Spoiler ${i}` });
function token(id, a, { name=a.name, visible=true, isVisible=true, hidden=false, scene='scene', destroyed=false }={}) {
    return { id, actor:a, name, visible, isVisible, destroyed, document:{id,actorId:a.id,hidden,parent:{id:scene}} };
}
const seenToken=token('seenToken',seen,{name:'Mysterious Stranger'});
const hiddenToken=token('hiddenToken',hidden,{hidden:true});
const fogToken=token('fogToken',fog,{isVisible:false});
const distantToken=token('distantToken',distant,{scene:'elsewhere'});
const allyToken=token('allyToken',ally,{hidden:true});
canvas.tokens.placeables=[seenToken,hiddenToken,fogToken,distantToken,allyToken];

await test('GM retains all 216 other actors; aliases and scene references still work', () => {
    game.user=gm;
    const list=listCombatTargets(rat); assert.equal(list.length,216);
    assert.equal(resolveCombatTargetReference('actor:spoiler200'),game.actors.get('spoiler200'));
    assert.equal(resolveCombatTargetReference('token:hiddenToken'),hidden);
});
await test('Player sees only shared world Actor and visible current token, not 210 spoilers, hidden/Fog or off-scene tokens', () => {
    game.user=player;
    assert.deepEqual(listCombatTargets(rat).map(r=>[r.id,r.name]),[['token:seenToken','Mysterious Stranger [Token]'],['actor:ally','Shared Ally [Actor]']]);
    assert.deepEqual(listMagicTargets(rat).map(r=>r.id),['self','token:seenToken','actor:ally']);
    assert.equal(resolveMagicTarget(rat,'self'),rat);
    assert.equal(resolveCombatTargetReference('actor:ally'),ally);
    assert.equal(resolveCombatTargetReference('token:seenToken'),seen);
    for (const ref of ['actor:limited','actor:hidden','actor:seen','actor:spoiler200','token:hiddenToken','token:fogToken','token:distantToken']) {
        assert.equal(resolveCombatTargetReference(ref),null); assert.equal(resolveMagicTarget(rat,ref),null);
    }
});
await test('Dice Vault recipient discovery follows same permission and visible token rule; stale transfers fail locally', async () => {
    assert.deepEqual(listNarrativeDiceRecipients().map(r => r.name).sort(), ['Mysterious Stranger','Shared Ally','Test Rat 2052'].sort());
    assert.equal(actorTargetAllowed(hidden),false);
    await assert.rejects(sendNarrativeDice(rat.id,hidden.id,'boost'), /not available/);
});
await test('A hidden token cannot mask a genuinely shared world Actor; no stale scene references during teardown', () => {
    canvas.ready=false; assert.deepEqual(listCombatTargets(rat).map(r=>r.id),['actor:ally']);
    assert.equal(resolveCombatTargetReference('token:seenToken'),null);
    canvas.ready=true; seenToken.visible=false; assert.deepEqual(listCombatTargets(rat).map(r=>r.id),['actor:ally']);
    seenToken.visible=true;
});
await test('Open attack dropdown preserves an allowed selection, drops names and stale selections as sight changes', () => {
    const events = new Map();
    const select={ options:[{value:'',textContent:'Select target'}], value:'', isConnected:true, addEventListener(n,f){events.set(n,f)}, replaceChildren(...opts){this.options=opts;} };
    const root={querySelectorAll:()=>[select]};
    bindCombatTargetSelectors(root,rat);
    select.value='actor:ally'; events.get('focus')(); assert.equal(select.value,'actor:ally');
    select.value='token:seenToken'; seenToken.isVisible=false; events.get('focus')();
    assert.equal(select.value,''); assert.deepEqual(select.options.map(o=>o.value),['','actor:ally']);
    seenToken.isVisible=true; limited.permission=2; events.get('pointerdown')();
    assert.ok(select.options.some(o=>o.value==='actor:limited')); limited.permission=1;
});
console.log(`${tests} focused QA.3 tests passed`);
