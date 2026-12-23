import assert from 'node:assert/strict';
globalThis.Hooks={once(){},on(){},callAll(){}};
globalThis.game={user:{id:'gm',isGM:true},settings:{get:()=> 'publicroll'},world:{id:'test'},modules:new Map(),actors:new Map()};
globalThis.canvas={scene:null,tokens:{placeables:[]}};
globalThis.foundry={utils:{deepClone:structuredClone,randomID:()=>crypto.randomUUID()}};
globalThis.ui={windows:{},notifications:{warn(){},info(){}}};
globalThis.document={addEventListener(){},querySelectorAll:()=>[]};
globalThis.CONFIG={};
const {REALMS_OF_TERRINOTH_MAGIC_RULES}=await import('./dist/module/content-packs/realms-of-terrinoth-skills-magic.js');
game.genesysContent={getMagicRules:()=>REALMS_OF_TERRINOTH_MAGIC_RULES};
const magic=await import('./dist/module/magic-action-service-v1790.js');
const {display31}=await import('./dist/module/tome-roll.js');
const {resultToChatHtml}=await import('./dist/module/dice-ui.js');
const {weapon44}=await import('./dist/module/vault44.js');
const {withMagicCast,spendMagicAction}=await import('./dist/module/magic49-cast.js');
const {keep32,restore32,privateState34}=await import('./dist/module/visibility32.js');
const {resolveMagicAction}=await import('./dist/module/magic-resolution-service-v1800.js');
const {runeMagicPlan,runeDiscount}=await import('./dist/domain/runes/runes.js');
function actor(role='pc'){
 const a={id:crypto.randomUUID(),type:role==='pc'?'character':'npc',name:role==='pc'?'Gute Trueblood':'Aldern Foxglove',hasPlayerOwner:role==='pc',isOwner:true,img:'icons/svg/mystery-man.svg',flags:{'genesys-vtt':{rulesProfile:'realms-of-terrinoth'}},items:[],system:{role,characteristics:{brawn:3,agility:2,intellect:4,cunning:3,willpower:3,presence:2},skills:['arcana','divine','primal','runes','verse','knowledge-lore'].map(id=>({id,rank:2,career:true})),wounds:{value:0,threshold:20},strain:{value:0,threshold:15},soak:3,defense:{melee:0,ranged:0},conditions:[],criticalInjuries:[]},getFlag(s,k){return this.flags[s]?.[k]},async setFlag(s,k,v){(this.flags[s]??={})[k]=v},async update(p){for(const [k,v] of Object.entries(p)){const seg=k.split('.');let cur=this;for(const x of seg.slice(0,-1))cur=cur[x]??={};cur[seg.at(-1)]=v;}return this;}};
 a.uuid='Actor.'+a.id;game.actors.set(a.id,a);return a;
}
function item(id,contentId,tags=[],equipped=true,damage=0){return {id,name:id,type:'implement',system:{tags,equipped,damage,provenance:{sourceId:contentId}},getFlag(){}}}
let tests=0;
async function test(name,fn){await fn();tests++;console.log('PASS '+name)}
const a=actor(),npc=actor('nemesis');
await test('Terrinoth magic skill matrix and base attack',()=>{
 const state=magic.getActorMagicState(a);
 assert.deepEqual(state.skills.find(s=>s.id==='verse').actions,['augment','curse','dispel','heal','utility']);
 const p=magic.prepareMagicAction(a,{skillId:'arcana',actionId:'attack'});
 assert.equal(p.totalDifficulty,1);assert.equal(p.attackBaseDamage,4);assert.equal(p.magicCostStrain,2);
});
await test('Magic action rank and career gate',()=>{
 const row=a.system.skills.find(s=>s.id==='arcana');row.rank=0;assert.throws(()=>magic.prepareMagicAction(a,{skillId:'arcana',actionId:'attack'}));row.rank=2;row.career=false;assert.throws(()=>magic.prepareMagicAction(a,{skillId:'arcana',actionId:'attack'}));row.career=true;
 assert.throws(()=>magic.prepareMagicAction(a,{skillId:'verse',actionId:'attack'}));assert.throws(()=>magic.prepareMagicAction(actor('minion'),{skillId:'arcana',actionId:'attack'}));
});
await test('Implement availability, prefix and first free Range',()=>{
 a.items=[item('staff','rot-equipment:magic-staff',[],true,4),item('stowed','rot-equipment:magic-wand',[],false,3),item('broken','rot-equipment:magic-tome')];a.flags['genesys-vtt'].itemDamage={broken:3};
 assert.deepEqual(magic.listActorMagicImplements(a).map(i=>i.id),['staff']);
 assert.throws(()=>magic.prepareMagicAction(a,{skillId:'arcana',actionId:'attack',implementId:'stowed'}));
 assert.throws(()=>magic.prepareMagicAction(a,{skillId:'arcana',actionId:'attack',implementId:'invalid'}));
 const p=magic.prepareMagicAction(a,{skillId:'arcana',actionId:'attack',implementId:'staff',effects:{range:2}});assert.equal(p.totalDifficulty,2);assert.equal(p.attackBaseDamage,8);
});
await test('Rune requires a shard; non-Runes cannot use it; collection cost',()=>{
 assert.throws(()=>magic.prepareMagicAction(a,{skillId:'runes',actionId:'attack',implementId:'staff'}));
 a.items.push(item('collection','rot-equipment-expansion:rune-of-collection',['magic-implement','runebound-shard'],true,3));
 assert.throws(()=>magic.prepareMagicAction(a,{skillId:'arcana',actionId:'attack',implementId:'collection'}));
 const p=magic.prepareMagicAction(a,{skillId:'runes',actionId:'attack',implementId:'collection',effects:{range:1}});
 assert.equal(p.magicCostStrain,1);assert.equal(p.totalDifficulty,1);
});
await test('Sunburst forced Holy effect survives normalization',()=>{
 a.items.push(item('sun','rot-equipment-expansion:sunburst-rune',['runebound-shard'],true,3));
 const p=magic.prepareMagicAction(a,{skillId:'runes',actionId:'attack',implementId:'sun'});
 assert.equal(p.totalDifficulty,1);assert.ok(p.selected.some(e=>e.effect.id==='holy-unholy'));
});
await test('Difficulty over Formidable is rejected',()=>assert.throws(()=>magic.prepareMagicAction(a,{skillId:'arcana',actionId:'attack',effects:{range:3,empowered:1,destructive:1}}),/Formidable/));
await test('Caster mutex rejects reentry and releases after errors',async()=>{
 let release;const first=withMagicCast(a,()=>new Promise(r=>release=r));
 await assert.rejects(withMagicCast(a,async()=>{}),/already/);release();await first;
 await assert.rejects(withMagicCast(a,async()=>{throw Error('test')}),/test/);
 assert.equal(await withMagicCast(a,async()=>42),42);
 game.user.isGM=false;a.isOwner=false;await assert.rejects(withMagicCast(a,async()=>{}),/ownership/);a.isOwner=true;game.user.isGM=true;
});
await test('Outside encounter no action command; strain still validated',async()=>{
 await spendMagicAction(a,2);a.system.strain.value=15;await assert.rejects(spendMagicAction(a,2));a.system.strain.value=0;
});
const dice=[{type:'proficiency',faceIndex:1,symbols:{success:1}}],result={dice,net:{success:3,threat:3},succeeded:true};
await test('Protected attack public damage card and no profile data',()=>{
 const ctx={actor:npc,target:a,kind:'combat',mode:'melee',vault44:true,weapon37:{name:'PRIVATE Skinsaw Claws',img:'private.webp'},skill37:'SECRET',before31:6,soak31:7,total37:0,applied27:true,damage27:0,track27:'wounds'};
 const card=display31(ctx,result,{npc:true},resultToChatHtml);
 assert.match(card.content,/Melee Attack/);assert.match(card.content,/Damage<b>6<\/b>/);assert.match(card.content,/Soak<b>\u22127<\/b>/);assert.match(card.content,/Total Damage<b>0<\/b>/);assert.match(card.content,/0 Wounds applied/);assert.match(card.content,/Damage Details/);assert.doesNotMatch(JSON.stringify(card),/PRIVATE|Skinsaw|private.webp|SECRET/);
 const hidden=display31({...ctx,target:actor('nemesis')},result,{npc:true},resultToChatHtml);assert.doesNotMatch(hidden.content,/Damage<b>/);
 const failed=display31(ctx,{...result,succeeded:false},{npc:true},resultToChatHtml);assert.doesNotMatch(failed.content,/Damage<b>/);
});
await test('Public GM local state preserved without replacing the public DOM',()=>{
 const data={content:'<div>public</div>',flags:{'genesys-vtt':{}}};
 const msgData=keep32(data,'<div>private</div>','public','GM',{x:42},true);
 const msg={id:'message-1',author:{id:'gm'},flags:msgData.flags,getFlag(s,k){return this.flags[s]?.[k]}};
 const host={replaceChildren(){throw Error('DOM changed')}};
 assert.equal(restore32(msg,{querySelector(){return host}}),true);
 assert.equal(privateState34(msg).x,42);assert.doesNotMatch(JSON.stringify(msgData),/private/);
 game.user.isGM=false;assert.equal(restore32(msg,{querySelector(){return host}}),false);game.user.isGM=true;
});
await test('Vault fixed damage not multiplied by Brawn; rejects malformed rank',()=>{
 const profile={damageMode:'fixed',skillId:'melee',range:'engaged',damage:7,critical:2,qualities:[{id:'vicious',rank:1}]};
 const weapon=weapon44(profile);assert.equal(weapon.system.damage,7);assert.equal(weapon.system.damageCharacteristic,'none');assert.equal(weapon.name,'Melee Attack');assert.throws(()=>weapon44({...profile,damage:-1}));
});
await test('Dispel does not remove another effect when selected one is stale',async()=>{
 await a.setFlag('genesys-vtt','activeMagicEffectsV1800',[{id:'remaining',actionId:'barrier'}]);
 const p={action:{id:'dispel',label:'Dispel'}};
 const resolved=await resolveMagicAction(a,p,result,{targetRef:'self',effectId:'stale'});
 assert.equal(resolved.applied,false);assert.equal(a.getFlag('genesys-vtt','activeMagicEffectsV1800').length,1);
});
const {validateAttackRange}=await import('./dist/domain/magic/range49.js');
await test('Explicit spell range and invalid additional effects are checked',()=>{
 let p=magic.prepareMagicAction(a,{skillId:'arcana',actionId:'attack'});
 validateAttackRange(p,'short');assert.throws(()=>validateAttackRange(p,'engaged'),/Close Combat/);assert.throws(()=>validateAttackRange(p,'long'),/Range/);
 p=magic.prepareMagicAction(a,{skillId:'arcana',actionId:'attack',effects:{'close-combat':1,range:2}});validateAttackRange(p,'engaged');validateAttackRange(p,'long');assert.throws(()=>validateAttackRange(p,'extreme'));
 assert.throws(()=>magic.prepareMagicAction(a,{skillId:'arcana',actionId:'attack',effects:{range:4}}),/Invalid effect count/);
 assert.throws(()=>magic.prepareMagicAction(a,{skillId:'arcana',actionId:'attack',effects:{'non-lethal':1}}),/not available/);
 assert.throws(()=>magic.prepareMagicAction(a,{skillId:'arcana',actionId:'attack',effects:{fire:2}}),/Invalid effect count/);
});
await test('Magic manual effects are declared, not advertised as automated',()=>{
 const p=magic.prepareMagicAction(a,{skillId:'arcana',actionId:'attack',effects:{fire:1,blast:1}});
 assert.ok(!p.manualNotes.some(x=>x.startsWith('Fire')));assert.ok(p.manualNotes.some(x=>x.startsWith('Blast')));assert.ok(p.attackProfile.qualities.some(q=>q.id==='burn'));
});
await test('Magic damage, Barrier, Sunburst and nonlethal track routing',async()=>{
 const target=actor('rival'),caster=actor(),attack={action:{id:'attack'},skill:{id:'primal'},attackBaseDamage:4,selected:[{effect:{id:'non-lethal'},count:1}]};
 await target.setFlag('genesys-vtt','activeMagicEffectsV1800',[{id:'barrier',actionId:'barrier',success:3,effects:[]}]);
 const outcome=await resolveMagicAction(caster,attack,result,{targetRef:target.id});
 assert.equal(outcome.grossDamage,7);assert.equal(outcome.soak,3);assert.equal(outcome.barrier,2);assert.equal(outcome.damageAfterSoak,2);assert.equal(outcome.track,'wounds');assert.equal(outcome.actual27,2);
 const pc=actor();const nonlethal=await resolveMagicAction(caster,attack,result,{targetRef:pc.id});assert.equal(nonlethal.track,'strain');assert.equal(nonlethal.actual27,4);
 const sun={...attack,skill:{id:'runes'},implement:{contentId:'sunburst-rune'},selected:[]};pc.system.soak=8;
 const hit=await resolveMagicAction(caster,sun,result,{targetRef:pc.id});assert.equal(hit.soak,0);assert.equal(hit.actual27,7);
});
await test('Unowned target stays pending, with no unauthorized update',async()=>{
 const target=actor('rival');target.isOwner=false;game.user.isGM=false;
 try{
  const c=await resolveMagicAction(a,{action:{id:'attack'},skill:{id:'arcana'},attackBaseDamage:4,selected:[]},result,{targetRef:target.id});
  assert.equal(c.pending,true);assert.equal(target.system.wounds.value,0);
 }finally{game.user.isGM=true}
});
await test('Encounter spends exactly one Action and blocks wrong actor or repetition',async()=>{
 const {emptyInitiativeState,initiativeEntryFromRoll,recordInitiativeEntry,startInitiativeEncounter,claimCurrentInitiativeSlot}=await import('./dist/domain/initiative/index.js');
 let state=emptyInitiativeState('popcorn');
 state=recordInitiativeEntry(state,initiativeEntryFromRoll({actorRef:a.uuid,label:a.name,side:'pc',success:3,advantage:1}));
 state=recordInitiativeEntry(state,initiativeEntryFromRoll({actorRef:npc.uuid,label:npc.name,side:'npc',actorRole:'nemesis',success:1,advantage:0}));
 state=startInitiativeEncounter(state);
 if(!state.activeActorRef)state=claimCurrentInitiativeSlot(state,a.uuid,a.name,'pc');
 assert.equal(state.activeActorRef,a.uuid);
 const scene={id:'mockScene',tokens:[],flags:{'genesys-vtt':{initiativeState:state}},getFlag(s,k){return this.flags[s]?.[k]},async setFlag(s,k,v){this.flags[s][k]=v}};
 game.actors.contents=[...game.actors.values()];
 game.users=new Map([[game.user.id,game.user]]);game.users.activeGM=game.user;
 game.user.active=true;game.scenes=new Map([[scene.id,scene]]);canvas.scene=scene;
 try{
  await assert.rejects(spendMagicAction(npc,2),/active turn/);
  assert.equal(scene.getFlag('genesys-vtt','initiativeState').turn.actionUsed,false);
  await spendMagicAction(a,2);
  assert.equal(scene.getFlag('genesys-vtt','initiativeState').turn.actionUsed,true);
  await assert.rejects(spendMagicAction(a,2),/already used/);
 }finally{canvas.scene=null}
});
await test('Actual spell roll pays cost once and invokes Fate/Critical hooks',async()=>{
 const {castMagicAction}=await import('./dist/module/magic-resolution-service-v1800.js');
 const caster=actor(),messages=[];let fate=0,critical=0;
 game.genesysMagic={prepare:magic.prepareMagicAction};
 game.genesysRunes={async applyRuneFate(actor,result){fate++;return result}};
 game.genesysCriticalLifecycle={async consumeNextCheck(){critical++}};
 foundry.documents={ChatMessage:{async create(data){messages.push(data);return {id:crypto.randomUUID(),...data}}}};
 const input={skillId:'arcana',actionId:'utility'};
 const rolled=await castMagicAction(caster,input);
 assert.equal(rolled.prepared.magicCostStrain,2);assert.equal(caster.system.strain.value,2);assert.equal(fate,1);assert.equal(critical,1);assert.equal(messages.length,1);
 caster.items=[item('collection','rot-equipment-expansion:rune-of-collection',['runebound-shard'],true,3)];
 await magic.rollMagicAction(caster,{skillId:'runes',actionId:'utility',implementId:'collection'});
 assert.equal(caster.system.strain.value,3);assert.equal(fate,2);assert.equal(critical,2);assert.equal(messages.length,2);
 game.genesysCriticalLifecycle.consumeNextCheck=async()=>{throw Error('test hook error')};
 await assert.rejects(castMagicAction(caster,input),/test hook error/);assert.equal(caster.system.strain.value,5);assert.equal(messages.length,2);
 delete game.genesysCriticalLifecycle;delete game.genesysRunes;
});
await test('Scepter, wand, tome, holy icon and Verse instrument reductions',()=>{
 const caster=actor();
 const scepter=item('scepter','magic-scepter',[],true,2);
 const wand=item('wand','magic-wand',[],true,3);wand.system.boundEffectId='fire';
 const tome=item('tome','magic-tome');tome.system.boundEffectIds=['fire','ice'];
 const icon=item('icon','holy-icon');
 const instrument=item('instrument','musical-instrument');
 caster.items=[scepter,wand,tome,icon,instrument];
 let p=magic.prepareMagicAction(caster,{skillId:'arcana',actionId:'attack',implementId:'scepter',effects:{'close-combat':1}});
 assert.equal(p.totalDifficulty,1);assert.equal(p.pool.boost,1);assert.equal(p.attackBaseDamage,6);
 p=magic.prepareMagicAction(caster,{skillId:'arcana',actionId:'attack',implementId:'wand',effects:{fire:1,ice:1}});assert.equal(p.totalDifficulty,2);
 p=magic.prepareMagicAction(caster,{skillId:'arcana',actionId:'attack',implementId:'tome',effects:{fire:1,ice:1}});assert.equal(p.totalDifficulty,1);
 p=magic.prepareMagicAction(caster,{skillId:'divine',actionId:'heal',implementId:'icon'});assert.equal(p.implementMods.healWoundsBonus,2);
 p=magic.prepareMagicAction(caster,{skillId:'verse',actionId:'augment',implementId:'instrument',effects:{'additional-target':1}});assert.equal(p.totalDifficulty,2);assert.ok(p.manualNotes.some(x=>x.startsWith('Additional Target')));
});
console.log(tests+' tests passed');






