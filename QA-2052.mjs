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
 target.testUserPermission=(_user,permission)=>permission==='OBSERVER';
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
 p=magic.prepareMagicAction(caster,{skillId:'verse',actionId:'augment',implementId:'instrument',effects:{'additional-target':1}});assert.equal(p.totalDifficulty,2);assert.ok(!p.manualNotes.some(x=>x.startsWith('Additional Target')));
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
// 2052 section 1: actual resolver, one roll, group targets and lifecycle.
canvas.scene=null;game.user.isGM=true;game.users.activeGM=game.user;
const plan52=await import('./dist/module/magic-target-plan-v2052.js');
const cond52=await import('./dist/module/condition-service.js');
const summon52=await import('./dist/module/magic-summon-v2052.js');
const effect52=await import('./dist/module/magic-effect-rules-v1810.js');
const resolution52=magic51;
const success52={...res51,net:{...res51.net,success:3,advantage:1}};
async function fixedCast52(caster,input,result=success52){
 const messages=[];foundry.documents.ChatMessage.create=async data=>{messages.push(data);return {id:crypto.randomUUID(),...data}};
 game.genesysRunes={async applyRuneFate(){return result}};
 try{return {out:await resolution52.castMagicAction(caster,input),messages};}finally{delete game.genesysRunes;}
}
await test('2052: group Heal spends one action/cost and allocates extra targets from one roll',async()=>{
 const caster=actor(),targets=Array.from({length:4},()=>actor('nemesis'));targets.forEach(t=>{t.system.wounds.value=8;t.system.strain.value=5;});
 const input={skillId:'divine',actionId:'heal',targetRef:targets[0].id,targetRange:'engaged',effects:{'additional-target':1},extraTargets:targets.slice(1).map(t=>({targetRef:"actor:"+t.id}))};
 const {out,messages}=await fixedCast52(caster,input);
 assert.equal(caster.system.strain.value,2);assert.equal(messages.length,1);
 assert.deepEqual(targets.map(t=>t.system.wounds.value),[5,5,5,8]);
 assert.deepEqual(targets.map(t=>t.system.strain.value),[5,5,5,5]);
 assert.equal(out.resolution.outcomes.length,3);assert.match(out.resolution.summary,/1 Advantage spent/);
 assert.match(out.resolution.summary,/1 optional target/);
});
await test('2052: no duplicate targets, out of range, or unauthorized additional target before cost',async()=>{
 const caster=actor(),target=actor('nemesis');const base={skillId:'divine',actionId:'heal',targetRef:target.id,targetRange:'engaged'};
 await assert.rejects(resolution52.castMagicAction(caster,{...base,effects:{'additional-target':1},extraTargets:[{targetRef:"actor:"+target.id}]}),/same target/);
 await assert.rejects(resolution52.castMagicAction(caster,{...base,extraTargets:[{targetRef:"actor:"+caster.id}]}),/Additional Target/);
 await assert.rejects(resolution52.castMagicAction(caster,{...base,targetRange:'medium'}),/reach/);
 assert.equal(caster.system.strain.value,0);assert.equal(target.system.wounds.value,0);
 const p=magic.prepareMagicAction(caster,{skillId:'divine',actionId:'heal',effects:{range:2}});assert.equal(plan52.spellRange(p),'medium');
 plan52.validateSpellRange(p,'medium');assert.throws(()=>plan52.validateSpellRange(p,'long'));
 assert.throws(()=>magic.prepareMagicAction(caster,{skillId:'divine',actionId:'curse',effects:{'additional-target':1,despair:1}}),/cannot be combined/);
});
await test('2052: failed group spell pays once and never mutates recipients',async()=>{
 const caster=actor(),t1=actor('nemesis'),t2=actor('nemesis');t1.system.wounds.value=t2.system.wounds.value=7;
 const {out,messages}=await fixedCast52(caster,{skillId:'divine',actionId:'heal',targetRef:t1.id,effects:{'additional-target':1},extraTargets:[{targetRef:t2.id}]},{...success52,succeeded:false,net:{success:0,advantage:3}});
 assert.equal(caster.system.strain.value,2);assert.equal(t1.system.wounds.value,7);assert.equal(t2.system.wounds.value,7);assert.equal(out.resolution.applied,false);assert.equal(messages.length,1);
});
await test('2052: Heal critical and restoration affect only selected exact records; no roster reset',async()=>{
 const caster=actor(),t=actor('nemesis');t.system.wounds.value=8;t.system.conditions=[{id:'one',conditionId:'disoriented',active:true},{id:'two',conditionId:'immobilized',active:true},{id:'three',conditionId:'prone',sourceId:'critical:ci'}];t.system.criticalInjuries=[{id:'ci',name:'Injury A',total:22},{id:'ci2',name:'Injury B',total:42}];
 const p=magic.prepareMagicAction(caster,{skillId:'divine',actionId:'heal',effects:{restoration:1,'heal-critical':1}});
 await resolveMagicAction(caster,p,success52,{targetRef:t.id,conditionId:'one',criticalId:'ci'});
 assert.deepEqual(t.system.conditions.map(c=>c.id),['two']);assert.deepEqual(t.system.criticalInjuries.map(c=>c.id),['ci2']);assert.equal(t.system.wounds.value,5);
 const original=JSON.stringify(t.system);await assert.rejects(resolveMagicAction(caster,p,success52,{targetRef:t.id,conditionId:'one'}),/active/);assert.equal(JSON.stringify(t.system),original);
});
await test('2052: incapacitated must have Revive and dead never healed by ordinary healing',async()=>{
 const caster=actor(),t=actor('nemesis');t.system.wounds.value=21;
 const p=magic.prepareMagicAction(caster,{skillId:'divine',actionId:'heal'});
 await assert.rejects(resolveMagicAction(caster,p,success52,{targetRef:t.id}),/Revive/);
 const revive=magic.prepareMagicAction(caster,{skillId:'divine',actionId:'heal',effects:{'revive-incapacitated':1}});
 await resolveMagicAction(caster,revive,success52,{targetRef:t.id});assert.equal(t.system.wounds.value,18);
 t.system.criticalInjuries=[{id:'dead',name:'Dead',total:151}];await assert.rejects(resolveMagicAction(caster,revive,success52,{targetRef:t.id}),/Dead/);
});
await test('2052: group Barrier persists on each target, recast replaces same action, no permanent characteristics',async()=>{
 const caster=actor(),t1=actor('nemesis'),t2=actor('nemesis');const base={skillId:'arcana',actionId:'barrier',targetRef:t1.id,effects:{'additional-target':1,'add-defense':1},extraTargets:[{targetRef:t2.id}]};
 game.genesysMagicEffects={durationSeedForCast:()=>({autoManaged:true,createdTurnKey:'r1',lastExtendedTurnKey:'r1',encounterSceneId:'test'})};
 try{await fixedCast52(caster,base);for(const t of [t1,t2]){const e=resolution52.getActiveMagicEffects(t);assert.equal(e.length,1);assert.equal(e[0].duration.lastExtendedTurnKey,'r1');assert.equal(effect52.getMagicBarrierDefense(t),2);assert.equal(t.system.defense.ranged,0);}
 await fixedCast52(caster,base);assert.equal(resolution52.getActiveMagicEffects(t1).length,1);assert.equal(resolution52.getActiveMagicEffects(t2).length,1);}
 finally{delete game.genesysMagicEffects;}
});
await test('2052: Paralyzed blocks actions only while spell remains; Haste second maneuver free',async()=>{
 const caster=actor(),t=actor('nemesis');const curse=magic.prepareMagicAction(caster,{skillId:'arcana',actionId:'curse',effects:{paralyzed:1}});
 const out=await resolveMagicAction(caster,curse,success52,{targetRef:t.id});assert.equal(cond52.getActorConditionRules(t).canPerformActions,false);assert.equal(t.system.conditions.length,0);
 await resolution52.removeActiveMagicEffect(t,out.effect.id);assert.equal(cond52.getActorConditionRules(t).canPerformActions,true);
 const haste=magic.prepareMagicAction(caster,{skillId:'divine',actionId:'augment',effects:{haste:1}});const buff=await resolveMagicAction(caster,haste,success52,{targetRef:t.id});
 assert.equal(cond52.getActorConditionRules(t).freeManeuvers,2);assert.equal(cond52.getActorConditionRules(t).maxManeuvers,2);await resolution52.removeActiveMagicEffect(t,buff.effect.id);assert.equal(cond52.getActorConditionRules(t).freeManeuvers,1);
});
await test('2052: Conjure creature template limits, independent token, exact-token retirement',async()=>{
 const caster=actor(),template=actor('minion');template.system.silhouette=1;template.system.wounds.value=3;
 const p=magic.prepareMagicAction(caster,{skillId:'arcana',actionId:'conjure'});
 assert.equal(summon52.legalSummonTemplate(template,p),true);assert.equal(summon52.legalSummonTemplate(actor('rival'),p),false);
 const tokens=new Map();const scene={id:'summon-scene',tokens,async createEmbeddedDocuments(name,data){assert.equal(name,'Token');const tokenActor=actor('minion');tokenActor.isToken=true;tokenActor.uuid='Scene.summon-scene.Token.summoned.Actor.temp';tokenActor.system.wounds.value=3;const token={id:'summoned',actorLink:false,actor:tokenActor,flags:data[0].flags};tokens.set(token.id,token);return [token];},async deleteEmbeddedDocuments(name,ids){assert.equal(name,'Token');for(const id of ids)tokens.delete(id);}};
 tokens.set('caster',{id:'caster',actor:caster,x:5,y:7});tokens.set('unrelated',{id:'unrelated',actor:template,actorLink:false,flags:{}});
 template.getTokenDocument=async d=>({toObject:()=>({...d,actorId:template.id})});game.scenes.set(scene.id,scene);canvas.scene=scene;
 try{const out=await resolveMagicAction(caster,p,success52,{summonTemplateId:template.id});assert.equal(out.effect.summon.tokenId,'summoned');assert.equal(tokens.get('summoned').actor.system.wounds.value,0);assert.equal(template.system.wounds.value,3);
  assert.equal(await summon52.retireConjuredCreature(caster,{...out.effect,summon:{...out.effect.summon,tokenId:'unrelated'}}),false);assert.ok(tokens.has('unrelated'));
  await resolution52.removeActiveMagicEffect(caster,out.effect.id);assert.ok(!tokens.has('summoned'));assert.ok(tokens.has('caster')&&tokens.has('unrelated'));assert.ok(game.actors.has(template.id));}
 finally{canvas.scene=null;game.scenes.delete(scene.id);}
});
console.log(tests+' total tests passed (2052 section 1 workstate)');
const lifecycle52=await import('./dist/module/magic-concentration-runtime-v1810.js');
await test('2052: concentration keeps both Barrier targets through caster next turn and expires both when not sustained',async()=>{
 const caster=actor(),t1=actor('nemesis'),t2=actor('nemesis');
 const scene={id:'concentration-test',flags:{[sid]:{ruleEncounterId:'enc52'}},tokens:{contents:[]},getFlag(s,k){return this.flags[s]?.[k]},async setFlag(s,k,v){this.flags[s][k]=structuredClone(v)}};
 const turn=(round,turnNumber,actorRef)=>({status:'active',round,turnNumber,activeActorRef:actorRef,activeActivationId:'a'+turnNumber});
 const first=turn(1,1,caster.uuid),other=turn(1,2,t1.uuid),next=turn(2,3,caster.uuid),after=turn(2,4,t2.uuid);
 const key=`${scene.id}:1:1:${caster.uuid}:a1`;
 game.actors.contents=[caster,t1,t2];game.genesysMagicEffects={durationSeedForCast:()=>({autoManaged:true,createdTurnKey:key,lastExtendedTurnKey:key,encounterSceneId:scene.id})};
 const p=magic.prepareMagicAction(caster,{skillId:'arcana',actionId:'barrier',effects:{'additional-target':1}});
 try{
  await resolveMagicAction(caster,p,success52,{targetRef:t1.id});await resolveMagicAction(caster,p,success52,{targetRef:t2.id});
  await lifecycle52.prepareTransition(scene,first,other);assert.equal(resolution52.getActiveMagicEffects(t1).length,1);assert.equal(resolution52.getActiveMagicEffects(t2).length,1);
  await lifecycle52.prepareTransition(scene,other,next);assert.equal(resolution52.getActiveMagicEffects(t1).length,1);
  let paid=0;const deps={read:()=>next,async pay(j){paid++;await scene.setFlag(sid,'magicConcentrationJournal',j)}};
  const sustained=await lifecycle52.concentrateAuthoritative(caster,scene,deps);assert.equal(sustained.sustained,2);await lifecycle52.concentrateAuthoritative(caster,scene,deps);assert.equal(paid,1);
  await lifecycle52.prepareTransition(scene,next,after);assert.equal(resolution52.getActiveMagicEffects(t1).length,1);
  await lifecycle52.prepareTransition(scene,turn(3,5,caster.uuid),turn(3,6,t1.uuid));assert.equal(resolution52.getActiveMagicEffects(t1).length,0);assert.equal(resolution52.getActiveMagicEffects(t2).length,0);
 }finally{delete game.genesysMagicEffects;game.actors.contents=[...game.actors.values()];}
});
await test('2052: Enervate charges exactly one extra Strain for magic and native role damage, never on zero or recovery',async()=>{
 const caster=actor(),target=actor('nemesis');caster.flags[sid].activeMagicEffectsV1800=[{id:'enervate',actionId:'curse',effects:[{id:'enervate',count:1}]}];
 const adv=await import('./dist/module/adversary-service.js');assert.equal(adv.evaluateActorVoluntaryStrainCost(caster,2).cost,3);
 const {out}=await fixedCast52(caster,{skillId:'divine',actionId:'heal',targetRef:target.id});assert.equal(caster.system.strain.value,3);assert.equal(out.prepared.paidMagicCostStrain,3);
 assert.equal(effect52.magicStrainAmount(caster,0),0);assert.equal(adv.prepareActorRoleDamage(caster,{wounds:1}).update['system.strain.value'],undefined);
 await adv.applyActorRoleDamage(caster,{strain:2});assert.equal(caster.system.strain.value,6);
 await resolution52.removeActiveMagicEffect(caster,'enervate');await adv.applyActorRoleDamage(caster,{strain:2});assert.equal(caster.system.strain.value,8);
});
await test('2052: Restoration extinguishes an exact selected Burn exposure without removing other conditions',async()=>{
 const caster=actor(),target=actor('nemesis');target.flags[sid].burn47={source:'test-exposure',remaining:3,base:4};target.system.conditions=[{id:'other',conditionId:'disoriented'}];
 const p=magic.prepareMagicAction(caster,{skillId:'divine',actionId:'heal',effects:{restoration:1}});
 const o=await resolveMagicAction(caster,p,success52,{targetRef:target.id,conditionId:'burn47:test-exposure'});assert.equal(o.conditionRemoved,'burn47:test-exposure');assert.equal(target.flags[sid].burn47.remaining,0);assert.equal(target.system.conditions.length,1);
});
await test('2052: active encounter group spell uses exactly one Action and 2 Strain, repeat is blocked',async()=>{
 const caster=actor(),target=actor('nemesis'),second=actor('nemesis');target.system.wounds.value=second.system.wounds.value=7;
 const di=await import('./dist/domain/initiative/index.js');let state=di.emptyInitiativeState('popcorn');
 state=di.recordInitiativeEntry(state,di.initiativeEntryFromRoll({actorRef:caster.uuid,label:caster.name,side:'pc',success:3,advantage:1}));
 state=di.recordInitiativeEntry(state,di.initiativeEntryFromRoll({actorRef:target.uuid,label:target.name,side:'npc',actorRole:'nemesis',success:1,advantage:0}));state=di.startInitiativeEncounter(state);if(!state.activeActorRef)state=di.claimCurrentInitiativeSlot(state,caster.uuid,caster.name,'pc');
 const scene={id:'group-cast52',tokens:[],flags:{[sid]:{initiativeState:state}},getFlag(s,k){return this.flags[s]?.[k]},async setFlag(s,k,v){this.flags[s][k]=v}};
 game.actors.contents=[...game.actors.values()];game.scenes.set(scene.id,scene);canvas.scene=scene;
 try{const input={skillId:'divine',actionId:'heal',targetRef:target.id,effects:{'additional-target':1},extraTargets:[{targetRef:second.id}]};await fixedCast52(caster,input);assert.equal(scene.getFlag(sid,'initiativeState').turn.actionUsed,true);assert.equal(caster.system.strain.value,2);assert.equal(target.system.wounds.value,4);assert.equal(second.system.wounds.value,4);await assert.rejects(fixedCast52(caster,input),/already used/);assert.equal(caster.system.strain.value,2);}
 finally{canvas.scene=null;game.scenes.delete(scene.id);}
});
console.log(tests+' total tests passed (2052 section 1 expanded)');
await test('2052: failed summon placement keeps successful casting record, one Strain cost and one chat instead of forcing reroll',async()=>{
 const caster=actor(),template=actor('minion');template.system.silhouette=1;
 const scene={id:'summon-error',getFlag(){return undefined},tokens:new Map([['caster',{id:'caster',actor:caster,x:5,y:7}]]),async createEmbeddedDocuments(){throw Error('simulated scene write failure');}};
 template.getTokenDocument=async d=>({toObject:()=>({...d,actorId:template.id})});game.scenes.set(scene.id,scene);canvas.scene=scene;
 try{const {out,messages}=await fixedCast52(caster,{skillId:'arcana',actionId:'conjure',summonTemplateId:template.id});const o=out.resolution;assert.equal(caster.system.strain.value,2);assert.equal(messages.length,1);assert.equal(o.pending,true);assert.equal(o.effect.summonPending,true);assert.equal(o.effect.summon,undefined);assert.equal(resolution52.getActiveMagicEffects(caster).length,1);assert.match(o.summary,/do not roll again/);}
 finally{canvas.scene=null;game.scenes.delete(scene.id);}
});
console.log(tests+' total tests passed (2052 section 1 final workstate)');
const npcRules52=await import('./dist/module/npc-ability-rules-v2052.js');
const npcActions52=await import('./dist/module/npc-ability-action-v2052.js');
const npcRuntime52=await import('./dist/module/npc-ability-runtime-v1881.js');
const magicMechanics52=await import('./dist/module/magic-mechanics-v2051.js');
const combat52=await import('./dist/module/combat-service.js');
const combatDomain52=await import('./dist/domain/combat/index.js');
const ability52=(kind,extra={})=>({id:'test:'+kind,label:kind,kind,enabled:true,...extra});
const setAbilities52=(a,rows)=>a.setFlag(sid,npcRules52.NPC_ABILITY_FLAG,rows);
const scene52=(id,actors=[])=>({id,tokens:[],flags:{[sid]:{ruleEncounterId:'enc:'+id}},getFlag(s,k){return this.flags[s]?.[k]},async setFlag(s,k,v){this.flags[s][k]=structuredClone(v)}});
const turn52=(a,round=1,n=1,status='active')=>({status:'active',activeActorRef:a.uuid,round,turnNumber:n,activeActivationId:'a'+n,entries:[{actorRef:a.uuid,encounterStatus:status}]});
await test('2052 NPC: explicit typed abilities validate, deduplicate by ID, disabled rows do not execute; never infer by name',async()=>{
 const t=actor('nemesis');t.name='Troll';assert.equal(npcRules52.configuredRegeneration(t),null);
 const ability=ability52('regeneration',{amount:2,bypass:['acid','fire']});await setAbilities52(t,[ability]);
 assert.equal(npcRules52.configuredRegeneration(t).amount,2);
 const dup={...ability,amount:9};t.items=[{id:'a',type:'talent',system:{enabled:true,rules:[{type:'npc.ability',effect:{ability:dup}}]}}];assert.equal(npcRules52.configuredRegeneration(t).amount,2);
 await setAbilities52(t,[{...ability,enabled:false}]);assert.equal(npcRules52.configuredRegeneration(t),null);
 assert.throws(()=>npcRules52.normalizeNpcAbilities([ability,dup]),/Duplicate/);assert.throws(()=>npcRules52.normalizeNpcAbility({...ability,bypass:['poison']}),/bypass/);
});
await test('2052 NPC: typed direct packet resistance, vulnerability and immunity work without stacking or adding Soak',async()=>{
 const t=actor('nemesis');await setAbilities52(t,[ability52('typed-trait',{damageType:'acid',resistance:2,vulnerability:1,immune:false})]);
 t.flags[sid].damageTypeTraits={acid:{resistance:3}};
 const result=magicMechanics52.directDamageAdjustment(t,'acid',10);assert.equal(result.gross,8);assert.equal(result.adjustment.resistance,3);assert.equal(t.system.soak,3);
 assert.equal(magicMechanics52.directDamageAdjustment(t,'fire',10).gross,10);
 await setAbilities52(t,[ability52('typed-trait',{damageType:'acid',resistance:0,vulnerability:0,immune:true})]);assert.equal(magicMechanics52.directDamageAdjustment(t,'acid',10).gross,0);
});
await test('2052 NPC: Dispersed Body halves direct gross once, ignores explicitly actual area and nonattack packets',async()=>{
 const t=actor('minion');await setAbilities52(t,[ability52('dispersed-body'),ability52('dispersed-body',{id:'duplicate-effect'})]);
 assert.equal(npcRules52.npcPacketGross(t,9,{direct:true}),4);assert.equal(npcRules52.npcPacketGross(t,9,{direct:true,area:true}),9);assert.equal(npcRules52.npcPacketGross(t,9,{}),9);
 const prepared={preparedWeaponAttack:{weapon:{damage:7,critical:3,qualities:[{id:'pierce',rank:1},{id:'blast',rank:4}]}},damageCharacteristicValue:0,target:{...combat52.actorCombatSnapshot(t),soak:3,reinforced:false},attackMode:'melee',targetRange:'engaged'};
 const pending=combatDomain52.createPendingCombatResolution(prepared,{net:{success:2,advantage:0}}),adjusted=magicMechanics52.directDamageAdjustment(t,'untyped',pending.grossDamage);const next=combatDomain52.setPendingGrossDamage(pending,adjusted.gross);assert.equal(next.damageAfterSoak,2);assert.equal(next.effectiveSoak,2);
});
await test('2052 NPC: magic attack uses same Dispersed Body pre-Soak and typed spell receipt',async()=>{
 const caster=actor(),target=actor('nemesis');await setAbilities52(target,[ability52('dispersed-body')]);target.system.soak=2;
 const p=magic.prepareMagicAction(caster,{skillId:'arcana',actionId:'attack',effects:{acid:1}});
 const o=await resolveMagicAction(caster,p,success52,{targetRef:target.id,targetRange:'short'});
 assert.equal(o.grossDamage,7);assert.equal(o.damageAfterSoak,1);assert.equal(target.system.wounds.value,1);assert.equal(o.damageType,'acid');
});
await test('2052 NPC: regeneration per round, no duplicate on extra activation, no defeated revival',async()=>{
 const a=actor('nemesis'),scene=scene52('regen');a.system.wounds.value=9;await setAbilities52(a,[ability52('regeneration',{amount:2,bypass:['acid','fire']})]);
 assert.equal(await npcRuntime52.beginNpcTurn(a,turn52(a),scene),true);assert.equal(a.system.wounds.value,7);
 assert.equal(await npcRuntime52.beginNpcTurn(a,turn52(a,1,2),scene),false);assert.equal(a.system.wounds.value,7);
 await npcRuntime52.beginNpcTurn(a,turn52(a,2,3),scene);assert.equal(a.system.wounds.value,5);
 a.system.wounds.value=21;assert.equal(await npcRuntime52.beginNpcTurn(a,turn52(a,3,4),scene),false);assert.equal(a.system.wounds.value,21);
 a.system.wounds.value=7;assert.equal(await npcRuntime52.beginNpcTurn(a,turn52(a,3,4,'defeated'),scene),false);
});
await test('2052 NPC: actual typed wound damage suppresses regeneration once, resisted and strain damage do not',async()=>{
 const a=actor('nemesis'),caster=actor(),scene=scene52('regenacid');a.system.wounds.value=5;a.system.soak=0;await setAbilities52(a,[ability52('regeneration',{amount:2,bypass:['acid','fire']})]);canvas.scene=scene;
 try{
  assert.deepEqual(npcRules52.npcRecoverySuppressionPatch(a,'acid',0,scene),{});
  const p=magic.prepareMagicAction(caster,{skillId:'arcana',actionId:'attack',effects:{acid:1}});
  await resolveMagicAction(caster,p,success52,{targetRef:a.id,targetRange:'short'});assert.equal(a.getFlag(sid,'npcRegenSuppression2052').type,'acid');const damaged=a.system.wounds.value;
  await npcRuntime52.beginNpcTurn(a,turn52(a),scene);assert.equal(a.system.wounds.value,damaged);assert.equal(a.getFlag(sid,'npcRegeneration2052').blocked,true);
  await npcRuntime52.beginNpcTurn(a,turn52(a,2,2),scene);assert.equal(a.system.wounds.value,damaged-2);
 }finally{canvas.scene=null;}
});
await test('2052 NPC: condition immunity is exact and critical condition/other conditions remain legal',async()=>{
 const t=actor('nemesis');await setAbilities52(t,[ability52('condition-immunity',{condition:'staggered'})]);
 assert.equal(await cond52.addActorCondition(t,'staggered',{sourceId:'special:test'}),null);
 await cond52.addActorCondition(t,'disoriented',{sourceId:'special:test'});assert.equal(t.system.conditions.length,1);
 t.flags[sid].activeMagicEffectsV1800=[{id:'paralyzed',actionId:'curse',effects:[{id:'paralyzed',count:1}]}];assert.equal(cond52.getActorConditionRules(t).canPerformActions,true);
 await cond52.addActorCondition(t,'staggered',{sourceId:'critical:sample'});assert.equal(cond52.getActorConditionRules(t).canPerformActions,false);
});
await test('2052 NPC: resistance action applies on failed roll only, same conditions never stack, one Action paid for two targets',async()=>{
 const caster=actor('nemesis'),a=actor(),b=actor(),scene=scene52('npc-action');await setAbilities52(caster,[ability52('resistance-check',{skillId:'discipline',difficulty:2,condition:'disoriented',turns:1,range:'short',frequency:'encounter'})]);
 const di=await import('./dist/domain/initiative/index.js');let state=di.emptyInitiativeState('popcorn');for(const t of [caster,a,b])state=di.recordInitiativeEntry(state,di.initiativeEntryFromRoll({actorRef:t.uuid,label:t.name,side:t===caster?'npc':'pc',actorRole:t.system.role,result:{net:{success:t===caster?3:1,advantage:0}}}));state=di.startInitiativeEncounter(state);if(!state.activeActorRef)state=di.claimCurrentInitiativeSlot(state,caster.uuid,caster.name,'npc');assert.equal(state.activeActorRef,caster.uuid);
 scene.flags[sid].initiativeState=state;game.scenes.set(scene.id,scene);canvas.scene=scene;game.actors.contents=[...game.actors.values()];
 try{
  let rolls=0;const out=await npcActions52.executeNpcResistanceAction(caster,'test:resistance-check',[a,b],'short',scene,{roll:async(p,n,id)=>{rolls++;assert.equal(p.check.construction.pool.difficulty,2);return {result:{succeeded:id===b.id}}}});
  assert.equal(rolls,2);assert.equal(out.actionSpent,true);assert.equal(scene.getFlag(sid,'initiativeState').turn.actionUsed,true);assert.equal(a.system.conditions[0].conditionId,'disoriented');assert.equal(b.system.conditions.length,0);
  assert.equal(caster.getFlag(sid,'npcAbilityUsage2052').keys.length,2);await assert.rejects(npcActions52.executeNpcResistanceAction(caster,'test:resistance-check',[a],'short',scene),/already used/);
 }finally{canvas.scene=null;game.scenes.delete(scene.id);}
});
await test('2052 NPC: action range and target duplication validated before cost, immune target skips roll, no auto revival',async()=>{
 const caster=actor('nemesis'),target=actor('nemesis');await setAbilities52(caster,[ability52('resistance-check',{skillId:'discipline',difficulty:2,condition:'immobilized',turns:1,range:'short',frequency:'none'})]);await setAbilities52(target,[ability52('condition-immunity',{condition:'immobilized'})]);
 assert.throws(()=>npcActions52.planNpcResistanceAction(caster,'test:resistance-check',[target],'long'),/range/);assert.throws(()=>npcActions52.planNpcResistanceAction(caster,'test:resistance-check',[target,target],'short'),/distinct/);
 const out=await npcActions52.executeNpcResistanceAction(caster,'test:resistance-check',[target],'short',null,{roll:()=>{throw Error('immune target must not roll')}});assert.equal(out.outcomes[0].immune,true);assert.equal(target.system.conditions.length,0);
});
console.log(tests+' total tests passed (2052 section 2 workstate)');
const spend52=await import('./dist/module/narrative-spend-service.js');
const quality52=await import('./dist/module/quality-effects-v1888.js');
function riderState52(caster,target,weaponId,hit=true){return spend52.createCombatNarrativeSpendState(caster,target,{weaponId,preparedWeaponAttack:{weapon:{damage:7,critical:3,qualities:[],skillId:'brawl'},weaponName:'Bite'},damageCharacteristicValue:0,attackMode:'melee',targetRange:'engaged'},{hit,success:hit?2:0,advantage:3,triumph:1,baseDamage:7,effectiveSoak:3,damageTrack:'wounds'});}
await test('2052 NPC: on-hit rider only on exact designated attack and hit, exact Advantage cost, no unapproved Triumph substitution',async()=>{
 const caster=actor('nemesis'),t=actor();await setAbilities52(caster,[ability52('on-hit-resistance',{weaponId:'bite',advantageCost:2,skillId:'resilience',difficulty:2,condition:'immobilized',turns:1,frequency:'turn'})]);
 assert.ok(!riderState52(caster,t,'claws').activeQualities.some(r=>r.effectId==='npc-rider'));assert.ok(!riderState52(caster,t,'bite',false).activeQualities.some(r=>r.effectId==='npc-rider'));
 const s=riderState52(caster,t,'bite'),id=s.activeQualities.find(r=>r.effectId==='npc-rider').id;assert.equal(spend52.addQualitySpend(s,id,'triumph'),false);assert.equal(s.remaining.triumph,1);assert.equal(spend52.addQualitySpend(s,id,'advantage'),true);assert.equal(s.remaining.advantage,1);assert.equal(spend52.addQualitySpend(s,id,'advantage'),false);
});
await test('2052 NPC: on-hit rider uses native quality spend and resistance check, one condition only, no extra hit or action',async()=>{
 const caster=actor('nemesis'),t=actor();await setAbilities52(caster,[ability52('on-hit-resistance',{weaponId:'bite',advantageCost:2,skillId:'resilience',difficulty:2,condition:'immobilized',turns:1,frequency:'turn'})]);
 t.system.wounds.value=4;const s=riderState52(caster,t,'bite'),id=s.activeQualities.find(r=>r.effectId==='npc-rider').id;
 assert.equal(spend52.addQualitySpend(s,id,'advantage'),true);const spend=s.spends.at(-1),messages=[];
 foundry.documents.ChatMessage.create=async data=>{messages.push(data);return {id:crypto.randomUUID(),...data}};game.genesysRunes={async applyRuneFate(){return {...success52,succeeded:false,net:{success:0,advantage:1,threat:0}}}};
 try{const after=await quality52.applyQualityEffect(t,s,spend);assert.equal(after.spends.at(-1).conditionId,'immobilized');assert.equal(t.system.conditions.length,1);assert.equal(t.system.wounds.value,4);assert.equal(caster.system.strain.value,0);assert.equal(messages.length,1);await quality52.applyQualityEffect(t,s,spend);assert.equal(messages.length,1);assert.equal(t.system.conditions.length,1);}
 finally{delete game.genesysRunes;}
});
await test('2052 NPC: per-target per-attacking-turn rider usage cannot be repeated from a separate hit',async()=>{
 const caster=actor('nemesis'),t=actor(),scene=scene52('rider-turn');scene.flags[sid].initiativeState=turn52(caster);canvas.scene=scene;await setAbilities52(caster,[ability52('on-hit-resistance',{weaponId:'bite',advantageCost:2,skillId:'resilience',difficulty:2,condition:'immobilized',turns:1,frequency:'turn'})]);
 try{const first=riderState52(caster,t,'bite'),second=riderState52(caster,t,'bite'),key=first.activeQualities.find(r=>r.effectId==='npc-rider').id;assert.equal(spend52.addQualitySpend(first,key,'advantage'),true);assert.equal(spend52.addQualitySpend(second,key,'advantage'),true);
 let rolls=0;await npcActions52.resolveNpcHitRider(t,first,first.spends.at(-1),{roll:async()=>{rolls++;return {result:{succeeded:true}}}});
 await assert.rejects(npcActions52.resolveNpcHitRider(t,second,second.spends.at(-1),{roll:async()=>{rolls++;return {result:{succeeded:true}}}}),/already attempted/);assert.equal(rolls,1);}
 finally{canvas.scene=null;}
});
console.log(tests+' total tests passed (2052 section 2 expanded)');
await test('2052 NPC: actual native weapon attack applies typed resistance and Dispersed Body before one Soak calculation',async()=>{
 const caster=actor('nemesis'),target=actor('nemesis'),scene=scene52('native-weapon');target.system.soak=2;
 await setAbilities52(target,[ability52('dispersed-body'),ability52('typed-trait',{damageType:'acid',resistance:2,vulnerability:0,immune:false})]);
 const weapon={id:'acid-bite',name:'Acid Bite',type:'weapon',system:{skillId:'brawl',damage:7,damageCharacteristic:'none',critical:3,range:'engaged',equipped:true,qualities:[]},flags:{[sid]:{damageType:'acid',naturalWeapon:true}},getFlag(s,k){return this.flags[s]?.[k]}};
 caster.items=[weapon];caster.items.get=id=>caster.items.find(i=>i.id===id);game.scenes.set(scene.id,scene);canvas.scene=scene;game.actors.contents=[...game.actors.values()];
 const messages=[];foundry.documents.ChatMessage.create=async data=>{messages.push(data);return {id:crypto.randomUUID(),...data}};game.genesysRunes={async applyRuneFate(){return success52}};
 try{const p=combat52.prepareActorCombatAttack(caster,weapon,target,'engaged');assert.equal(p.damageCharacteristicValue,0);assert.equal(p.profile47.damageType,'acid');await combat52.rollActorCombatAttackToChat(caster,weapon,target,'engaged');assert.equal(target.system.wounds.value,2);assert.equal(messages.length,1);}
 finally{delete game.genesysRunes;canvas.scene=null;game.scenes.delete(scene.id);}
});
await test('2052 NPC: ongoing fire uses typed traits but never applies Dispersed Body again; regeneration suppression recorded',async()=>{
 const t=actor('nemesis'),scene=scene52('burn-regen');t.system.soak=2;t.system.wounds.value=4;t.flags[sid].burn47={remaining:1,base:7,kind:'fire',source:'test'};await setAbilities52(t,[ability52('dispersed-body'),ability52('regeneration',{amount:2,bypass:['fire']}),ability52('typed-trait',{damageType:'fire',resistance:1,vulnerability:0,immune:false})]);
 await rules49.tick47(t,turn52(t),scene);assert.equal(t.system.wounds.value,8);assert.equal(t.getFlag(sid,'npcRegenSuppression2052').type,'fire');await npcRuntime52.beginNpcTurn(t,turn52(t,2,2),scene);assert.equal(t.system.wounds.value,8);
});
console.log(tests+' total tests passed (2052 section 2 full packet regression)');
await test('2052 NPC: explicit GM manual condition override remains available even when native ability grants immunity',async()=>{
 const t=actor('nemesis');await setAbilities52(t,[ability52('condition-immunity',{condition:'prone'})]);assert.equal(await cond52.addActorCondition(t,'prone',{sourceId:'special:test'}),null);assert.ok(await cond52.addActorCondition(t,'prone',{sourceId:'gm-health',ignoreImmunity:true}));assert.equal(t.system.conditions.length,1);
});
await test('2052 NPC: native Linked packet applies the same direct reduction and typed traits once, not the primary hit again',async()=>{
 const caster=actor(),t=actor('nemesis');t.system.soak=2;await setAbilities52(t,[ability52('dispersed-body'),ability52('typed-trait',{damageType:'acid',resistance:2,vulnerability:0,immune:false})]);
 const state=spend52.createCombatNarrativeSpendState(caster,t,{weaponId:'bite',profile47:{damageType:'acid'},preparedWeaponAttack:{weapon:{damage:7,critical:3,skillId:'brawl',qualities:[{id:'linked',rank:1}]},weaponName:'Bite'},damageCharacteristicValue:0,attackMode:'melee',targetRange:'engaged'},{hit:true,success:3,advantage:2,triumph:0,baseDamage:7,effectiveSoak:2,damageTrack:'wounds'});
 assert.equal(spend52.addQualitySpend(state,'linked','advantage'),true);const previous=game.genesysCombatRuntime;game.genesysCombatRuntime=combat52;
 try{await quality52.applyQualityEffect(t,state,state.spends.at(-1));assert.equal(t.system.wounds.value,2);await quality52.applyQualityEffect(t,state,state.spends.at(-1));assert.equal(t.system.wounds.value,2);}
 finally{game.genesysCombatRuntime=previous;}
});
console.log(tests+' total tests passed (2052 section 2 final)');
await test('2052 NPC: completely absorbed or nonlethal typed hit does not suppress Wound regeneration',async()=>{
 const caster=actor(),t=actor('nemesis'),scene=scene52('regen-nonlethal');t.system.soak=5;t.system.wounds.value=4;await setAbilities52(t,[ability52('regeneration',{amount:2,bypass:['acid']})]);canvas.scene=scene;
 try{const p={preparedWeaponAttack:{weapon:{damage:3,critical:3,qualities:[]}},damageCharacteristicValue:0,target:combat52.actorCombatSnapshot(t),attackMode:'ranged',targetRange:'short',profile47:{damageType:'acid'}};let pending=combatDomain52.createPendingCombatResolution(p,{net:{success:1}});await combat52.commitPendingCombatResolutionToActor(t,p,pending,caster.uuid);assert.equal(t.system.wounds.value,4);assert.equal(t.getFlag(sid,'npcRegenSuppression2052'),undefined);
 const q={...p,preparedWeaponAttack:{weapon:{damage:7,critical:3,qualities:[{id:'stun-damage',rank:1}]}},target:combat52.actorCombatSnapshot(t)};pending=combatDomain52.createPendingCombatResolution(q,{net:{success:1}});await combat52.commitPendingCombatResolutionToActor(t,q,pending,caster.uuid);assert.equal(t.system.strain.value,3);assert.equal(t.system.wounds.value,4);assert.equal(t.getFlag(sid,'npcRegenSuppression2052'),undefined);}
 finally{canvas.scene=null;}
});
console.log(tests+' total tests passed (2052 section 2 verified workstate)');
// GM Request Roll: raw Characteristics, using the existing invitation and check pipeline.
const characteristic52=await import('./dist/module/check-ui.js');
foundry.applications??={api:{}};
foundry.applications.api.ApplicationV2??=class {};
foundry.applications.api.HandlebarsApplicationMixin??=(base=>base);
const request52=await import('./dist/module/desk20.js');
await test('2052 Request: all six Characteristics roll their own rating without skill rank',()=>{
 const t=actor();t.system.characteristics={brawn:1,agility:2,intellect:3,cunning:4,willpower:5,presence:6};
 t.system.skills.forEach(s=>s.rank=5);
 for(const [id,value] of Object.entries(t.system.characteristics)){
  const p=characteristic52.prepareActorCharacteristicEngineCheck(t,'characteristic:'+id,{difficulty:2});
  assert.equal(p.characteristicCheck,true);assert.equal(p.characteristicId,id);assert.equal(p.check.actor.skillRank,0);assert.equal(p.check.construction.pool.ability,value);assert.equal(p.check.construction.pool.proficiency,0);assert.equal(p.check.construction.pool.difficulty,2);
 }
 assert.throws(()=>characteristic52.prepareActorCharacteristicEngineCheck(t,'arcana'),/valid characteristic/);
 assert.throws(()=>characteristic52.prepareActorCharacteristicEngineCheck(t,'characteristic:luck'),/valid characteristic/);
});
await test('2052 Request: Skills followed by Characteristics, search matches either group',()=>{
 const rows=[['arcana','Arcana'],['brawl','Brawl'],['perception','Perception']];
 const html=request52.requestedSkillOptions(rows,'perception');
 assert.ok(html.indexOf('label="Skills"')<html.indexOf('label="Characteristics"'));
 assert.equal((html.match(/value="characteristic:/g)??[]).length,6);
 assert.match(html,/value="perception" selected/);
 assert.match(request52.requestedSkillOptions(rows,'','willpower'),/characteristic:willpower/);
 assert.doesNotMatch(request52.requestedSkillOptions(rows,'','willpower'),/characteristic:brawn|value="arcana"/);
 assert.match(request52.requestedSkillOptions(rows,'','arcana'),/value="arcana"/);
 assert.doesNotMatch(request52.requestedSkillOptions(rows,'','arcana'),/characteristic:/);
 assert.equal((request52.requestedSkillOptions(rows,'','characteristics').match(/value="characteristic:/g)??[]).length,6);
 assert.match(request52.requestedSkillOptions(rows,'','not-a-match'),/No matching/);
});
await test('2052 Request: effective characteristic is evaluated at roll time and Simple is permitted',()=>{
 const t=actor();const previous=game.genesysCriticalLifecycle;
 try{game.genesysCriticalLifecycle={effectiveCharacteristic:(_a,id,value)=>id==='brawn'?value-1:value};
 const p=characteristic52.prepareActorCharacteristicEngineCheck(t,'characteristic:brawn',{difficulty:0});
 assert.equal(p.check.construction.pool.ability,2);assert.equal(p.check.construction.pool.difficulty,0);assert.equal(p.check.construction.pool.proficiency,0);
 }finally{game.genesysCriticalLifecycle=previous;}
});
await test('2052 Request: player approval rolls exactly once, decline/close do not roll, current stats used',async()=>{
 const t=actor(),scene=scene52('characteristic-request'),player={id:'player',active:true,isGM:false};
 t.testUserPermission=(u,level)=>u.id===player.id&&level==='OWNER';
 const original={scene:canvas.scene,vtt:game.genesysVtt,dialog:foundry.applications.api.DialogV2};
 const captured=[];let answer='skip',prompts=0;
 canvas.scene=scene;game.users.activeGM=game.user;
 game.genesysVtt={checks:{prepareActorSkill(){throw Error('Characteristic misrouted into skill preparation');},async rollPreparedActorSkillToChat(p,name,id,doc){captured.push({p,name,id,doc});return {result:{net:{success:1}}};}}};
 foundry.applications.api.DialogV2={async query(u,op,config){prompts++;assert.equal(u,player);assert.equal(op,'wait');assert.equal(config.window.title,'Characteristic check');assert.match(config.content,/Hold the door/);assert.deepEqual(config.buttons.map(b=>b.action),['characteristic:brawn','skip']);if(answer==='characteristic:brawn')t.system.characteristics.brawn=4;return answer;}};
 const o={kind:'skill',skill:'characteristic:brawn',difficulty:'2',boost:1,setback:1,note:'Hold the door'};
 try{assert.equal(await request52.processRequestedRoll(t,o,scene,player),'Skipped');answer=null;assert.equal(await request52.processRequestedRoll(t,o,scene,player),'Skipped');assert.equal(captured.length,0);answer='characteristic:brawn';assert.equal(await request52.processRequestedRoll(t,o,scene,player),'Success');assert.equal(prompts,3);assert.equal(captured.length,1);const {p,doc}=captured[0];assert.equal(doc,t);assert.equal(p.check.construction.pool.ability,4);assert.equal(p.check.construction.pool.proficiency,0);assert.equal(p.check.construction.pool.difficulty,2);assert.equal(p.check.construction.pool.boost,1);assert.equal(p.check.construction.pool.setback,1);assert.match(p.skillLabel,/Brawn.*Characteristic.*Hold the door/);}
 finally{canvas.scene=original.scene;game.genesysVtt=original.vtt;foundry.applications.api.DialogV2=original.dialog;}
});
console.log(tests+' total tests passed (2052 characteristic requests)');
await test('2052 Request: native roll pipeline publishes a Characteristic check, without a skill rank label',async()=>{
 const t=actor();t.system.characteristics.presence=4;
 const p=characteristic52.prepareActorCharacteristicEngineCheck(t,'characteristic:presence',{difficulty:0});
 const messages=[];const previous=foundry.documents.ChatMessage.create;
 foundry.documents.ChatMessage.create=async data=>{messages.push(data);return {id:crypto.randomUUID(),...data}};
 try{const rolled=await characteristic52.rollPreparedActorCheckToChat(p,t.name,t.id,t);
 assert.equal(rolled.result.pool.ability,4);assert.equal(rolled.result.pool.proficiency,0);assert.equal(rolled.result.dice.length,4);
 assert.equal(messages.length,1);assert.match(messages[0].content,/Presence \(Characteristic\)/);assert.match(messages[0].content,/Presence 4/);assert.doesNotMatch(messages[0].content,/Rank 0/);
 }finally{foundry.documents.ChatMessage.create=previous;}
});
console.log(tests+' total tests passed (2052 characteristic requests with native chat)');
const rec52=await import('./dist/module/talent-recommendations-v2052.js');
globalThis.MutationObserver??=class {observe(){} disconnect(){}};
const lib52=await import('./dist/module/talent-library.js');
const {REALMS_OF_TERRINOTH_CAREERS:careers52}=await import('./dist/module/content-packs/realms-of-terrinoth-character-creation.js');
const definitionIds52=[...new Set(careers52.flatMap(c=>c.careerSkills).concat(['runes','verse']))];
const skillDefs52=definitionIds52.map(id=>({id,label:id}));
const talent52=id=>({id,label:id,tags:[],rules:[]});
function recActor52(label,marked=[],ranked=[]){const t=actor();t.system.profile={career:label};t.system.skills=definitionIds52.map(id=>({id,career:marked.includes(id),rank:ranked.includes(id)?2:0}));return t;}
const context52=t=>rec52.careerTalentContext(t,{settingId:'realms-of-terrinoth',skillDefinitions:skillDefs52,careers:careers52});
await test('2052 Talent guide: Warrior and Mage receive distinct recommendations; general choices remain available',()=>{
 const warrior=context52(recActor52('Warrior')),mage=context52(recActor52('Mage'));
 assert.equal(rec52.recommendTalent(talent52('core-talent:parry'),warrior).level,3);
 assert.equal(rec52.recommendTalent(talent52('core-talent:parry'),mage).level,0);
 assert.equal(rec52.recommendTalent(talent52('terrinoth-talent:signature-spell'),mage).level,3);
 assert.equal(rec52.recommendTalent(talent52('terrinoth-talent:signature-spell'),warrior).level,0);
 assert.equal(rec52.recommendTalent(talent52('expanded5:quickened-spell'),mage).level,3);
 assert.equal(rec52.recommendTalent(talent52('expanded5:quickened-spell'),warrior).level,0);
 assert.equal(rec52.recommendTalent(talent52('core-talent:durable'),mage).level,1);
 assert.equal(rec52.recommendTalent(talent52('core-talent:grit'),mage).level,3);
});
await test('2052 Talent guide: all eight Careers and Runemaster variant have appropriate training',()=>{
 for(const [name,id] of [['Warrior','core-talent:parry'],['Scout','core-talent:eagle-eyes'],['Scoundrel','core-talent:know-somebody'],['Envoy','core-talent:proper-upbringing'],['Scholar','core-talent:surgeon'],['Mage','terrinoth-talent:signature-spell'],['Disciple','terrinoth-talent:battle-casting'],['Primalist','terrinoth-talent:natural-communion'],['Runemaster','terrinoth-talent:signature-spell']]){
  const c=context52(recActor52(name));assert.equal(c.careerSkills.size,8);assert.equal(rec52.recommendTalent(talent52(id),c).level,3,name);
 }
 const runemaster=context52(recActor52('Runemaster'));assert.ok(runemaster.careerSkills.has('runes'));assert.ok(!runemaster.careerSkills.has('arcana'));
});
await test('2052 Talent guide: custom Career, live skill choices, custom talent metadata, unknown talent safety',()=>{
 const c=context52(recActor52('Custom Healer',['medicine','divine'],['medicine','stealth']));
 assert.equal(rec52.recommendTalent(talent52('core-talent:surgeon'),c).level,3);
 assert.equal(rec52.recommendTalent(talent52('expanded5:stalker'),c).level,2);
 assert.equal(rec52.recommendTalent({...talent52('world-talent:custom'),tags:['skill:medicine']},c).level,3);
 assert.equal(rec52.recommendTalent({...talent52('world-talent:unknown'),label:'Parry'},c).level,0);
 const changed=context52(recActor52('Mage',['melee-light'],['melee-light']));assert.ok(changed.careerSkills.has('melee-light'));assert.ok(!changed.careerSkills.has('arcana'));assert.equal(rec52.recommendTalent(talent52('terrinoth-talent:signature-spell'),changed).level,0);
 const scout=context52(recActor52('Scout'));assert.equal(rec52.recommendTalent(talent52('terrinoth-talent:hunter'),scout).level,0);
});
await test('2052 Talent guide: filter is optional, ranked and composable with search, tier, source',()=>{
 const cards=[{dataset:{fit:'3',search:'parry',tier:'1',source:'Core'},style:{}},{dataset:{fit:'2',search:'parry',tier:'2',source:'Expanded'},style:{}},{dataset:{fit:'1',search:'grit',tier:'1',source:'Core'},style:{}},{dataset:{fit:'0',search:'other',tier:'1',source:'Custom'},style:{}}];
 const fields={search:{value:''},tier:{value:'all'},source:{value:'all'},guide:{value:'off'},'no-match':{hidden:true}};
 const dialog={dataset:{},querySelector(s){return fields[s.replace('[data-library-','').replace(']','')]},querySelectorAll(){return cards}};
 lib52.applyFilters(dialog);assert.ok(cards.every(c=>!c.hidden&&c.style.order==='0'));
 fields.guide.value='recommended';lib52.applyFilters(dialog);assert.deepEqual(cards.map(c=>c.hidden),[false,false,false,true]);assert.deepEqual(cards.map(c=>c.style.order),['-3','-2','-1','0']);
 fields.guide.value='strong';lib52.applyFilters(dialog);assert.deepEqual(cards.map(c=>c.hidden),[false,true,true,true]);
 fields.guide.value='all';fields.search.value='parry';fields.tier.value='2';fields.source.value='Expanded';lib52.applyFilters(dialog);assert.deepEqual(cards.map(c=>c.hidden),[true,false,true,true]);
 fields.source.value='Custom';lib52.applyFilters(dialog);assert.equal(fields['no-match'].hidden,false);
 fields.search.value='';fields.tier.value='all';fields.guide.value='off';lib52.applyFilters(dialog);assert.equal(cards[3].hidden,false);assert.equal(fields['no-match'].hidden,true);
});
await test('2052 Talent guide: complete native library HTML includes advice but keeps purchase evaluation independent',()=>{
 const t=recActor52('Warrior');t.system.xp={starting:100,earned:0,spent:0};
 const list=lib52.listTalentLibraryEntries();const parry=list.find(x=>x.id==='core-talent:parry');assert.ok(parry);
 const before=lib52.evaluateTalentPurchase(t,parry);const html=lib52.libraryHtml(t);const after=lib52.evaluateTalentPurchase(t,parry);
 assert.deepEqual(after,before);assert.match(html,/data-career-guide="off"/);assert.match(html,/data-library-guide/);assert.match(html,/Recommended for me/);assert.match(html,/data-library-fit="3"/);assert.match(html,/data-library-no-match hidden/);assert.match(html,/XP and prerequisites unchanged/);
});
console.log(tests+' total tests passed (2052 optional Talent Career guide)');
// 2052 section 3: generic item effects in existing check, combat and magic pipelines.
const gear52=await import('./dist/module/item-mechanics-v2052.js');
const gearUi52=await import('./dist/module/item-mechanics-ui-v2052.js');
const physical52=await import('./dist/module/core-physical-rules-v1888.js');
const attackUi52=await import('./dist/module/apps/attack-window.js');
const ef52=(kind,extra={})=>({id:'e:'+crypto.randomUUID(),label:kind,kind,enabled:true,...extra});
function equipment52(owner,id,type='gear',effects=[],system={},flags={}){
 const doc={id,name:id,type,actor:owner,parent:owner,isOwner:true,system:{equipped:true,quantity:1,...system},flags:{[sid]:{[gear52.ITEM_EFFECTS_FLAG]:effects,...flags}},getFlag(s,k){return this.flags[s]?.[k]},async update(p){for(const [k,v] of Object.entries(p)){const seg=k.split('.');let cur=this;for(const x of seg.slice(0,-1))cur=cur[x]??={};cur[seg.at(-1)]=v;}return this;}};
 owner.items.push(doc);owner.items.get=k=>owner.items.find(i=>i.id===k);return doc;
}
const bow52=(a,id='bow',effects=[],qualities=[])=>equipment52(a,id,'weapon',effects,{skillId:'ranged',attackMode:'ranged',equipped:true,range:'long',damageCharacteristic:'none',damage:6,critical:3,qualities});
const effectAmmo52=()=>ef52('ammunition',{skillIds:['ranged'],targetTags:['giant'],minimumSilhouette:2,boost:1,pierce:2,vicious:2});
await test('2052 Items: strict native records, no duplicate IDs, explicit qualification',()=>{
 const p=ef52('defense',{axis:'both',mode:'provide',value:2});
 assert.throws(()=>gear52.normalizeItemEffects([p,p],'gear'),/duplicate/);
 assert.throws(()=>gear52.normalizeItemEffects([{...p,value:5}],'gear'),/Invalid defense/);
 assert.throws(()=>gear52.normalizeItemEffects([ef52('check',{skillIds:[],scope:'skill',boost:1})],'gear'),/at least one/);
 assert.throws(()=>gear52.normalizeItemEffects([effectAmmo52()],'weapon'),/gear Item/);
 assert.throws(()=>gear52.normalizeItemEffects([ef52('ammunition',{skillIds:[],boost:1})],'gear'),/compatible/);
 assert.deepEqual(gear52.normalizeCombatTags(['Giant','giant','undead']),['giant','undead']);
 assert.throws(()=>gear52.normalizeCombatTags(['giant secret']));
});
await test('2052 Items: defense providers, additive defense, cap, equipment state and no stored-stat mutation',()=>{
 const t=actor();t.system.defense={melee:1,ranged:0};
 const ward=equipment52(t,'ward','gear',[ef52('defense',{axis:'both',mode:'provide',value:2})]);
 const weak=equipment52(t,'weak ward','gear',[ef52('defense',{axis:'both',mode:'provide',value:1})]);
 const ring=equipment52(t,'ring','gear',[ef52('defense',{axis:'melee',mode:'increase',value:3})]);
 assert.equal(physical52.actorDefense(t,'melee').value,4);assert.equal(physical52.actorDefense(t,'ranged').value,2);
 assert.equal(physical52.actorDefense(t,'melee').value,4);assert.deepEqual(t.system.defense,{melee:1,ranged:0});
 ward.system.equipped=false;assert.equal(physical52.actorDefense(t,'ranged').value,1);
 ring.flags[sid].carried=false;assert.equal(physical52.actorDefense(t,'melee').value,1);
 weak.flags[sid].dropped=true;assert.equal(physical52.actorDefense(t,'ranged').value,0);
 ward.system.equipped=true;t.flags[sid].itemDamage={ward:3};assert.equal(physical52.actorDefense(t,'ranged').value,0);
 t.flags[sid].itemDamage={};ward.flags[sid].adversaryReference=true;assert.equal(physical52.actorDefense(t,'ranged').value,0);
});
await test('2052 Items: live combat snapshot and attack defense use the same equipped source',()=>{
 const a=actor('nemesis'),t=actor('nemesis'),b=bow52(a);a.system.skills.push({id:'ranged',rank:3,career:false});
 const armor=equipment52(t,'ward','gear',[ef52('defense',{axis:'ranged',mode:'provide',value:2})]);
 const before=game.genesysPhysicalRules;game.genesysPhysicalRules=physical52;
 try{assert.equal(combat52.actorCombatSnapshot(t).rangedDefense,2);assert.equal(combat52.prepareActorCombatAttack(a,b,t,'short').preparedWeaponAttack.check.construction.pool.setback,2);armor.system.equipped=false;assert.equal(combat52.prepareActorCombatAttack(a,b,t,'short').preparedWeaponAttack.check.construction.pool.setback,0);}
 finally{game.genesysPhysicalRules=before;}
});
await test('2052 Items: standard check modifiers apply to exact skill, not characteristic request or unrelated skill',()=>{
 const t=actor();const before=characteristic52.prepareActorSkillEngineCheck(t,'arcana',{difficulty:2}).check.construction.pool;
 const cloak=equipment52(t,'Scholar focus','gear',[ef52('check',{skillIds:['arcana'],scope:'skill',boost:2,removeSetback:1})]);
 const check=characteristic52.prepareActorSkillEngineCheck(t,'arcana',{difficulty:2});assert.equal(check.check.construction.pool.boost,before.boost+2);assert.ok(check.modifierLabels.some(x=>x.includes('Scholar focus')));
 assert.equal(gear52.itemCheckModifiers(t,'divine','skill').length,0);assert.equal(gear52.itemCheckModifiers(t,'arcana','magic').length,0);
 assert.equal(characteristic52.prepareActorCharacteristicEngineCheck(t,'characteristic:intellect',{difficulty:0}).check.construction.pool.boost,0);
 cloak.system.quantity=0;assert.equal(characteristic52.prepareActorSkillEngineCheck(t,'arcana',{difficulty:2}).check.construction.pool.boost,before.boost);
});
await test('2052 Items: magic action uses only selected implement and passive equipped items; no double application',()=>{
 const t=actor(),base=magic.prepareMagicAction(t,{skillId:'arcana',actionId:'attack'});
 const rune=equipment52(t,'Arcane charm','gear',[ef52('check',{skillIds:['arcana'],scope:'all',boost:1})]);
 const focus=equipment52(t,'Foci','implement',[ef52('check',{skillIds:['arcana'],scope:'magic',boost:2})],{tags:['magic-implement'],damage:0});
 const no=magic.prepareMagicAction(t,{skillId:'arcana',actionId:'attack'});assert.equal(no.pool.boost,base.pool.boost+1);
 const yes=magic.prepareMagicAction(t,{skillId:'arcana',actionId:'attack',implementId:focus.id});assert.equal(yes.pool.boost,no.pool.boost+2);assert.ok(yes.implementMods.notes.some(x=>x.includes('Foci')));
 rune.system.equipped=false;assert.equal(magic.prepareMagicAction(t,{skillId:'arcana',actionId:'attack',implementId:focus.id}).pool.boost,base.pool.boost+2);
 focus.system.equipped=false;assert.throws(()=>magic.prepareMagicAction(t,{skillId:'arcana',actionId:'attack',implementId:focus.id}),/no longer/);
});
await test('2052 Items: typed equipment traits use highest source, ready checks and no reference Items',()=>{
 const t=actor(),ward=equipment52(t,'Acid ward','gear',[],{}, {damageTypeTraits:{acid:{resistance:2}}});
 const higher=equipment52(t,'Higher ward','armor',[],{}, {damageTypeTraits:{acid:{resistance:3}}});
 assert.equal(magicMechanics52.directDamageAdjustment(t,'acid',10).gross,7);
 higher.flags[sid].adversaryReference=true;assert.equal(magicMechanics52.directDamageAdjustment(t,'acid',10).gross,8);
 ward.system.equipped=false;assert.equal(magicMechanics52.directDamageAdjustment(t,'acid',10).gross,10);
 ward.system.equipped=true;ward.flags[sid].damageTypeTraits.acid={immune:true};assert.equal(magicMechanics52.directDamageAdjustment(t,'acid',10).gross,0);
 ward.system.quantity=0;assert.equal(magicMechanics52.directDamageAdjustment(t,'acid',10).gross,10);
});
await test('2052 Items: explicit damage type is distinct from critical injury table including untyped override',()=>{
 const t=actor(),bow=bow52(t);bow.system.damageType47='heat';const ty=()=>npcRules52.damageTypeFromProfile(rules49.profile47(t,bow));
 assert.equal(ty(),'fire');bow.flags[sid].damageType='acid';assert.equal(ty(),'acid');assert.equal(rules49.profile47(t,bow).table,'heat');
 bow.flags[sid].damageType='untyped';assert.equal(ty(),'untyped');assert.equal(rules49.profile47(t,bow).fire,false);
});
await test('2052 Items: conditional weapon effects apply only against real tags and selected weapon; never mutate Items',()=>{
 const a=actor('nemesis'),t=actor('nemesis');a.system.skills.push({id:'ranged',rank:3,career:false});t.system.silhouette=2;
 const plain=bow52(a,'plain'),special=bow52(a,'warded',[ef52('weapon-bonus',{targetTags:['giant'],minimumSilhouette:2,boost:1,pierce:2,vicious:1}),ef52('check',{scope:'attack',skillIds:['ranged'],boost:1})],[{id:'pierce',rank:1}]);
 const prep=(i)=>combat52.prepareActorCombatAttack(a,i,t,'short');const pool=p=>p.preparedWeaponAttack.check.construction.pool;
 const original=structuredClone(special.system);const before=prep(plain);assert.equal(pool(prep(special)).boost,pool(before).boost+1);
 t.flags[sid].targetTags2052=['giant'];const yes=prep(special);assert.equal(pool(yes).boost,pool(before).boost+2);assert.equal(yes.preparedWeaponAttack.weapon.qualities.find(q=>q.id==='pierce').rank,3);
 assert.equal(pool(prep(plain)).boost,pool(before).boost);assert.deepEqual(special.system,original);
 t.system.silhouette=1;assert.equal(prep(special).preparedWeaponAttack.weapon.qualities.find(q=>q.id==='pierce').rank,1);
});
await test('2052 Items: selected ammunition has exact compatibility, no consumption during preparation, no permanent changes',()=>{
 const a=actor('nemesis'),t=actor('nemesis');a.system.skills.push({id:'ranged',rank:3,career:false});t.system.silhouette=2;t.flags[sid].targetTags2052=['giant'];
 const bow=bow52(a,'bow',[],[{id:'pierce',rank:1}]);const ammo=equipment52(a,'Giant arrows','gear',[effectAmmo52()],{equipped:false,quantity:2});
 assert.deepEqual(gear52.listAttackAmmunition(a,bow,t).map(x=>x.id),[ammo.id]);const base=combat52.prepareActorCombatAttack(a,bow,t,'short');
 const o=attackUi52.configure(a,bow,null,{ammo:ammo.id},'gm');assert.equal(o.ammoId,ammo.id);
 const p=combat52.prepareActorCombatAttack(a,bow,t,'short',o);assert.equal(p.preparedWeaponAttack.check.construction.pool.boost,base.preparedWeaponAttack.check.construction.pool.boost+1);assert.equal(p.preparedWeaponAttack.weapon.qualities.find(q=>q.id==='pierce').rank,3);assert.equal(p.regularAmmoWeapon.qualities.find(q=>q.id==='pierce').rank,1);assert.equal(ammo.system.quantity,2);assert.equal(bow.system.qualities[0].rank,1);
 t.flags[sid].targetTags2052=[];assert.throws(()=>combat52.prepareActorCombatAttack(a,bow,t,'short',o),/Ammunition unavailable/);t.flags[sid].targetTags2052=['giant'];ammo.flags[sid].carried=false;assert.equal(gear52.listAttackAmmunition(a,bow,t).length,0);
});
await test('2052 Items: live native weapon roll consumes one special projectile on hit and miss; Linked uses normal projectile',async()=>{
 const a=actor('nemesis'),t=actor('nemesis'),scene=scene52('ammo-roll');a.system.skills.push({id:'ranged',rank:3,career:false});t.system.silhouette=2;t.system.soak=4;t.flags[sid].targetTags2052=['giant'];
 const bow=bow52(a,'bow',[],[{id:'pierce',rank:1},{id:'linked',rank:1}]),ammo=equipment52(a,'Giant arrows','gear',[effectAmmo52()],{equipped:false,quantity:2});
 game.scenes.set(scene.id,scene);canvas.scene=scene;game.actors.contents=[...game.actors.values()];
 const messages=[],prev={chat:foundry.documents.ChatMessage.create,runes:game.genesysRunes,runtime:game.genesysCombatRuntime};foundry.documents.ChatMessage.create=async data=>{messages.push(data);return {id:crypto.randomUUID(),...data}};game.genesysRunes={async applyRuneFate(){return {...success52,succeeded:true,net:{...success52.net,success:3,advantage:2}}}};game.genesysCombatRuntime=combat52;
 try{const p=combat52.prepareActorCombatAttack(a,bow,t,'short',{ammoId:ammo.id});await combat52.rollActorCombatAttackToChat(a,bow,t,'short',{ammoId:ammo.id});assert.equal(ammo.system.quantity,1);assert.equal(t.system.wounds.value,8);assert.equal(messages.length,1);
 const state=spend52.createCombatNarrativeSpendState(a,t,p,{hit:true,success:3,advantage:2,triumph:0,baseDamage:6,effectiveSoak:1,damageTrack:'wounds'});assert.equal(state.regularAmmoProfile.effectiveSoak,3);assert.equal(state.regularAmmoProfile.weapon.qualities.find(q=>q.id==='vicious'),undefined);assert.equal(state.hitProfile.weapon.qualities.find(q=>q.id==='vicious').rank,2);
 assert.equal(spend52.addQualitySpend(state,'linked','advantage'),true);await quality52.applyQualityEffect(t,state,state.spends.at(-1));assert.equal(t.system.wounds.value,14);assert.equal(ammo.system.quantity,1);
 game.genesysRunes.applyRuneFate=async()=>({...success52,succeeded:false,net:{...success52.net,success:0,advantage:0}});await combat52.rollActorCombatAttackToChat(a,bow,t,'short',{ammoId:ammo.id});assert.equal(ammo.system.quantity,0);assert.equal(t.system.wounds.value,14);await assert.rejects(combat52.rollActorCombatAttackToChat(a,bow,t,'short',{ammoId:ammo.id}),/Ammunition unavailable/);
 }finally{foundry.documents.ChatMessage.create=prev.chat;game.genesysRunes=prev.runes;game.genesysCombatRuntime=prev.runtime;canvas.scene=null;game.scenes.delete(scene.id);}
});
await test('2052 Items: same item use lock prevents overlapping use; failed action does not spend ammo',async()=>{
 const a=actor('nemesis'),t=actor('nemesis'),bow=bow52(a);t.system.silhouette=2;t.flags[sid].targetTags2052=['giant'];const ammo=equipment52(a,'Arrows','gear',[effectAmmo52()],{quantity:1});
 let unlock;const first=gear52.withItemUseLock(a,ammo.id,()=>new Promise(r=>unlock=r));await assert.rejects(gear52.withItemUseLock(a,ammo.id,async()=>{}),/already/);unlock();await first;
 a.system.skills.push({id:'ranged',rank:2,career:false});await assert.rejects(combat52.rollActorCombatAttackToChat(a,bow,t,'short',{ammoId:ammo.id,async pay37(){throw Error('Action unavailable');}}),/Action unavailable/);assert.equal(ammo.system.quantity,1);
 const saved=gear52.selectedAmmunition(a,bow,t,ammo.id);ammo.system.quantity=2;await assert.rejects(gear52.spendAttackAmmunition(a,bow,t,saved),/changed/);assert.equal(ammo.system.quantity,2);
});
await test('2052 Items: manual charge counter and Item sheet summary preserve resource and unrelated data',async()=>{
 const a=actor(),item=equipment52(a,'Charged charm','gear',[ef52('defense',{axis:'both',mode:'provide',value:2})],{}, {[gear52.ITEM_CHARGES_FLAG]:{capacity:3,remaining:2},damageTypeTraits:{cold:{resistance:2}}});
 const ctx=gearUi52.itemMechanicsContext(item);assert.equal(ctx.itemChargeCounter.remaining,2);assert.equal(ctx.itemMechanicRows.length,2);
 await gear52.spendItemCharge(item,-1);await gear52.spendItemCharge(item,-1);assert.equal(gear52.readItemCharges(item).remaining,0);await assert.rejects(gear52.spendItemCharge(item,-1),/remaining/);assert.equal(item.system.quantity,1);assert.equal(a.system.strain.value,0);assert.equal(item.flags[sid].damageTypeTraits.cold.resistance,2);
 assert.equal(gearUi52.itemMechanicsContext(item).itemChargesAvailable,false);
});
console.log(tests+' total tests passed (2052 section 3 equipment and item mechanics)');
const socialItem52=await import('./dist/module/social-encounter-v1888.js');
await test('2052 Items: social Encounter check receives the same explicitly configured skill modifiers',()=>{
 const t=actor(),opponent=actor('nemesis');t.system.skills.push({id:'charm',rank:2,career:false});opponent.system.skills.push({id:'cool',rank:2,career:false});
 const prev=game.genesysVtt;game.genesysVtt={...prev,initiative:{resolveActorRef:ref=>ref===opponent.uuid?opponent:null}};
 try{const o={targetRef:opponent.uuid,skillId:'charm',boost:0,setback:1};const base=socialItem52.socialPlan44(t,o).prepared.construction.pool;const token=equipment52(t,'Signet','gear',[ef52('check',{skillIds:['charm'],scope:'skill',boost:1,removeSetback:1})]);const p=socialItem52.socialPlan44(t,o).prepared.construction.pool;assert.equal(p.boost,base.boost+1);assert.equal(p.setback,Math.max(0,base.setback-1));token.system.equipped=false;assert.deepEqual(socialItem52.socialPlan44(t,o).prepared.construction.pool,base);}
 finally{game.genesysVtt=prev;}
});
console.log(tests+' total tests passed (2052 section 3 including social encounter)');
const itemRuntime52=await import('./dist/module/item-runtime-v2052.js');
const advRuntime52=await import('./dist/module/adversary-service.js');
const envRuntime52=await import('./dist/module/environment-service-v1888.js');
function vitalityScene52(a,key='vitality'){
 const scene=scene52(key);scene.flags[sid].initiativeState=turn52(a);game.scenes.set(scene.id,scene);canvas.scene=scene;game.users.activeGM=game.user;return scene;
}
function reserveItem52(a,amount=5,frequency='session'){
 const effect=ef52('temporary-wounds',{label:'Borrowed Vitality',amount,frequency});
 return {effect,item:equipment52(a,'Medallion','gear',[effect])};
}
const activate52=(a,rec,scene)=>itemRuntime52.activateVitality(a,{itemId:rec.item.id,effectId:rec.effect.id},scene);
await test('2052 Vitality: strict configuration, own active turn, once per session, encounter expiry and no action cost',async()=>{
 const a=actor(),scene=vitalityScene52(a,'vitality-session'),rec=reserveItem52(a);
 const original=game.genesysSession;let session=1;game.genesysSession={snapshot:()=>({number:session,startedAt:123})};
 try{
  assert.throws(()=>gear52.normalizeItemEffects([{...rec.effect,amount:0}],'gear'),/temporary Wounds/);
  assert.throws(()=>gear52.normalizeItemEffects([{...rec.effect,frequency:'round'}],'gear'),/frequency/);
  scene.flags[sid].initiativeState=turn52(actor());await assert.rejects(activate52(a,rec,scene),/own active/);
  scene.flags[sid].initiativeState=turn52(a);rec.item.system.equipped=false;await assert.rejects(activate52(a,rec,scene),/unavailable/);
  rec.item.system.equipped=true;const state=structuredClone(scene.flags[sid].initiativeState);
  const ctx=gearUi52.itemMechanicsContext(rec.item);assert.equal(ctx.itemMechanicRows[0].activation.available,true);
  assert.deepEqual(await activate52(a,rec,scene),{amount:5,total:5});assert.equal(a.system.wounds.threshold,20);assert.equal(a.system.wounds.value,0);assert.equal(a.system.strain.value,0);assert.deepEqual(scene.flags[sid].initiativeState,state);
  assert.equal(gearUi52.itemMechanicsContext(rec.item).itemMechanicRows[0].activation.available,false);
  await assert.rejects(activate52(a,rec,scene),/Already used/);
  scene.flags[sid].initiativeState.status='complete';assert.equal(itemRuntime52.temporaryWoundSummary(a,scene).total,0);
  const next=vitalityScene52(a,'vitality-next');await assert.rejects(activate52(a,rec,next),/Already used/);
  session=2;assert.equal((await activate52(a,rec,next)).total,5);
 }finally{game.genesysSession=original;canvas.scene=null}
});
await test('2052 Vitality: pure preview, one atomic native hit, no reserve consumption for Strain or misses',async()=>{
 const t=actor(),caster=actor(),scene=vitalityScene52(t,'vitality-hit'),rec=reserveItem52(t,5,'encounter');
 try{
  await activate52(t,rec,scene);const preview=itemRuntime52.absorbTemporaryWounds(t,3,scene);
  assert.equal(preview.remaining,0);assert.equal(preview.absorbed,3);assert.equal(itemRuntime52.temporaryWoundSummary(t,scene).total,5);
  const create=(damage,qualities=[])=>({preparedWeaponAttack:{weapon:{damage,critical:3,qualities}},damageCharacteristicValue:0,target:combat52.actorCombatSnapshot(t),attackMode:'ranged',targetRange:'short',profile47:{damageType:'untyped'}});
  let p=create(5),pending=combatDomain52.createPendingCombatResolution(p,{net:{success:0}});await combat52.commitPendingCombatResolutionToActor(t,p,pending,caster.uuid);
  assert.equal(itemRuntime52.temporaryWoundSummary(t,scene).total,5);
  p=create(5,[{id:'stun-damage',rank:1}]);pending=combatDomain52.createPendingCombatResolution(p,{net:{success:1}});await combat52.commitPendingCombatResolutionToActor(t,p,pending,caster.uuid);
  assert.equal(t.system.strain.value,3);assert.equal(itemRuntime52.temporaryWoundSummary(t,scene).total,5);
  p=create(5);pending=combatDomain52.createPendingCombatResolution(p,{net:{success:1}});await combat52.commitPendingCombatResolutionToActor(t,p,pending,caster.uuid);
  assert.equal(t.system.wounds.value,0);assert.equal(itemRuntime52.temporaryWoundSummary(t,scene).total,2);
  assert.equal(combatDomain52.finalizePendingCombatResolution(pending).damageAfterSoak,0);
  assert.equal(combatDomain52.finalizePendingCombatResolution(pending).temporaryWoundsAbsorbed,3);
  p=create(7);pending=combatDomain52.createPendingCombatResolution(p,{net:{success:1}});await combat52.commitPendingCombatResolutionToActor(t,p,pending,caster.uuid);
  assert.equal(t.system.wounds.value,3);assert.equal(itemRuntime52.temporaryWoundSummary(t,scene).total,0);assert.equal(t.system.wounds.threshold,20);
 }finally{canvas.scene=null}
});
await test('2052 Vitality: threshold protected and environmental exposure consumes reserve without changing health cap',async()=>{
 const t=actor(),caster=actor(),scene=vitalityScene52(t,'vitality-hazard'),rec=reserveItem52(t,5,'encounter');t.system.wounds.value=20;
 try{await activate52(t,rec,scene);
  const p={preparedWeaponAttack:{weapon:{damage:4,critical:3,qualities:[]}},damageCharacteristicValue:0,target:combat52.actorCombatSnapshot(t),attackMode:'ranged',targetRange:'short',profile47:{damageType:'untyped'},card39:true};
  let pending=combatDomain52.createPendingCombatResolution(p,{net:{success:1}});await combat52.commitPendingCombatResolutionToActor(t,p,pending,caster.uuid);
  assert.equal(t.system.wounds.value,20);assert.equal(p.threshold39,undefined);assert.equal(itemRuntime52.temporaryWoundSummary(t,scene).total,3);
  const job=await envRuntime52.applyEnvironment(t,{kind:'acid',rating:2,confirmed:true});
  assert.equal(job.outcome.temporaryWoundsAbsorbed,2);assert.equal(job.outcome.criticalModifier,null);assert.equal(t.system.wounds.value,20);
  assert.equal(itemRuntime52.temporaryWoundSummary(t,scene).total,1);
 }finally{canvas.scene=null}
});
await test('2052 Vitality: damage from direct role path consumes reserve; voluntary Strain and healing do not',async()=>{
 const t=actor(),scene=vitalityScene52(t,'vitality-role'),rec=reserveItem52(t,5,'encounter');t.system.wounds.value=4;
 try{await activate52(t,rec,scene);await advRuntime52.applyActorRoleDamage(t,{strain:2});assert.equal(t.system.strain.value,2);assert.equal(itemRuntime52.temporaryWoundSummary(t,scene).total,5);
 await advRuntime52.applyActorRoleDamage(t,{wounds:3});assert.equal(t.system.wounds.value,4);assert.equal(itemRuntime52.temporaryWoundSummary(t,scene).total,2);
 await t.update({'system.wounds.value':1});assert.equal(itemRuntime52.temporaryWoundSummary(t,scene).total,2);
 }finally{canvas.scene=null}
});
const situationEffect52=(kind,additional={})=>ef52('situational-check',{contextId:kind,contextLabel:kind,scope:'skill',frequency:'none',skillIds:[],boost:0,removeSetback:1,...additional});
await test('2052 Situation: only declared Setback and correct scope/skill, equipment state, no preview use',async()=>{
 const t=actor(),effect=situationEffect52('cold-travel',{skillIds:['survival']}),i=equipment52(t,'Cold boots','gear',[effect]);
 const plan=(id,scope='skill',contextId='cold-travel',setback=2)=>itemRuntime52.planSituationalCheck(t,id,scope,{contextId,setback});
 assert.throws(()=>gear52.normalizeItemEffects([{...effect,contextId:''}],'gear'),/situation ID/);
 assert.equal(plan('survival').remaining,1);assert.equal(plan('survival').removed,1);assert.equal(plan('survival').boost,0);
 assert.equal(plan('arcana').remaining,2);assert.equal(plan('survival','magic').remaining,2);assert.equal(plan('survival','skill','unknown').remaining,2);
 assert.equal(plan('survival','skill','cold-travel',0).removed,0);assert.equal(t.getFlag(sid,'itemRuntime2052'),undefined);
 i.system.equipped=false;assert.equal(plan('survival').removed,0);
});
await test('2052 Situation: once-per-day magic preview and real cast spend only one use; normal magic still works',async()=>{
 const t=actor(),scene=scene52('situation-cast'),effect=situationEffect52('casting-conditions',{scope:'magic',frequency:'day',skillIds:['arcana'],removeSetback:2});equipment52(t,'Tattoo','gear',[effect]);
 const previous=game.settings.get;let day=5;game.settings.get=(s,k)=>s===sid&&k==='night20'?day:previous(s,k);
 canvas.scene=null;
 try{
  const spec={skillId:'arcana',actionId:'utility',situation:{contextId:'casting-conditions',setback:3}};
  const base=magic.prepareMagicAction(t,{skillId:'arcana',actionId:'utility'});
  const p=magic.prepareMagicAction(t,spec);assert.equal(p.pool.setback,base.pool.setback+1);assert.equal(p.situational.removed,2);assert.equal(p.situational.uses.length,1);
  assert.equal(t.getFlag(sid,'itemRuntime2052'),undefined);
  await fixedCast52(t,spec);
  assert.equal(t.system.strain.value,2);assert.equal(t.getFlag(sid,'itemRuntime2052').uses.length,1);
  let next=magic.prepareMagicAction(t,spec);assert.equal(next.situational.removed,0);assert.equal(next.pool.setback,base.pool.setback+3);
  day++;next=magic.prepareMagicAction(t,spec);assert.equal(next.situational.removed,2);
 }finally{game.settings.get=previous;canvas.scene=null}
});
await test('2052 Situation: resistance is explicit, once-per-round and reusable next round only; duplicate commit rejected',async()=>{
 const t=actor(),scene=vitalityScene52(t,'situational-round'),effect=situationEffect52('hostile-magic',{scope:'resistance',frequency:'round',boost:1,removeSetback:0});equipment52(t,'Sihedron','gear',[effect]);
 try{
  const plan=()=>itemRuntime52.planSituationalCheck(t,'discipline','resistance',{contextId:'hostile-magic'},scene);
  assert.equal(itemRuntime52.planSituationalCheck(t,'discipline','skill',{contextId:'hostile-magic'},scene).boost,0);
  const first=plan();assert.equal(first.boost,1);await itemRuntime52.commitSituationalUses(t,first);assert.equal(plan().boost,0);await assert.rejects(itemRuntime52.commitSituationalUses(t,first),/already used/);
  scene.flags[sid].initiativeState.round=2;assert.equal(plan().boost,1);
  scene.flags[sid].initiativeState.status='complete';assert.equal(plan().boost,0);
 }finally{canvas.scene=null}
});
console.log(tests+' total tests passed (2052 section 4 temporary Wounds and situational item effects)');
await test('2052 Vitality: magic damage result, narrative state and player-safe chat use final Wounds',async()=>{
 const caster=actor(),target=actor(),scene=vitalityScene52(target,'vitality-magic'),rec=reserveItem52(target,3,'encounter');
 try{await activate52(target,rec,scene);
 const p=magic.prepareMagicAction(caster,{skillId:'arcana',actionId:'attack'});
 const out=await resolveMagicAction(caster,p,success52,{targetRef:target.id,targetRange:'short'});
 assert.equal(out.grossDamage,7);assert.equal(out.damageAfterSoak,1);assert.equal(out.temporaryWoundsAbsorbed,3);assert.equal(target.system.wounds.value,1);assert.match(out.summary,/temporary Wounds absorbed 3; 1 wounds damage/);
 const ctx={actor:caster,target,kind:'magic',before31:7,soak31:3,total37:1,temporaryWoundsAbsorbed:3,applied27:true,damage27:1,track27:'wounds'};
 const card=display31(ctx,success52,{npc:false},resultToChatHtml);
 assert.match(card.content,/Temporary Wounds<b>-3/);assert.match(card.content,/Total Damage<b>1/);
 const hiddenTarget=actor('nemesis');hiddenTarget.flags[sid].gmPrivate=true;const hidden=display31({...ctx,target:hiddenTarget},success52,{npc:false},resultToChatHtml);assert.doesNotMatch(hidden.content,/Temporary Wounds<b>/);
 }finally{canvas.scene=null}
});
await test('2052 Vitality: ongoing Burn spends reserve once per round and direct Heat prepares atomic patch',async()=>{
 const t=actor(),scene=vitalityScene52(t,'vitality-burn'),rec=reserveItem52(t,5,'encounter');
 const heat=await import('./dist/module/heat-turn49.js');
 try{await activate52(t,rec,scene);await t.setFlag(sid,'burn47',{remaining:2,base:6,last:'',lastRound:'',source:'test',kind:'fire'});
 await rules49.tick47(t,turn52(t),scene);
 assert.equal(t.system.wounds.value,0);assert.equal(itemRuntime52.temporaryWoundSummary(t,scene).total,2);
 await rules49.tick47(t,turn52(t,1,2),scene);assert.equal(itemRuntime52.temporaryWoundSummary(t,scene).total,2);
 const h=heat.heatWounds49(t,4,scene);assert.equal(h.damage,2);assert.equal(itemRuntime52.temporaryWoundSummary(t,scene).total,2);
 await t.update(h.patch);assert.equal(t.system.wounds.value,2);assert.equal(itemRuntime52.temporaryWoundSummary(t,scene).total,0);
 }finally{canvas.scene=null}
});
await test('2052 Situation: Request Roll player decline preserves effect, acceptance adds correct pool and uses once',async()=>{
 const t=actor(),scene=vitalityScene52(t,'situation-request'),player={id:'player',active:true,isGM:false};
 t.testUserPermission=(u,level)=>u.id===player.id&&level==='OWNER';
 const effect=situationEffect52('hostile-magic',{scope:'resistance',frequency:'round',skillIds:['arcana'],boost:1,removeSetback:1});equipment52(t,'Ward','gear',[effect]);
 const original={vtt:game.genesysVtt,dialog:foundry.applications.api.DialogV2};let answer='skip';const captured=[];
 game.genesysVtt={checks:{prepareActorSkill:(_a,id,opt)=>characteristic52.prepareActorSkillEngineCheck(t,id,opt),async rollPreparedActorSkillToChat(p){captured.push(p);return {result:{net:{success:1}}}}}};
 foundry.applications.api.DialogV2={async query(){return answer}};
 const o={kind:'skill',skill:'arcana',difficulty:'2',boost:0,setback:2,contextOption:'resistance|hostile-magic',situationalSetback:1};
 try{assert.equal(await request52.processRequestedRoll(t,o,scene,player),'Skipped');assert.equal(t.getFlag(sid,'itemRuntime2052'),undefined);
 answer='arcana';await request52.processRequestedRoll(t,o,scene,player);assert.equal(captured.length,1);assert.equal(captured[0].check.construction.pool.boost,1);assert.equal(captured[0].check.construction.pool.setback,2);assert.equal(t.getFlag(sid,'itemRuntime2052').uses.length,1);
 await request52.processRequestedRoll(t,o,scene,player);assert.equal(captured[1].check.construction.pool.boost,0);assert.equal(captured[1].check.construction.pool.setback,3);
 }finally{game.genesysVtt=original.vtt;foundry.applications.api.DialogV2=original.dialog;canvas.scene=null;}
});
await test('2052 Vitality: activation command owner only; active GM reports actual failure without exposing it through the public response',async()=>{
 const t=actor(),player={id:'player',active:true,isGM:false};t.testUserPermission=()=>false;
 assert.throws(()=>authorizeInitiativeCommand('itemVitality2052',player,t,[t.uuid,{}]),/ownership/);
 t.testUserPermission=()=>true;assert.doesNotThrow(()=>authorizeInitiativeCommand('itemVitality2052',player,t,[t.uuid,{}]));
 const {createInitiativeTransport}=await import('./dist/module/initiative-transport-v1858.js');
 const reports=[],replies=[];
 const transport=createInitiativeTransport({authority:()=>true,userId:()=>game.user.id,execute:()=>{throw Error('Detailed GM reason')},reportError:(req,e)=>reports.push([req.name,e.message]),reply:(_m,reply)=>replies.push({id:reply.id,ok:reply.ok,error:'Encounter command declined. Check with GM.'}),warn:()=>{}});
 await transport.created({id:'msg',request:{id:'cmd',gm:game.user.id,name:'itemVitality2052'}},player.id);
 assert.deepEqual(reports,[['itemVitality2052','Detailed GM reason']]);assert.equal(replies[0].ok,false);assert.doesNotMatch(JSON.stringify(replies),/Detailed GM reason/);
});
console.log(tests+' total tests passed (2052 section 4 full integration regression)');
