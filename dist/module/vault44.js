import {record45,begin45,pilot45} from './receipt45.js';
// Optional GM-local adapter. v1 reference text is never parsed or promoted to an Item.
import {normalizeQualityStates} from '../domain/items/qualities.js';
import {escape18} from './status-2018.js';
import {protectedActor50,protectedProvider50,bindProtected50,resolveArtifactAttack50,protectedStats50} from './protected50.js';
const SID='genesys-vtt',running=new Set(),spent=new Set();
function check(ok){if(!ok)throw Error('Protected attack unavailable. Check Vault, target, turn and receipt.')}
function availability(actor){
 try{
  if(!game.user?.isGM||game.user.id!==game.users.activeGM?.id)return {reason:'Requires the active GM.'};
  const m=game.modules.get('adventurers-tome'),g=m?.api?.genesys,p=g?.privateAttack;
  const reasons=[];
  if(protectedActor50(actor)){
    const v2=protectedProvider50();
    if(!pilot45())reasons.push('Genesys private attacks QA is off.');
    if(!v2)reasons.push('Tome protected NPC runtime V2 not available. GM reference only.');
    if(!globalThis.crypto?.subtle||!globalThis.crypto?.randomUUID)reasons.push('Web Crypto unavailable.');
    return reasons.length?{reason:reasons.join(' ')}:{p:v2};
  }
  if(!pilot45())reasons.push('Genesys · Private attacks QA only is off.');
  if(!m?.active||g?.hasCapability?.('privateAttackV1')!==true)reasons.push('Tome · Check Test private Genesys attacks and Vault access.');
  else if(p?.version!==1||typeof p.authorize!=='function'||typeof p.valid!=='function')reasons.push('Tome · Attack API unavailable.');
  if(!globalThis.crypto?.subtle||!globalThis.crypto?.randomUUID)reasons.push('Web Crypto unavailable.');
  return reasons.length?{reason:reasons.join(' ')}:{p};
 }catch{return {reason:'Check the Tome and Genesys settings.'}}
}
const provider=actor=>availability(actor).p;
const dialogs=new WeakMap();
export function clearReview(root){
 const id=dialogs.get(root);
 if(!id)return;
 const node=document.getElementById?.(id);
 if(node)node.textContent='Vault changed. Close and reopen Attack.';
 dialogs.delete(root);
}
function report(stage,attempt,error){
 const source=String(error?.stack??'').match(/(?:genesys-vtt|adventurers-tome)\/dist\/[a-zA-Z0-9_./-]+\.js:\d+:\d+/)?.[0]??'';
 const status=attempt.damage?'Check damage and Critical before continuing.':attempt.action?'Check the spent action before continuing.':'No action spent by this attempt.';
 const report={step:stage,status,source};
 if(game.user?.isGM){
  game.genesysLastAttackQA=Object.freeze(report);
  console.warn('Genesys · Private attack',report);
  ui.notifications.warn('Attack stopped · '+stage+'. '+status);
 }
}
export function weapon44(v){
 check(v?.damageMode==='fixed'&&['melee','melee-heavy','melee-light','brawl','ranged','ranged-light','ranged-heavy','gunnery'].includes(v.skillId));
 check(['engaged','short','medium','long','extreme'].includes(v.range)&&Number.isSafeInteger(v.damage)&&v.damage>=0&&v.damage<=100&&Number.isSafeInteger(v.critical)&&v.critical>=0&&v.critical<=10);
 check(Array.isArray(v.qualities)&&v.qualities.length<=30);
 const qualities=normalizeQualityStates(v.qualities);
 check(qualities.length===v.qualities.length&&qualities.every(q=>v.qualities.some(c=>c.id===q.id&&c.rank===q.rank)));
 const melee=/^(melee|brawl)/.test(v.skillId);
 return {type:'weapon',name:melee?'Melee Attack':'Ranged Attack',system:{equipped:true,damageCharacteristic:'none',skillId:v.skillId,attackMode:melee?'melee':'ranged',range:v.range,damage:v.damage,critical:v.critical,qualities}};
}
export function attach44(node,entry,root,actorUuid,current){
 const {p,reason}=availability(game.genesysVtt?.initiative?.resolveActorRef(root.dataset.live45||actorUuid)??game.actors?.get(actorUuid.slice(6)));
 if(!game.user?.isGM||entry.enabled===false||entry.assignmentId!==entry.definitionId||entry.use!=='gm-reference')return;
 const host=root.querySelector('[data-attacks45]');
 if(!host)return;
 const row=document.createElement('div'),detail=document.createElement('details'),label=document.createElement('summary'),text=document.createElement('p');
 row.className='row42 attack45';label.textContent=entry.title;text.textContent=entry.text;
 detail.append(label,text);row.append(detail);host.append(row);
 if(!p||!globalThis.crypto?.subtle){
  const manual=document.createElement('button');manual.type='button';manual.textContent='GM reference';manual.title=reason;const hint=document.createElement('p');hint.textContent=reason;detail.append(hint);manual.onclick=()=>{detail.open=!detail.open};row.append(manual);return true;
 }
 const b=document.createElement('button');b.type='button';b.textContent='Attack';b.title='Protected attack · GM test';
 b.onclick=async()=>{
  if(!current()||!b.isConnected||b.disabled||running.has(actorUuid))return;
  const {resolveCombatTargetReference}=await import('./combat-service.js');
  const actor=game.genesysVtt.initiative.resolveActorRef(root.dataset.live45||actorUuid);
  const targetNow=()=>resolveCombatTargetReference(root.querySelector('[data-combat-target]').value);
  const rangeNow=()=>root.querySelector('[data-combat-range]').value;
  const target=targetNow(),range=rangeNow();
  if(!target){
   const quick=root.querySelector('.attack29');
   if(quick)quick.open=true;
   root.querySelector('[data-combat-target]')?.focus?.();
   ui.notifications.warn('Select a combat target first.');return;
  }
  return execute({root,p,entry,actorUuid,actor,target,range,b,detail,current:()=>current()&&rangeNow()===range&&targetNow()===target});
 };
 row.append(b);return true;
}