const rules49=await import('./dist/module/rules47.js');
const heat49=await import('./dist/module/heat-turn49.js');
const initi49=await import('./dist/module/initiative-service.js');
const domain49=await import('./dist/domain/initiative/index.js');
const quality49=await import('./dist/module/quality-effects-v1888.js');
const sid='genesys-vtt';
function encounter49(target){
 let state=domain49.emptyInitiativeState('popcorn');
 state=domain49.recordInitiativeEntry(state,domain49.initiativeEntryFromRoll({actorRef:target.uuid,label:target.name,side:target.system.role==='pc'?'pc':'npc',actorRole:target.system.role,success:4,advantage:1}));
 state=domain49.recordInitiativeEntry(state,domain49.initiativeEntryFromRoll({actorRef:npc.uuid,label:npc.name,side:'npc',actorRole:'nemesis',success:1,advantage:0}));
 state=domain49.startInitiativeEncounter(state);
 if(!state.activeActorRef)state=domain49.claimCurrentInitiativeSlot(state,target.uuid,target.name,target.system.role==='pc'?'pc':'npc');
 assert.equal(state.activeActorRef,target.uuid);
 const scene={id:'heatScene-'+crypto.randomUUID(),tokens:[],flags:{[sid]:{initiativeState:state,ruleEncounterId:'encounter49'}},getFlag(s,k){return this.flags[s]?.[k]},async setFlag(s,k,v){this.flags[s][k]=v},async update(p){for(const [k,v] of Object.entries(p)){const seg=k.split('.');let cur=this;for(const x of seg.slice(0,-1))cur=cur[x]??={};cur[seg.at(-1)]=v;}}};
 game.actors.contents=[...game.actors.values()];game.scenes=new Map([[scene.id,scene]]);canvas.scene=scene;
 return scene;
}
await test('Burn rating counts rounds; uses base minus Soak; no second tick on Nemesis extra turn',async()=>{
 const t=actor('nemesis'),scene={id:'round-test',getFlag:()=> 'e'};
 const turn={round:1,turnNumber:1,activeActivationId:'base'};
 await t.update(rules49.burnPatch47(t,{burn47:3,base47:10},'hit1'));
 assert.equal(rules49.burnAwaitingTick49(t,turn,scene),true);
 await rules49.tick47(t,turn,scene);assert.equal(t.system.wounds.value,7);assert.equal(t.getFlag(sid,'burn47').remaining,2);
 assert.equal(rules49.burnAwaitingTick49(t,turn,scene),false);
 await rules49.tick47(t,{...turn,turnNumber:2,activeActivationId:'extra'},scene);assert.equal(t.system.wounds.value,7);
 await rules49.tick47(t,{...turn,round:2},scene);assert.equal(t.system.wounds.value,14);
 await rules49.tick47(t,{...turn,round:3},scene);assert.equal(t.system.wounds.value,21);assert.equal(t.getFlag(sid,'burn47').remaining,0);
 await rules49.tick47(t,{...turn,round:4},scene);assert.equal(t.system.wounds.value,21);
});
await test('Burn 1 only ticks once; weaker source does not extend stronger fire',async()=>{
 const t=actor(),scene={id:'one-round',getFlag:()=> 'e'},turn={round:1,turnNumber:1,activeActivationId:'base'};
 await t.update(rules49.burnPatch47(t,{burn47:1,base47:10},'high'));
 assert.deepEqual(rules49.burnPatch47(t,{burn47:3,base47:5},'low'),{});
 assert.deepEqual(rules49.burnPatch47(t,{burn47:3,base47:10},'high'),{});
 await rules49.tick47(t,turn,scene);assert.equal(t.system.wounds.value,7);assert.equal(t.getFlag(sid,'burn47').remaining,0);
});
await test('Trueblood Sword legacy signature configuration grants no divine effects; other signatures unchanged',()=>{
 const t=actor();const sword={id:'sword',type:'weapon',name:'Trueblood Sword',system:{equipped:true,damageType47:'heat'},getFlag(){}};t.items=[sword];t.items.get=id=>t.items.find(i=>i.id===id);
 t.flags[sid].heroicPrimaryConfig={weaponId:'sword',burn47:3,table47:'heat',fire47:'carried'};
 assert.equal(rules49.signature47(t),null);assert.equal(rules49.immune47(t),false);assert.equal(rules49.burnPatch47(t,{burn47:3,base47:10},'fire')['flags.genesys-vtt.burn47'].remaining,3);
 assert.equal(rules49.burnPatch47(t,{burn47:3,base47:10,burnKind49:'contextual'},'acid')['flags.genesys-vtt.burn47'].remaining,3);
 sword.name='Other Sword';assert.equal(rules49.signature47(t).burn,3);
});
await test('Native Burn quality activation uses saved base and is idempotent',async()=>{
 const t=actor('nemesis');const spend={qualityId:'burn',optionId:'burn',rank:3};const state={id:'native',hit:true,targetUuid:t.uuid,activeQualities:[{id:'burn',rank:3}],hitProfile:{baseDamage:8,profile47:{fire:true}},spends:[spend]};
 await quality49.applyQualityEffect(t,state,spend);assert.equal(t.getFlag(sid,'burn47').base,8);assert.equal(t.getFlag(sid,'burn47').remaining,3);assert.equal(spend.manualEffect,false);
 await t.update({'flags.genesys-vtt.burn47':{...t.getFlag(sid,'burn47'),remaining:1}});
 await quality49.applyQualityEffect(t,state,spend);assert.equal(t.getFlag(sid,'burn47').remaining,1);
});
await test('Expanded Sleeve on Fire is due next turn; accepting wounds bypasses Soak but leaves injury',async()=>{
 const t=actor();t.system.soak=8;const scene={id:'sleeve',getFlag:()=> 'e'},start={status:'active',round:1,turnNumber:1,activeActivationId:'base',activeActorRef:t.uuid},next={...start,round:2};
 const injury={id:'s',table47:'heat',total:18,active:true,name:'Sleeve on Fire'};t.system.criticalInjuries=[injury];
 await t.update(heat49.initHeat49(t,injury,scene,start));await heat49.beginHeat49(t,start,scene);assert.equal(heat49.dueSleeve49(t,start,scene),undefined);
 await heat49.beginHeat49(t,next,scene);const row=heat49.dueSleeve49(t,next,scene);assert.ok(row);assert.equal(await heat49.commitHeat49(t,row,next,scene,'accept'),2);assert.equal(t.system.wounds.value,2);assert.equal(t.system.criticalInjuries.length,1);
 await assert.rejects(heat49.commitHeat49(t,row,next,scene,'accept'),/changed/);assert.equal(t.system.wounds.value,2);
});
await test('Expanded ongoing fire can be marked covered without inflicting duplicate wounds',async()=>{
 const t=actor(),scene={id:'heat',getFlag:()=> 'e'},start={status:'active',round:1,turnNumber:1,activeActivationId:'base',activeActorRef:t.uuid},next={...start,round:2};
 const injury={id:'f',table47:'heat',total:44,active:true,name:'Fire!'};t.system.criticalInjuries=[injury];await t.update(heat49.initHeat49(t,injury,scene,start));await heat49.beginHeat49(t,next,scene);
 const row=heat49.findHeat49(t,'f',next,scene);assert.equal(await heat49.commitHeat49(t,row,next,scene,'covered'),0);await assert.rejects(heat49.commitHeat49(t,row,next,scene,'apply'),/already/);assert.equal(t.system.wounds.value,0);
});
await test('Extinguish spends one Action, failure retains Burn, no repeat rolls or free actions',async()=>{
 const t=actor();t.system.skills.push({id:'coordination',rank:2,career:false});const scene=encounter49(t),random=Math.random;
 await t.update({'flags.genesys-vtt.burn47':{remaining:2,base:10,kind:'fire'}});
 try{
  await assert.rejects(initi49.condition49(npc,{kind:'burn',surface:'hard'},scene),/turn changed/i);
  await assert.rejects(initi49.condition49(t,{kind:'burn',surface:'impossible'},scene),/Unknown condition/);
  Math.random=()=>0;
  await initi49.condition49(t,{kind:'burn',surface:'hard'},scene);
  assert.equal(initi49.readSceneInitiativeState(scene).turn.actionUsed,true);assert.equal(t.getFlag(sid,'burn47').remaining,2);
  await assert.rejects(initi49.condition49(t,{kind:'burn',surface:'soft'},scene),/already used/);
 }finally{Math.random=random;canvas.scene=null}
});
await test('Successful extinguish on soft ground clears Burn and uses Action but not Maneuver',async()=>{
 const t=actor();t.system.skills.push({id:'coordination',rank:2,career:false});const scene=encounter49(t),random=Math.random;
 await t.update({'flags.genesys-vtt.burn47':{remaining:2,base:10,kind:'fire'}});
 try{
  Math.random=()=>0.3;
  await initi49.condition49(t,{kind:'burn',surface:'soft'},scene);
  assert.equal(initi49.readSceneInitiativeState(scene).turn.actionUsed,true);assert.equal(initi49.readSceneInitiativeState(scene).turn.maneuversUsed,0);assert.equal(t.getFlag(sid,'burn47').remaining,0);
 }finally{Math.random=random;canvas.scene=null}
});
await test('Due Sleeve blocks other actions; one paid Maneuver clears effect not critical',async()=>{
 const t=actor(),scene=encounter49(t),state=initi49.readSceneInitiativeState(scene),injury={id:'sleeve',table47:'heat',total:18,active:true,name:'Sleeve on Fire'};t.system.criticalInjuries=[injury];
 await t.update(heat49.initHeat49(t,injury,scene,null));await heat49.beginHeat49(t,state,scene);
 try{
  assert.equal(initi49.getSceneTurnActionEligibility(t,'action',scene).allowed,false);
  await initi49.condition49(t,{kind:'sleeve',injuryId:injury.id,choice:'maneuver'},scene);
  assert.equal(initi49.readSceneInitiativeState(scene).turn.maneuversUsed,1);assert.equal(t.system.wounds.value,0);assert.equal(t.system.criticalInjuries.length,1);assert.equal(initi49.getSceneTurnActionEligibility(t,'action',scene).allowed,true);
 }finally{canvas.scene=null}
});
console.log(tests+' total tests passed');
const pp50=await import('./dist/module/potion-use50.js');
const pk50=await import('./dist/module/painkillers-v1885.js');
function doseMock50(actor,qty=3,source='rot-equipment:healing-elixir'){
 const i={id:'dose-'+crypto.randomUUID(),type:'gear',name:'Health Elixir',system:{quantity:qty,provenance:{sourceId:source}},flags:{[sid]:{}},getFlag(s,k){return this.flags[s]?.[k]},async update(p){for(const [k,v] of Object.entries(p)){const seg=k.split('.');let cur=this;for(const x of seg.slice(0,-1))cur=cur[x]??={};cur[seg.at(-1)]=v;}return this;}};
 actor.items.push(i);actor.items.get=id=>actor.items.find(x=>x.id===id);return i;
}
await test('Potion quick button recognizes inventory and next heal, not arbitrary name or empty stack',()=>{
 const t=actor();t.system.wounds.value=10;const good=doseMock50(t),other=doseMock50(t,1,'rot-equipment:stamina-elixir');const empty=doseMock50(t,0);
 assert.deepEqual(pp50.potionOptions50(t),[good]);assert.equal(pp50.potionView50(t,null).label,'Potion +5');assert.equal(pp50.potionView50(t,null).quantity,3);
 good.flags[sid].carried=false;assert.equal(pp50.potionView50(t,null),null);
});
await test('Potion uses one real maneuver, consumes one item, shared diminishing returns, Action remains',async()=>{
 const t=actor(),item=doseMock50(t,3),scene=encounter49(t);t.system.wounds.value=14;t.system.strain.value=1;
 try{
  await initi49.drinkPotion50(t,{itemId:item.id,revision:0},scene);
  assert.equal(item.system.quantity,2);assert.equal(t.system.wounds.value,9);assert.equal(pk50.painkillerState(t).uses,1);assert.equal(initi49.readSceneInitiativeState(scene).turn.maneuversUsed,1);assert.equal(initi49.readSceneInitiativeState(scene).turn.actionUsed,false);assert.equal(t.system.strain.value,1);
  await assert.rejects(initi49.drinkPotion50(t,{itemId:item.id,revision:0},scene),/changed/);
  await initi49.drinkPotion50(t,{itemId:item.id,revision:1},scene);
  assert.equal(item.system.quantity,1);assert.equal(t.system.wounds.value,5);assert.equal(pk50.painkillerState(t).uses,2);assert.equal(initi49.readSceneInitiativeState(scene).turn.maneuversUsed,2);assert.equal(t.system.strain.value,3);assert.equal(initi49.readSceneInitiativeState(scene).turn.actionUsed,false);
  await assert.rejects(initi49.drinkPotion50(t,{itemId:item.id,revision:2},scene),/maneuver limit/);assert.equal(item.system.quantity,1);
 }finally{canvas.scene=null}
});
await test('Potion refuses wrong actor, unavailable item, and exhausted daily healing without spending a maneuver',async()=>{
 const t=actor(),other=actor(),item=doseMock50(t,1),scene=encounter49(t);t.system.wounds.value=10;
 try{
  await assert.rejects(initi49.drinkPotion50(other,{itemId:item.id,revision:0},scene),/own turn/);
  await assert.rejects(initi49.drinkPotion50(t,{itemId:'wrong',revision:0},scene),/changed/);
  await t.update({'flags.genesys-vtt.painkillers':{uses:5,revision:4}});assert.equal(pp50.potionView50(t,scene).available,false);
  await assert.rejects(initi49.drinkPotion50(t,{itemId:item.id,revision:4},scene),/No healing/);
  assert.equal(item.system.quantity,1);assert.equal(initi49.readSceneInitiativeState(scene).turn.maneuversUsed,0);
 }finally{canvas.scene=null}
});
await test('Interrupted inventory write resumes after already-paid maneuver and blocks separate commands',async()=>{
 const t=actor(),item=doseMock50(t,2),scene=encounter49(t);t.system.wounds.value=9;const update=item.update;let fail=true;
 item.update=async function(p){if(fail){fail=false;throw Error('simulated inventory interruption')}return update.call(this,p);};
 try{
  await assert.rejects(initi49.drinkPotion50(t,{itemId:item.id,revision:0},scene),/interruption/);
  assert.equal(initi49.readSceneInitiativeState(scene).turn.maneuversUsed,1);assert.equal(t.system.wounds.value,9);assert.equal(item.system.quantity,2);assert.equal(pp50.potionView50(t,scene).resume,true);
  await assert.rejects(initi49.useSceneTurnAction(t,scene),/Resume the pending potion/);
  await initi49.drinkPotion50(t,{resume:true},scene);assert.equal(initi49.readSceneInitiativeState(scene).turn.maneuversUsed,1);assert.equal(item.system.quantity,1);assert.equal(t.system.wounds.value,4);assert.equal(pk50.painkillerState(t).uses,1);
 }finally{canvas.scene=null}
});
await test('Interrupted actor heal after dose consumption resumes without consuming a second dose',async()=>{
 const t=actor(),item=doseMock50(t,2),scene=encounter49(t);t.system.wounds.value=8;const update=t.update;let fail=true;
 t.update=async function(p){if(fail&&p['flags.genesys-vtt.painkillers']){fail=false;throw Error('simulated healing interruption')}return update.call(this,p);};
 try{
  await assert.rejects(initi49.drinkPotion50(t,{itemId:item.id,revision:0},scene),/interruption/);assert.equal(item.system.quantity,1);assert.equal(t.system.wounds.value,8);assert.equal(pk50.painkillerState(t).uses,0);
  await initi49.drinkPotion50(t,{resume:true},scene);assert.equal(item.system.quantity,1);assert.equal(t.system.wounds.value,3);assert.equal(pk50.painkillerState(t).uses,1);assert.equal(initi49.readSceneInitiativeState(scene).turn.maneuversUsed,1);
 }finally{canvas.scene=null}
});
await test('Explicit rules-day reset is idempotent; never restores stock or heals injuries',async()=>{
 const t=actor(),item=doseMock50(t,1);t.system.wounds.value=7;t.system.criticalInjuries=[{id:'injury',total:22,active:true}];await t.update({'flags.genesys-vtt.painkillers':{uses:4,revision:4}});
 await pp50.resetPotionDay50(t,'session-1:new-day');assert.equal(pk50.painkillerState(t).uses,0);assert.equal(pk50.painkillerState(t).revision,5);assert.equal(item.system.quantity,1);assert.equal(t.system.wounds.value,7);assert.equal(t.system.criticalInjuries.length,1);
 await t.update({'flags.genesys-vtt.painkillers':{...pk50.painkillerState(t),uses:1,revision:6}});
 await pp50.resetPotionDay50(t,'session-1:new-day');assert.equal(pk50.painkillerState(t).uses,1);assert.equal(pk50.painkillerState(t).revision,6);
});
await test('All five daily doses diminish correctly and Painkiller Specialization never makes sixth effective',()=>{
 assert.deepEqual(Array.from({length:6},(_,n)=>pk50.painkillerHealing(n,0)),[5,4,3,2,1,0]);assert.deepEqual(Array.from({length:6},(_,n)=>pk50.painkillerHealing(n,2)),[7,6,5,4,3,0]);
});
const {authorizeInitiativeCommand}=await import('./dist/module/initiative-transport-v1858.js');
await test('Player quick-potion command requires ownership',()=>{
 const t=actor(),player={id:'p',active:true,isGM:false};t.testUserPermission=()=>false;
 assert.throws(()=>authorizeInitiativeCommand('drinkPotion50',player,t,[t.uuid,{}]),/ownership/);
 t.testUserPermission=()=>true;assert.doesNotThrow(()=>authorizeInitiativeCommand('drinkPotion50',player,t,[t.uuid,{}]));
 assert.throws(()=>authorizeInitiativeCommand('resolveScenePainkiller',player,t,[t.uuid,{}]),/GM command/);
});
const book=await import('./dist/module/spellbook54.js');
await test('Spell Library stable recipe IDs, valid structured action effects, no copied rules payload',()=>{
 assert.equal(new Set(book.SPELL_LIBRARY.map(x=>x.id)).size,book.SPELL_LIBRARY.length);
 assert.ok(book.SPELL_LIBRARY.length>=30);
 for(const row of book.SPELL_LIBRARY)assert.doesNotThrow(()=>book.spellSpec(row),row.name);
});
await test('Library only lists recipes for the actual skill and setting matrix',()=>{
 const t=actor();for(const s of t.system.skills)if(s.id!=='arcana')s.rank=0;
 const rows=book.availableRecipes(t);assert.ok(rows.length>=10);assert.ok(rows.every(r=>r.skillId==='arcana'));
 for(const row of rows)assert.ok(book.previewSpell(t,row).prepared,row.name);
 assert.equal(book.availableRecipes(actor('minion')).length,0);
});
await test('Library saves reusable recipe without spending wounds, strain or Action',async()=>{
 const t=actor(),row=book.availableRecipes(t).find(x=>x.name==='Ember Burst');
 await book.saveSpell(t,book.recipeForActor(t,row));const saved=book.spellRows(t)[0];
 assert.deepEqual(saved.effects,{fire:1,blast:1});assert.equal(saved.source,'Core-based recipe');
 assert.equal(t.system.strain.value,0);assert.equal(t.system.wounds.value,0);assert.ok(!('pool' in saved));
});
await test('Saved spell uses current stats and equipped implements, not old dice',async()=>{
 const t=actor();const row={name:'Staff strike',skillId:'arcana',actionId:'attack',implementId:'staff',effects:{range:1}};
 t.items=[item('staff','rot-equipment:magic-staff',[],true,4)];await book.saveSpell(t,row);
 const saved=book.spellRows(t)[0],p=book.previewSpell(t,saved).prepared;assert.equal(p.totalDifficulty,1);
 t.system.characteristics.intellect=5;
 assert.equal(book.previewSpell(t,saved).prepared.attackBaseDamage,p.attackBaseDamage+1);
 t.items=[];assert.equal(book.previewSpell(t,saved).prepared,null);
});
await test('Cast-time spell modification does not change saved statless recipe',async()=>{
 const t=actor();await book.saveSpell(t,{name:'Bolt',skillId:'arcana',actionId:'attack',effects:{}});
 const spec=book.recipeForActor(t,book.spellRows(t)[0]);spec.effects.fire=1;
 assert.deepEqual(book.spellRows(t)[0].effects,{});
});
await test('Custom spell names are unique, edits explicit and removal targets ID',async()=>{
 const t=actor(),row={name:'Bolt',skillId:'arcana',actionId:'attack',effects:{}};
 await book.saveSpell(t,row);
 await assert.rejects(book.saveSpell(t,{...row,name:'bolt'}),/already/);
 const id=book.spellRows(t)[0].id;
 await book.saveSpell(t,{...row,name:'New Bolt',effects:{range:1}},{editId:id});
 assert.equal(book.spellRows(t)[0].id,id);assert.equal(book.spellRows(t)[0].name,'New Bolt');
 await book.removeSpell(t,id);assert.equal(book.spellRows(t).length,0);
});
await test('Legacy spells26 entries preserved on first write and remain editable',async()=>{
 const t=actor();await t.setFlag('genesys-vtt','spells26',[{name:'Old spell',skillId:'divine',actionId:'heal',implementId:'',effects:{}}]);
 const old=book.spellRows(t)[0];assert.equal(old.id,'legacy:0');
 await book.saveSpell(t,{name:'New spell',skillId:'arcana',actionId:'attack',effects:{}});
 assert.equal(book.spellRows(t).length,2);assert.equal(book.spellRows(t)[0].name,'Old spell');
 await book.saveSpell(t,{...old,name:'Updated spell'},{editId:old.id});
 assert.equal(book.spellRows(t)[0].name,'Updated spell');
});
await test('Invalid effects, forbidden skills and difficult spells cannot be saved',async()=>{
 const t=actor(),row={name:'Invalid',skillId:'arcana',actionId:'attack',effects:{}};
 await assert.rejects(book.saveSpell(t,{...row,effects:{range:4}}),/Invalid spell effect/);
 await assert.rejects(book.saveSpell(t,{...row,effects:{'holy-unholy':1}}),/Invalid spell effect/);
 await assert.rejects(book.saveSpell(t,{...row,effects:{range:3,empowered:1,blast:1}}),/exceeds Formidable/);
 await assert.rejects(book.saveSpell(t,{...row,skillId:'verse'}));
 assert.equal(book.spellRows(t).length,0);
});
await test('Player cannot view or mutate another actor spellbook',async()=>{
 const t=actor();await book.saveSpell(t,{name:'Hidden',skillId:'arcana',actionId:'attack',effects:{}});
 game.user.isGM=false;t.isOwner=false;
 try{assert.deepEqual(book.spellRows(t),[]);assert.deepEqual(book.availableRecipes(t),[]);
 await assert.rejects(book.saveSpell(t,{name:'Other',skillId:'arcana',actionId:'attack'}),/ownership/);
 await assert.rejects(book.removeSpell(t,'anything'),/ownership/);}
 finally{game.user.isGM=true;}
});
await test('Rune recipe does not silently bypass its required shard',()=>{
 const t=actor(),row=book.SPELL_LIBRARY.find(x=>x.skillId==='runes');
 assert.equal(book.previewSpell(t,row).prepared,null);
});
console.log(tests+' baseline tests passed (2049 regression)');
const art50=await import('./dist/module/artifact50.js');
const protected50=await import('./dist/module/protected50.js');
const {blade48,applyBlade48,flameBonus48}=await import('./dist/module/blade48.js');
const {append46}=await import('./dist/module/library46.js');
const {prepareActorCombatAttack}=await import('./dist/module/combat-service.js');
const {activeQualityRows}=await import('./dist/module/narrative-spend-service.js');
const {readQualityStates50}=await import('./dist/module/quality-receipt50.js');
game.users.activeGM=game.user;
const bearer=actor('nemesis'),other=actor('nemesis'),victim=actor('pc');
function sword50(a){
 const i={id:crypto.randomUUID(),name:'Trueblood Sword',type:'weapon',parent:a,system:{...structuredClone(blade48.system),equipped:true},flags:{[sid]:{contentId:'trueblood-sword'}},getFlag(s,k){return this.flags[s]?.[k]}};
 i.uuid=a.uuid+'.Item.'+i.id;a.items.push(i);a.items.get=k=>a.items.find(x=>x.id===k);return i;
}
const sword=sword50(bearer),copy=sword50(other);
let binding=null,available=true;
const api50={version:1,resolveBinding(req){return available&&binding?.itemUuid===req.itemUuid&&binding?.bearerActorUuid===req.actorUuid?structuredClone(binding):null}};
const grantBase={status:'ok',worldId:game.world.id,nativeContentId:'trueblood-sword',canonicalSourceVerified:true,instanceId:'unique-1',itemUuid:sword.uuid,ownerActorUuid:bearer.uuid,bearerActorUuid:bearer.uuid,revision:'r1',stageApproved:true,unique:true,normalImprint:true};
let currentV2=true;
const apiV2={version:2,authorize(){},valid(){return currentV2}};
const module50={active:true,api:{genesys:{privateArtifact:api50,privateAttackV2:apiV2,hasCapability:n=>available&&['privateArtifactV1','privateAttackV2'].includes(n)}}};
game.modules.set('adventurers-tome',module50);
await test('Trueblood physical template is one-handed Brawn +6 with no normal Burn; not a library row',()=>{
 assert.equal(sword.system.damage,6);assert.equal(sword.system.skillId,'melee-light');assert.equal(sword.system.engagedProfile,'one-handed');assert.equal(sword.system.qualities.some(q=>q.id==='burn'),false);
 assert.equal(append46([],'realms-of-terrinoth','all').some(r=>r.id==='trueblood-sword'),false);
 assert.equal(rules49.profile47(bearer,sword).trueblood48,false);
});
await test('Real unique item and imprinted owner authorize; same name or copied item does not',()=>{
 binding={...grantBase};
 assert.equal(art50.grant50(bearer,sword).allowed.length,4);assert.equal(rules49.immune47(bearer),true);
 assert.equal(art50.grant50(other,copy),null);assert.equal(rules49.immune47(other),false);assert.equal(art50.grant50(bearer,{...sword}),null);
 assert.equal(rules49.burnPatch47(bearer,{burn47:3,base47:10,burnKind49:'contextual'},'acid')['flags.genesys-vtt.burn47'].remaining,3);
});
await test('No authorization while Vault unavailable, item dropped, stage unapproved, or item profile changed',()=>{
 available=false;assert.equal(art50.grant50(bearer,sword),null);available=true;
 sword.flags[sid].dropped=true;assert.equal(art50.grant50(bearer,sword),null);delete sword.flags[sid].dropped;
 binding.stageApproved=false;assert.equal(art50.grant50(bearer,sword),null);binding.stageApproved=true;
 sword.system.damage=7;assert.equal(art50.grant50(bearer,sword),null);sword.system.damage=6;
 game.user.isGM=false;assert.equal(art50.grant50(bearer,sword),null);game.user.isGM=true;
});
await test('Exceptional bearer requires extraordinary circumstances, consent, active GM, explicit scope and expiry',()=>{
 binding={...grantBase,itemUuid:copy.uuid,bearerActorUuid:other.uuid,normalImprint:false};
 assert.equal(art50.grant50(other,copy),null);
 binding.exceptionalGrant={grantId:'g1',extraordinary:true,iomedaeConsent:true,approvedBy:game.user.id,revoked:false,scope:['radiance48'],expiresAt:Date.now()+60000};
 assert.deepEqual(art50.grant50(other,copy).allowed,['radiance48']);assert.equal(rules49.immune47(other),false);
 binding.exceptionalGrant.expiresAt=Date.now()-1;assert.equal(art50.grant50(other,copy),null);
 binding.exceptionalGrant.expiresAt=Date.now()+60000;binding.exceptionalGrant.revoked=true;assert.equal(art50.grant50(other,copy),null);
 binding={...grantBase};
});
function strike50(id){return {id,attackerUuid:bearer.uuid,targetUuid:victim.uuid,hit:true,blade48:{bonus:2},attack47:{base47:9},hitProfile:{success:2,damageTrack:'wounds'},critical:{rating:2}}}
await test('Divine effect is tied to actual authorized strike; changed revision or dropped sword blocks spend',async()=>{
 const c=strike50('proof1'),start=art50.grant50(bearer,sword);
 assert.equal(art50.rememberStrike50(c,bearer,sword,victim,start),true);
 assert.equal(art50.validStrike50(c,bearer,victim,'judgment48'),true);
 binding.revision='r2';await assert.rejects(applyBlade48({combat:c},'judgment48',bearer,victim),/binding/);
 binding.revision='r1';sword.flags[sid].dropped=true;await assert.rejects(applyBlade48({combat:c},'radiance48',bearer,victim),/binding/);delete sword.flags[sid].dropped;
 await assert.rejects(applyBlade48({combat:strike50('forged')},'judgment48',bearer,victim),/binding/);
});
await test('Burning Judgment applies Burn 1 once; Flames Within mutually excluded',async()=>{
 const c=strike50('proof2');art50.rememberStrike50(c,bearer,sword,victim,art50.grant50(bearer,sword));
 assert.equal(await applyBlade48({combat:c},'judgment48',bearer,victim),'Burn 1');
 assert.equal(victim.getFlag(sid,'burn47').remaining,1);assert.equal(victim.getFlag(sid,'burn47').base,9);
 await assert.rejects(applyBlade48({combat:c},'flames48',bearer,victim),/unavailable/);
});
await test('Flames Within doubles only net successes after soak; Radiance requires valid current scope',async()=>{
 assert.equal(flameBonus48({originalDamage:9,success:2,preSoakDamageReduction:0,effectiveSoak:3,postSoakDamageReduction:0,damageAfterSoak:6}),2);
 const c=strike50('proof3');art50.rememberStrike50(c,bearer,sword,victim,art50.grant50(bearer,sword));const before=victim.system.wounds.value;
 await applyBlade48({combat:c},'flames48',bearer,victim);assert.equal(victim.system.wounds.value,before+2);
 assert.match(await applyBlade48({combat:c},'radiance48',bearer,victim),/GM chooses/);
});
await test('Legacy normal Burn cannot activate from Trueblood hit',async()=>{
 const c={id:'legacy',hit:true,targetUuid:victim.uuid,activeQualities:[{id:'burn',rank:3}],hitProfile:{baseDamage:9,profile47:{truebloodCap49:true}},spends:[{qualityId:'burn',optionId:'burn',rank:3}]};
 assert.deepEqual(activeQualityRows({profile47:{truebloodCap49:true},preparedWeaponAttack:{weapon:{qualities:[{id:'burn',rank:3}]}}},true,1),[]);
 await assert.rejects(quality49.applyQualityEffect(victim,c,c.spends[0]),/no ordinary Burn/);
});
await test('Protected quality receipt exposes only opaque marker and is idempotent',async()=>{
 const t=actor(),s={id:'receipt50',protected50:true,hit:true,attackerName:'Private name',targetUuid:t.uuid,activeQualities:[{id:'burn',rank:1}],hitProfile:{baseDamage:8,profile47:{fire:true}},spends:[{qualityId:'burn',optionId:'burn',rank:1}]};
 await quality49.applyQualityEffect(t,s,s.spends[0]);const receipts=t.getFlag(sid,'qualitySpends');
 assert.deepEqual(receipts['receipt50:0'],{protected50:true,applied:true});assert.equal(JSON.stringify(receipts).includes('Private name'),false);
 assert.equal(readQualityStates50(t,receipts)[0].attackerName,'Private name');
 await t.update({'flags.genesys-vtt.burn47':{...t.getFlag(sid,'burn47'),remaining:0}});
 await quality49.applyQualityEffect(t,s,s.spends[0]);assert.equal(t.getFlag(sid,'burn47').remaining,0);
});
const shell=actor('rival');shell.flags['adventurers-tome']={gapProtectedNpc:true};shell.system.characteristics={brawn:1,agility:1,intellect:1,cunning:1,willpower:1,presence:1};
const request50={actorUuid:shell.uuid,targetUuid:victim.uuid,commandId:'command'};
const privateWeapon=weapon44({visibility:'gm-private',damageMode:'fixed',skillId:'melee-light',range:'engaged',damage:6,critical:2,qualities:[]});
const reviewed={ready:true,attackerProfile:{actorUuid:shell.uuid,sourceActorUuid:shell.uuid,role:'nemesis',revision:'stats1',approved:true,characteristics:{brawn:4,agility:3,intellect:2,cunning:2,willpower:4,presence:3},skills:{'melee-light':3},silhouette:1}};
await test('Protected neutral actor cannot fall back to ordinary attack; neutral target guarded',()=>{
 assert.throws(()=>protected50.protectedStats50(shell,privateWeapon,victim),/approved private profile/);
 assert.throws(()=>protected50.protectedStats50(bearer,sword,shell),/Protected target/);
});
await test('V2 requires approved valid snapshot of exact actor; no V1 or other target fallback',()=>{
 assert.throws(()=>protected50.bindProtected50(privateWeapon,shell,victim,request50,{...reviewed,attackerProfile:{...reviewed.attackerProfile,approved:false}},apiV2),/unavailable/);
 assert.throws(()=>protected50.bindProtected50(privateWeapon,shell,victim,request50,{...reviewed,attackerProfile:{...reviewed.attackerProfile,actorUuid:other.uuid}},apiV2),/unavailable/);
 assert.throws(()=>protected50.bindProtected50(privateWeapon,shell,victim,request50,{...reviewed,ready:false},apiV2),/unavailable/);
 protected50.bindProtected50(privateWeapon,shell,victim,request50,reviewed,apiV2);
 assert.equal(protected50.protectedStats50(shell,privateWeapon,victim).characteristicValue,4);
 assert.throws(()=>protected50.protectedStats50(shell,privateWeapon,other),/approved private profile/);
 currentV2=false;assert.throws(()=>protected50.protectedStats50(shell,privateWeapon,victim),/approved private profile/);currentV2=true;
});
await test('Real native pool uses reviewed stats not neutral placeholders; fixed damage remains fixed',()=>{
 const p=prepareActorCombatAttack(shell,privateWeapon,victim,'engaged');
 assert.equal(p.checkContext.characteristicValue,4);
 assert.equal(p.preparedWeaponAttack.check.effective.skillRank,3);
 assert.equal(p.preparedWeaponAttack.check.construction.pool.proficiency,3);
 assert.equal(p.preparedWeaponAttack.check.construction.pool.ability,1);
 assert.equal(p.damageCharacteristicValue,0);assert.equal(p.preparedWeaponAttack.weapon.damage,6);
 assert.equal(shell.system.characteristics.brawn,1);
});
await test('Protected authentic native sword uses reviewed Brawn +6 once, not the fixed attack path',()=>{
 const native=sword50(shell),req={...request50,range:'engaged',attackId:'fixture.native-attack'},envelope={...reviewed,artifact:{attackId:'fixture.native-attack',damageMode:'native-item',itemUuid:native.uuid}};
 binding={...grantBase,itemUuid:native.uuid,bearerActorUuid:shell.uuid,ownerActorUuid:shell.uuid};
 assert.equal(protected50.resolveArtifactAttack50(shell,req,envelope),native);
 protected50.bindProtected50(native,shell,victim,req,envelope,apiV2);
 const p=prepareActorCombatAttack(shell,native,victim,'engaged');
 assert.equal(p.damageCharacteristicValue,4);assert.equal(p.preparedWeaponAttack.weapon.damage,6);assert.equal(p.profile47.trueblood48,true);
 const wrong={...envelope,artifact:{...envelope.artifact,itemUuid:copy.uuid}};
 assert.throws(()=>protected50.resolveArtifactAttack50(shell,req,wrong),/binding/);
 binding.stageApproved=false;assert.throws(()=>protected50.protectedStats50(shell,native,victim),/approved private profile/);
 binding={...grantBase};
});
await test('Protected shell cannot cast magic using neutral values',()=>{
 assert.throws(()=>magic.prepareMagicAction(shell,{skillId:'divine',actionId:'attack'}),/Protected NPC magic/);
});
await test('No new private actor execution on Tome QA.22 capabilities (V1 only)',()=>{
 module50.api.genesys.hasCapability=n=>n==='privateAttackV1';
 assert.equal(protected50.protectedProvider50(),null);assert.throws(()=>protected50.protectedStats50(shell,privateWeapon,victim),/approved private profile/);
 assert.equal(art50.grant50(bearer,sword),null);
});
console.log(tests+' total tests passed (2050 QA.1)');

// QA.2 private initiative: synthetic, non-campaign fixture; optionally test with
// the actual installed Tome QA.23 exports, using only in-memory Vault storage.
const {pathToFileURL}=await import('node:url');
const {join}=await import('node:path');
const ini51=await import('./dist/module/private-initiative51.js');
const tomeRoot=process.env.TOME_QA23_ROOT;
const combatTome=tomeRoot?await import(pathToFileURL(join(tomeRoot,'scripts','gap-protected-combat.mjs'))):null;
const storeTome=tomeRoot?await import(pathToFileURL(join(tomeRoot,'scripts','private-vault-store.mjs'))):null;
const source51={id:'fixture.npc',name:'PRIVATE ONLY Fixture Name',visibility:'gm-private',genesysRole:'nemesis',silhouette:1,extraActivations:0,characteristics:{brawn:3,agility:2,intellect:2,cunning:2,willpower:3,presence:3},skills:{'Melee (Light)':2,Cool:1,Vigilance:2}};
const combatSkills51=['brawl','gunnery','melee','melee-heavy','melee-light','ranged','ranged-heavy','ranged-light'];
const stats51={...(combatTome?.protectedStatSource(source51,null)??{phase:'starting-profile',progressionSource:null,profile:{role:'nemesis',characteristics:source51.characteristics,skills:Object.fromEntries(combatSkills51.map(k=>[k,k==='melee-light'?2:0])),silhouette:1}}),attacks:['fixture.attack']};
const statNote51={id:'fixture-note',title:'Private NPC source',body:'Private',gapTrueblood:{kind:'reference',sourceId:source51.id,actorUuid:shell.uuid,sourceBody:JSON.stringify(source51),stats:stats51},gapTruebloodStatsReview:{basis:JSON.stringify(stats51),revision:'review-1'}};
const attack51={sourceId:'fixture.attack',visibility:'gm-private',reviewRequired:true,structured:true,protectedFixed:{profile:{name:'Family Sword',visibility:'gm-private',damageMode:'fixed',damage:6,critical:2,skillId:'melee-light',range:'engaged',qualities:[]},startEquipment:'equipped'}};
const attackNote51={id:'fixture-attack',title:'Family Sword',body:'Private attack',gapAttack:JSON.stringify(attack51),gapAttackV2Review:{basis:JSON.stringify(attack51),statsRevision:'review-1',revision:'attack-review-1',equipment:'equipped'}};
const init51=domain49.emptyInitiativeState('popcorn');
const pending51={...domain49.initiativeEntryFromRoll({actorRef:shell.uuid,label:shell.name,side:'npc',success:0,advantage:0}),pendingRoll:'pending-51'};
const scene51={id:'initiative-51',tokens:[],flags:{[sid]:{initiativeState:domain49.recordInitiativeEntry(init51,pending51)}},getFlag(s,k){return this.flags[s]?.[k]},async setFlag(s,k,v){(this.flags[s]??={})[k]=structuredClone(v)},async update(p){for(const [k,v] of Object.entries(p)){const seg=k.split('.');let cur=this;for(const x of seg.slice(0,-1))cur=cur[x]??={};cur[seg.at(-1)]=structuredClone(v);}}};
canvas.scene=scene51;game.scenes=new Map([[scene51.id,scene51]]);game.actors.contents=[...game.actors.values()];shell.documentName='Actor';shell.testUserPermission=()=>true;
game.user.active=true;game.users.activeGM=game.user;game.settings.get=(s,k)=>s===sid&&k==='pilot45'?true:s==='core'&&k==='rollMode'?'publicroll':s===sid&&k==='initiative19'?'popcorn':s===sid?false:'publicroll';
let unlocked51=true,notes51=[],writes51=0;
const storage51=new Map();const allowed51=()=>unlocked51&&game.user.isGM&&game.users.activeGM?.id===game.user.id;
const vault51=storeTome?storeTome.createPrivateVaultStore({owner:()=>game.world.id+'|'+game.user.id,allowed:allowed51,canonical:x=>game.actors.get(x.id),read:k=>storage51.get(k),write:async(k,v)=>{writes51++;storage51.set(k,v)}}):{
 owner:()=>game.world.id+'|'+game.user.id,allowed:allowed51,canonical:x=>game.actors.get(x.id),record(){return {notes:structuredClone(notes51),revision:JSON.stringify(notes51)}},async saveNotes(x,n,{expectedRevision}={}){if(!allowed51()||expectedRevision!==undefined&&expectedRevision!==JSON.stringify(notes51))throw Error('These notes changed elsewhere.');notes51=structuredClone(typeof n==='function'?n(notes51):n);writes51++;return this.record()}};