async function execute({root,p,entry,actorUuid,actor,target,range,current,b,detail,selection}){
  if(running.has(actorUuid)||!current())return;
  let stage='Start',dialogId;
  const attempt={};
  const mark=label=>{stage=label;if(label==='Spend action')attempt.action=true;if(label==='Apply damage')attempt.damage=true};
  const requireStep=(condition,label)=>{if(!condition){stage=label;check(false)}};
  running.add(actorUuid);if(b)b.disabled=true;
  try{
   const {rollActorCombatAttackToChat}=await import('./combat-service.js');
   const scene=canvas.scene,api=game.genesysVtt.initiative;
   check(actor&&target);
   const state=()=>api.sceneState(scene),first=state(),enc=scene.getFlag(SID,'ruleEncounterId');
   const turn=()=>{const s=state();return JSON.stringify([scene.getFlag(SID,'ruleEncounterId'),s.round,s.turnNumber,s.activeActivationId,s.activeActorRef])};
   const stamp=turn();
   const guard=(before=true)=>{
    const s=state();
    requireStep(provider(actor)===p,'GM or Vault access changed');
    requireStep(scene===canvas.scene&&enc&&turn()===stamp,'Scene or encounter changed');
    requireStep(s.status==='active'&&s.roundPhase!=='end-round'&&s.activeActorRef===actor.uuid,'Select the attacking NPC’s active turn');
    requireStep((actor.isToken?actor.token?.baseActor?.uuid??game.actors.get(actor.token?.actorId)?.uuid:actor.uuid)===actorUuid&&actor.system.role!=='pc','NPC reference changed');
    requireStep((p.version===2?!protectedActor50(target):target?.system.role==='pc')&&target.uuid!==actorUuid,'Choose an eligible active target');
    for(const doc of [actor,target]){
     const label=doc===actor?'Attacker':'Target';
     requireStep(api.resolveActorRef(doc.uuid)===doc,label+' reference changed');
     const entry=s.entries.find(e=>e.actorRef===doc.uuid);
     requireStep(entry?.encounterStatus==='active',label+' outside active encounter');
     requireStep(!entry.pendingRoll,label+' has a pending roll');
    }
    if(!before)requireStep(s.turn?.actionUsed,'Action not confirmed');
    if(before){
     requireStep(!s.turn?.actionUsed,'Action already spent');
     requireStep(first.revision===s.revision,'Encounter updated during review');
     requireStep(current(),'Selection or Vault changed');
    }
   };
   guard();
   dialogId='private-'+crypto.randomUUID();
   if(root)dialogs.set(root,dialogId);
   mark('Visibility');
   const choice=selection?.mode??await foundry.applications.api.DialogV2.wait({window:{title:'Protected attack'},content:'<div id="'+dialogId+'"><p>'+escape18(entry.title)+' → '+escape18(target.name)+' · '+escape18(range)+'</p><label>Roll visibility<select name="mode"><option value="secret">Secret</option><option value="details">Hide Details</option><option value="public">Public</option></select></label></div>',rejectClose:false,buttons:[{action:'cancel',label:'Cancel',callback:()=>null},{action:'approve',label:'Roll attack',callback:(_,x,d)=>d.element.querySelector('[name=mode]').value}]});
   if(!choice)return;
   guard();
   const mode=game.settings.get('core','rollMode')==='publicroll'?choice:'secret';
   check(['public','details','secret'].includes(mode));
   const commandId=crypto.randomUUID();
   const request={actorUuid,attackId:entry.assignmentId,targetUuid:target.uuid,sceneId:scene.id,encounter:enc,turn:stamp,range,mode,commandId};
   mark('Tome authorization · check Vault, RC10 profile and range');
   const a=await p.authorize(Object.freeze(request));guard();
   check(a?.status==='ok'&&a.commandId===commandId&&a.actorUuid===actorUuid&&a.attackId===entry.assignmentId&&a.mode===mode&&!spent.has(commandId));
   mark('Validate private profile');
   check(p.valid(commandId)===true);
   let item;
   if(p.version===2&&a.artifact){check(!a.profile);item=resolveArtifactAttack50(actor,request,a);}
   else{check(a.profile?.visibility==='gm-private');item=weapon44(a.profile);}
   if(p.version===2)bindProtected50(item,actor,target,request,a,p);
   const valid=before=>{guard(before);requireStep(p.valid(commandId)===true,'Tome approval expired');if(p.version===2)protectedStats50(actor,item,target);requireStep(!target.getFlag(SID,'damageReceipts36')?.[commandId],'Damage already recorded')};
   valid(true);
   mark("Prepare dice pool");
   const plan=selection?.prepare(item);
   valid(true);
   valid(true);mark("Reserve action · check previous receipts");await begin45(commandId,scene.id,stamp);valid(true);spent.add(commandId);
   mark("Prepare roll");
   await rollActorCombatAttackToChat(actor,item,target,range,{...plan?.options,visibility32:mode,vault44:{commandId,valid,mark}});
   mark("Save chat receipt");await record45(commandId,"posted");
  }catch(error){report(stage,attempt,error);if(detail&&current())detail.open=true}
  finally{if(root)clearReview(root);running.delete(actorUuid);if(b)b.disabled=false}

}