module50.version='2.1.34-qa.23';module50.api.privateVault=vault51;module50.api.genesys.hasCapability=n=>n==='privateAttackV2';currentV2=true;
await vault51.saveNotes(shell,[statNote51,attackNote51]);
await test('QA.23 approved source supplies exact initiative ranks; no approval yet',()=>{
 const p=ini51.candidate51(shell,scene51);assert.equal(p.approved,false);assert.deepEqual(p.ratings,{cool:{characteristic:3,skillRank:1},vigilance:{characteristic:3,skillRank:2}});
 assert.throws(()=>ini51.preparedInitiative51(shell,scene51,'cool'),/Review/);
 const sourceCopy=structuredClone(source51);delete sourceCopy.skills.Cool;const n=structuredClone(statNote51);n.gapTrueblood.sourceBody=JSON.stringify(sourceCopy);
 assert.equal(ini51.initiativeSource51([n],shell.uuid).ratings.cool.skillRank,0);
 n.gapTrueblood.stats.profile.skills['melee-light']=3;assert.equal(ini51.initiativeSource51([n],shell.uuid),null);
 assert.equal(ini51.initiativeSource51([statNote51,statNote51],shell.uuid),null);
});
await test('Private initiative denies locked Vault, non-GM, other GM, wrong scene and unknown provider',()=>{
 unlocked51=false;assert.throws(()=>ini51.candidate51(shell,scene51),/Protected initiative/);unlocked51=true;
 game.user.isGM=false;assert.throws(()=>ini51.candidate51(shell,scene51));game.user.isGM=true;
 game.users.activeGM={id:'other-gm'};assert.throws(()=>ini51.candidate51(shell,scene51));game.users.activeGM=game.user;
 assert.throws(()=>ini51.candidate51(shell,{...scene51}));module50.version='2.1.34-qa.22';assert.throws(()=>ini51.candidate51(shell,scene51));module50.version='2.1.34-qa.23';
});
await test('Changed initiative ranks reject stale review and approval is one private write',async()=>{
 const before=ini51.candidate51(shell,scene51),n=structuredClone(statNote51),s=structuredClone(source51);s.skills.Cool=2;n.gapTrueblood.sourceBody=JSON.stringify(s);
 await vault51.saveNotes(shell,[n,attackNote51]);await assert.rejects(ini51.approveInitiative51(shell,scene51,before),/changed/);
 await vault51.saveNotes(shell,[statNote51,attackNote51]);const candidate=ini51.candidate51(shell,scene51),actorBefore=JSON.stringify(shell.flags),sceneBefore=JSON.stringify(scene51.flags);
 await ini51.approveInitiative51(shell,scene51,candidate);const w=writes51;
 await ini51.approveInitiative51(shell,scene51,ini51.candidate51(shell,scene51));assert.equal(writes51,w);
 assert.equal(JSON.stringify(shell.flags),actorBefore);assert.equal(JSON.stringify(scene51.flags),sceneBefore);
 const cool=ini51.preparedInitiative51(shell,scene51,'cool').check.construction.pool,vig=ini51.preparedInitiative51(shell,scene51,'vigilance').check.construction.pool;
 assert.equal(cool.proficiency,1);assert.equal(cool.ability,2);assert.equal(cool.difficulty,0);assert.equal(vig.proficiency,2);assert.equal(vig.ability,1);assert.equal(vig.difficulty,0);
});
await test('Stat re-review / revocation invalidates saved initiative proof',async()=>{
 const approved=vault51.record(shell).notes,changed=structuredClone(approved);changed[0].gapTruebloodStatsReview.revision='review-2';
 await vault51.saveNotes(shell,changed);assert.equal(ini51.candidate51(shell,scene51).approved,false);
 changed[0].gapTruebloodStatsReview=null;await vault51.saveNotes(shell,changed);assert.throws(()=>ini51.candidate51(shell,scene51));
 await vault51.saveNotes(shell,approved);assert.equal(ini51.candidate51(shell,scene51).approved,true);
});
await test('Native initiative command consumes pending invitation once, publishes sanitized state, starts active turn',async()=>{
 const messages=[];foundry.documents.ChatMessage.create=async data=>{messages.push(data);return {id:crypto.randomUUID(),...data}};
 const rolled=await initi49.rollActorInitiative(shell,'npc','cool',scene51);
 assert.equal(rolled.prepared.check.construction.pool.proficiency,1);assert.equal(rolled.prepared.check.construction.pool.ability,2);
 assert.ok(messages.length>0);
 const raw=scene51.getFlag(sid,'initiativeState');assert.equal(raw.entries[0].pendingRoll,'');assert.equal(raw.entries[0].skill,undefined);assert.equal(raw.entries[0].actorRole,undefined);
 assert.doesNotMatch(JSON.stringify({raw,messages,flags:shell.flags}),/PRIVATE ONLY|sourceBody|genesysInitiativeReview51|review-1|characteristics|skillRank/);
 await assert.rejects(initi49.rollActorInitiative(shell,'npc','cool',scene51),/invitation/);
 const state=await initi49.startSceneInitiative(scene51);assert.equal(state.status,'active');assert.equal(state.activeActorRef,shell.uuid);assert.equal(initi49.getSceneTurnActionEligibility(shell,'action',scene51).allowed,true);
});
if(combatTome)await test('Actual Tome QA.23 grant + Genesys native Family Sword check after private initiative',()=>{
 const grant=combatTome.protectedAttackGrant(vault51.record(shell).notes,{actorUuid:shell.uuid,attackId:'fixture.attack',range:'engaged'},{actor:shell});assert.ok(grant);
 assert.equal(initi49.readSceneInitiativeState(scene51).activeActorRef,shell.uuid);
 const item=weapon44(grant.payload.profile),req={actorUuid:shell.uuid,targetUuid:victim.uuid,commandId:'fixture-command'};
 protected50.bindProtected50(item,shell,victim,req,grant.payload,apiV2);
 const p=prepareActorCombatAttack(shell,item,victim,'engaged');assert.equal(p.preparedWeaponAttack.weapon.damage,6);assert.equal(p.damageCharacteristicValue,0);assert.equal(p.preparedWeaponAttack.check.construction.pool.proficiency,2);assert.equal(p.preparedWeaponAttack.check.construction.pool.ability,1);
});
await test('Normal initiative picker supports private one-time approval, cancel and retry, without manual dice',async()=>{
 const next={...scene51,id:'initiative-picker-51',flags:{[sid]:{initiativeState:domain49.recordInitiativeEntry(init51,{...pending51,pendingRoll:'picker-51'})}}};
 game.scenes.set(next.id,next);canvas.scene=next;await vault51.saveNotes(shell,[statNote51,attackNote51]);
 const {rollPending}=await import('./dist/module/apps/popcorn.js');let choice=null,dialogCount=0;
 foundry.applications={api:{DialogV2:{async wait(d){dialogCount++;assert.match(d.content,/Presence 3.*Rank 1/);assert.match(d.content,/Willpower 3.*Rank 2/);assert.deepEqual(d.buttons.map(b=>b.action),['cool','vigilance','cancel']);return choice;}}}};
 await rollPending(shell.uuid);assert.equal(ini51.candidate51(shell,next).approved,false);assert.equal(next.getFlag(sid,'initiativeState').entries[0].pendingRoll,'picker-51');
 choice='vigilance';await rollPending(shell.uuid);assert.equal(ini51.candidate51(shell,next).approved,true);assert.equal(next.getFlag(sid,'initiativeState').entries[0].pendingRoll,'');assert.equal(dialogCount,2);
});
console.log(tests+' total tests passed (2050 QA.2'+(tomeRoot?' with actual Tome QA.23 exports':'')+')');