// Only local keys appear in the form. Never make an embedded Item from a Vault entry.
export async function encounterVault(actor,target,invalidate){
 const p=provider(actor);
 if(!p||!globalThis.crypto?.subtle||actor.system.role==='pc'||protectedActor50(target)||p.version===1&&target.system.role!=='pc')return;
 const actorUuid=actor.isToken?(actor.token?.baseActor?.uuid??game.actors.get(actor.token?.actorId)?.uuid):actor.uuid;
 const g=game.modules.get('adventurers-tome').api.genesys,npc=g.privateNpc;
 let live=true,stop;
 const rows=new Map();
 const current=()=>live&&provider(actor)===p&&g.privateNpc===npc;
 const close=()=>{live=false;rows.clear();stop?.();stop=null};
 try{
  if(!actorUuid||!g.hasCapability('privateNpcV1')||npc?.version!==1)return;
  const {read42}=await import('./npc42.js');
  stop=npc.subscribe(()=>{if(!live)return;live=false;rows.clear();invalidate()});
  if(typeof stop!=='function')return;
  const result=await read42({actorUuid},'gmInstructions',actorUuid,npc);
  if(!current()||result.status!=='ok')return close();
  const ids=new Set();
  for(const entry of result.entries){
   if(ids.has(entry.assignmentId))return close();
   ids.add(entry.assignmentId);
   if(entry.enabled!==false&&entry.use==='gm-reference'&&entry.assignmentId===entry.definitionId)
    rows.set('vault:'+rows.size,entry);
  }
  if(!rows.size)return close();
  return {rows,close,current,run(key,range,mode,prepare){
   const entry=rows.get(key);
   check(entry&&current()&&['secret','public','details'].includes(mode));
   return execute({p,entry,actorUuid,actor,target,range,current,selection:{mode,prepare}});
  }};
 }catch{if(typeof stop==='function')close()}
}