// 2051: targeted magic, type-preserving direct damage, native spend conditions.
canvas.scene=null;game.user.isGM=true;game.users.activeGM=game.user;
game.genesysMagic={prepare:magic.prepareMagicAction};game.genesysContent={getMagicRules:()=>REALMS_OF_TERRINOTH_MAGIC_RULES};
const mech=await import('./dist/module/magic-mechanics-v2051.js');
const magic51=await import('./dist/module/magic-resolution-service-v1800.js');
const book51=await import('./dist/module/spellbook54.js');
const barrier51=await import('./dist/module/magic-effect-rules-v1810.js');
const res51={dice,net:{success:3,advantage:4,triumph:0},succeeded:true};
await test('2051: targeted spell preview uses ranged Defense and Adversary, including Close Combat',()=>{
 const caster=actor(),target=actor('nemesis');target.system.defense={melee:4,ranged:2};target.system.adversaryRank=2;
 const input={skillId:'arcana',actionId:'attack',targetRef:target.id,effects:{'close-combat':1}};
 const p=magic51.prepareTargetedMagicAction(caster,input).prepared;
 assert.equal(p.pool.challenge,2);assert.equal(p.pool.difficulty,0);assert.equal(p.pool.setback,2);assert.equal(p.targetModifiers.defense,2);
 target.system.defense.ranged=1;assert.equal(magic51.prepareTargetedMagicAction(caster,input).prepared.pool.setback,1);
});
await test('2051: Acid classification has zero added difficulty and no implicit Burn, Pierce or damage',()=>{
 const caster=actor();const spec={skillId:'arcana',actionId:'attack',effects:{},manualEnergy:'acid'};
 const p=magic.prepareMagicAction(caster,spec);assert.equal(p.attackProfile.damageType,'acid');assert.deepEqual(p.attackProfile.qualities,[]);assert.equal(p.totalDifficulty,1);assert.equal(p.attackBaseDamage,4);assert.equal(p.magicCostStrain,2);
 assert.deepEqual(book51.spellSpec(spec).effects,{acid:1});assert.throws(()=>magic.prepareMagicAction(caster,{...spec,effects:{fire:1}}),/Acid/);
});
await test('2051: typed damage before Soak, immune/situational/negative adjustments, no ongoing effect',async()=>{
 const caster=actor(),target=actor('nemesis');const p=magic.prepareMagicAction(caster,{skillId:'arcana',actionId:'attack',effects:{acid:1}});
 target.flags[sid].damageTypeTraits={acid:{resistance:2}};
 let hit=await resolveMagicAction(caster,p,res51,{targetRef:target.id,damageAdjustment:1});
 assert.equal(hit.grossDamage,7);assert.equal(hit.damageBeforeSoak,6);assert.equal(hit.damageAfterSoak,3);assert.equal(target.system.wounds.value,3);assert.equal(hit.narrative.hitProfile.damageType,'acid');assert.equal(target.system.conditions.length,0);
 hit=await resolveMagicAction(caster,p,res51,{targetRef:target.id,damageImmune:true});assert.equal(hit.damageAfterSoak,0);assert.equal(target.system.wounds.value,3);
 hit=await resolveMagicAction(caster,p,{...res51,net:{success:0,advantage:2},succeeded:false},{targetRef:target.id,damageAdjustment:5});assert.equal(hit.damageAfterSoak,0);assert.equal(target.system.wounds.value,3);
 game.user.isGM=false;try{await assert.rejects(resolveMagicAction(caster,p,res51,{targetRef:target.id,damageAdjustment:1}),/GM/);}finally{game.user.isGM=true;}
});
await test('2051: typed equipped traits use highest resistance and stop when unequipped',()=>{
 const target=actor();target.flags[sid].damageTypeTraits={acid:{resistance:1,vulnerability:2}};
 const armor={id:'acid-armor',type:'armor',system:{equipped:true},flags:{[sid]:{damageTypeTraits:{acid:{resistance:3}}}}};target.items=[armor];
 let m=mech.typedDamageAdjustment(target,'acid');assert.equal(m.resistance,3);assert.equal(m.vulnerability,2);assert.equal(mech.adjustTypedGross(7,m),6);
 armor.system.equipped=false;m=mech.typedDamageAdjustment(target,'acid');assert.equal(m.resistance,1);assert.equal(mech.adjustTypedGross(7,m),8);
});
await test('2051: Barrier Defense provider and post-soak reduction apply once',async()=>{
 const caster=actor(),target=actor('nemesis');target.system.defense.ranged=1;
 target.flags[sid].activeMagicEffectsV1800=[{id:'barrier-test',actionId:'barrier',active:true,success:3,knowledgeRank:3,effects:[{id:'add-defense',count:1}]}];
 assert.equal(barrier51.getMagicBarrierDefense(target),3);
 const p=magic51.prepareTargetedMagicAction(caster,{skillId:'arcana',actionId:'attack',targetRef:target.id}).prepared;
 assert.equal(p.pool.setback,3);const hit=await resolveMagicAction(caster,p,res51,{targetRef:target.id});assert.equal(hit.damageAfterSoak,2);assert.equal(target.system.wounds.value,2);
});
await test('2051: core magic quality profiles preserve Lore rank and critical rating',()=>{
 const caster=actor();const p=magic.prepareMagicAction(caster,{skillId:'arcana',actionId:'attack',effects:{fire:1,deadly:1,impact:1}});
 assert.equal(p.attackProfile.damageType,'fire');assert.equal(p.attackProfile.critical,2);
 assert.deepEqual(p.attackProfile.qualities,[{id:'vicious',rank:2},{id:'burn',rank:2},{id:'knockdown',rank:1},{id:'disorient',rank:2}]);
});
await test('2051: magic Impact unlocks native Knockdown and Disorient; spend receipt is idempotent',async()=>{
 const caster=actor(),target=actor();const p=magic.prepareMagicAction(caster,{skillId:'arcana',actionId:'attack',effects:{impact:1}});
 const hit=await resolveMagicAction(caster,p,res51,{targetRef:target.id});const state=hit.narrative;
 const {addQualitySpend}=await import('./dist/module/narrative-spend-service.js');const {applyQualityEffect}=await import('./dist/module/quality-effects-v1888.js');
 assert.ok(state.activeQualities.some(q=>q.id==='knockdown'));assert.equal(addQualitySpend(state,'knockdown','advantage'),true);
 const spend=state.spends.at(-1);await applyQualityEffect(target,state,spend);await applyQualityEffect(target,state,spend);assert.equal(target.system.conditions.filter(c=>c.conditionId==='prone').length,1);
 assert.equal(addQualitySpend(state,'disorient','advantage'),true);await applyQualityEffect(target,state,state.spends.at(-1));assert.equal(target.system.conditions.find(c=>c.conditionId==='disoriented').remaining,2);
});
// Optional external project fixtures: not distributed with the engine.
if(process.env.GENESYS_2051_RC14_FIXTURE){
 const fs=await import('node:fs');const path=await import('node:path');const folder=process.env.GENESYS_2051_RC14_FIXTURE;
 const read=n=>JSON.parse(fs.readFileSync(path.join(folder,n),'utf8').replace(/^\uFEFF/,''));
 const source=read('active-profiles.json'),casters=read('casters.json'),data=read('rc14-acid-fixture.json');
 const make=p=>{const a=actor(p.genesysRole);a.type=p.documentType;a.system.characteristics=structuredClone(p.characteristics);a.system.skills=structuredClone(p.skills);a.flags[sid].rulesProfile='realms-of-terrinoth';return a;};
 await test('2051 RC14: all 120 existing spells prepare with unchanged source IDs',()=>{
  let count=0;const failures=[];for(const p of casters){const a=make(p);for(const r of p.spellRecipes){try{const q=book51.recipeForActor(a,r);magic.prepareMagicAction(a,q);assert.equal(q.id,r.id);count++;}catch(e){failures.push(p.name+' / '+r.name+': '+e.message);}}}assert.deepEqual(failures,[]);assert.equal(count,120);
 });
 await test('2051 RC14: all 10 acid recipes prepare and resolve one direct packet with original cost/range',async()=>{
  let count=0;const failures=[];for(const r of data.acid){try{const p=casters.find(p=>p.id===r.profileId)??source.find(p=>p.id===r.profileId);assert.ok(p,'profile missing');const a=make(p);const patch=data.patches.find(x=>x.id===r.skillPatchId)?.patch;if(patch){const skill=a.system.skills.find(s=>s.id===patch.id);if(!skill)a.system.skills.push(patch);else if(!skill.rank)skill.rank=patch.rank;}
   const q=book51.recipeForActor(a,{...r.spec,manualEnergy:r.manualEnergy,id:r.id});const prepared=magic.prepareMagicAction(a,q);assert.equal(prepared.attackProfile.damageType,'acid');assert.equal(prepared.totalDifficulty,r.difficulty);assert.equal(prepared.magicCostStrain,r.cost);assert.deepEqual(prepared.attackProfile.qualities,[]);const target=actor('nemesis');const out=await resolveMagicAction(a,prepared,res51,{targetRef:target.id,targetRange:r.range});assert.equal(out.damageAfterSoak,Math.max(0,prepared.attackBaseDamage+3-3));count++;
  }catch(e){failures.push(r.name+' / '+r.profileId+': '+e.message)}}assert.deepEqual(failures,[]);assert.equal(count,10);
 });
}
console.log(tests+' total tests passed (2051 QA.1)');
await test('2051: targeted roll API and cast use one action, one Strain cost, correct final damage and one chat',async()=>{
 const caster=actor(),target=actor();target.system.defense.ranged=2;target.system.adversaryRank=1;target.flags[sid].damageTypeTraits={acid:{resistance:2}};
 const messages=[];foundry.documents.ChatMessage.create=async data=>{messages.push(data);return {id:crypto.randomUUID(),...data}};
 game.genesysRunes={async applyRuneFate(){return res51}};
 const input={skillId:'arcana',actionId:'attack',targetRef:target.id,targetRange:'short',effects:{acid:1},spellName:'Test Acid'};
 try{const before=magic51.prepareTargetedMagicAction(caster,input).prepared;const out=await magic.rollMagicAction(caster,input);assert.deepEqual(out.prepared.pool,before.pool);assert.equal(caster.system.strain.value,2);assert.equal(target.system.wounds.value,2);assert.equal(out.resolution.damageType,'acid');assert.equal(messages.length,1);assert.match(messages[0].content,/Test Acid/);}
 finally{delete game.genesysRunes;}
});
console.log(tests+' total tests passed (2051 QA.1 final)');
await test('2051: native minimum/max range works in domain and normal actor combat preparation',()=>{
 const caster=actor('nemesis'),target=actor('nemesis');caster.system.skills.push({id:'ranged',rank:3,career:false});
 const breath={id:'test-breath',name:'Breath',type:'weapon',system:{skillId:'ranged',attackMode:'ranged',range:'long',minRange:'short',engagedProfile:'auto',damageCharacteristic:'none',damage:12,critical:3,equipped:true,qualities:[]},getFlag(){}};caster.items=[breath];caster.items.get=id=>caster.items.find(i=>i.id===id);
 assert.throws(()=>prepareActorCombatAttack(caster,breath,target,'engaged'),/minimum range/);
 assert.equal(prepareActorCombatAttack(caster,breath,target,'short').rangeDifficulty,1);assert.equal(prepareActorCombatAttack(caster,breath,target,'long').rangeDifficulty,3);
 assert.throws(()=>prepareActorCombatAttack(caster,breath,target,'extreme'),/maximum range/);
 breath.system.minRange='extreme';assert.throws(()=>prepareActorCombatAttack(caster,breath,target,'short'),/Minimum range/);
});
console.log(tests+' total tests passed (2051 QA.1 packaging)');
