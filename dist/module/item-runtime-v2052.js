// Bounded item activations and context-dependent effects. Pure preview, atomic resource patch on use.
import {itemEffectReady,readItemEffects} from './item-mechanics-v2052.js';
const SID='genesys-vtt',FLAG='itemRuntime2052',STATE='initiativeState';
const flag=(o,k)=>o?.getFlag?.(SID,k)??o?.flags?.[SID]?.[k];
const ref=a=>a?.uuid??a?.id;
const items=a=>Array.from(a?.items?.contents??a?.items??[]);
const sceneFor=id=>globalThis.game?.scenes?.get?.(id)??(globalThis.canvas?.scene?.id===id?canvas.scene:undefined);
const int=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
const safeId=s=>typeof s==='string'&&/^[a-zA-Z0-9._:-]{1,160}$/.test(s);
function encounter(scene){const id=flag(scene,'ruleEncounterId'),s=flag(scene,STATE);return scene?.id&&id&&s?.status==='active'?{sceneId:scene.id,encounterId:String(id),state:s}:null;}
function sessionKey(){const data=globalThis.game?.genesysSession?.snapshot?.()??globalThis.game?.settings?.get?.(SID,'sessionState')??{};return `${Number(data?.number)||0}:${Number(data?.startedAt)||0}`;}
const worldDay=()=>{const night=globalThis.game?.settings?.get?.(SID,'night20');return Number.isSafeInteger(night)&&night>=0?'night:'+night:'time:'+Math.floor((Number(globalThis.game?.time?.worldTime)||0)/86400);};
function scopeKey(frequency,scene){
 if(frequency==='none')return null;
 if(frequency==='session')return `session:${sessionKey()}`;
 if(frequency==='day')return `day:${worldDay()}`;
 const e=encounter(scene);if(!e)return undefined;
 if(frequency==='encounter')return `encounter:${e.sceneId}:${e.encounterId}`;
 if(frequency==='round')return `round:${e.sceneId}:${e.encounterId}:${e.state.round}`;
}
function record(actor){
 const r=flag(actor,FLAG)??{pools:[],uses:[]};
 if(!Array.isArray(r.pools)||!Array.isArray(r.uses))throw Error('Invalid item runtime state.');
 for(const row of r.pools){if(!safeId(row.id)||typeof row.itemId!=='string'||typeof row.sceneId!=='string'||typeof row.encounterId!=='string'||!int(row.capacity,1,100)||!int(row.remaining,0,row.capacity))throw Error('Invalid temporary Wound pool.');}
 for(const row of r.uses)if(!safeId(row.id)||typeof row.key!=='string')throw Error('Invalid item usage record.');
 return structuredClone(r);
}
function isLive(row,scene){const e=encounter(sceneFor(row.sceneId)??(scene?.id===row.sceneId?scene:null));return !!e&&e.encounterId===row.encounterId&&row.remaining>0;}
function liveRecord(actor,scene){const r=record(actor);r.pools=r.pools.filter(row=>isLive(row,scene));return r;}
function patch(r){return {[`flags.${SID}.${FLAG}`]:r};}
function used(r,id,key){return key!==null&&r.uses.some(u=>u.id===id&&u.key===key);}
function mark(r,id,key){if(key!==null)r.uses=[...r.uses.filter(u=>u.id!==id),{id,key}];}
function source(actor,itemId,effectId,kind){const item=items(actor).find(i=>i.id===itemId);const effect=itemEffectReady(item,actor)?readItemEffects(item).find(x=>x.id===effectId&&x.enabled&&x.kind===kind):null;if(!effect)throw Error('The equipped item effect is unavailable.');return {item,effect};}
export function temporaryWoundSummary(actor,scene){
 if(!actor)return {total:0,pools:[]};const r=liveRecord(actor,scene);
 const pools=r.pools.filter(row=>!scene||row.sceneId===scene.id);
 return {total:pools.reduce((n,x)=>n+x.remaining,0),pools};
}
export function vitalityAvailability(actor,itemId,effectId,scene=globalThis.canvas?.scene){
 try{
  const {effect}=source(actor,itemId,effectId,'temporary-wounds'),e=encounter(scene),r=liveRecord(actor,scene);
  if(!e||!e.state.entries?.some(x=>x.actorRef===ref(actor)&&(x.encounterStatus??'active')==='active')||e.state.activeActorRef!==ref(actor)||e.state.roundPhase==='end-round')return {available:false,reason:'Use on your own active encounter turn.'};
  if(actor.system?.role==='minion'||Number(actor.system?.wounds?.value)>Number(actor.system?.wounds?.threshold)||(['pc','nemesis'].includes(actor.system?.role)&&Number(actor.system?.strain?.value)>Number(actor.system?.strain?.threshold)))return {available:false,reason:'This effect requires an active individual Actor.'};
  const key=scopeKey(effect.frequency,scene);
  if(used(r,effect.id,key))return {available:false,reason:`Already used this ${effect.frequency}.`};
  if(r.pools.some(p=>p.id===effect.id))return {available:false,reason:'This reserve is already active.'};
  return {available:true,reason:'',amount:effect.amount};
 }catch(e){return {available:false,reason:e.message};}
}
export function listVitalityActions(actor,scene=globalThis.canvas?.scene){if(!actor?.isOwner||!encounter(scene))return [];return items(actor).filter(i=>itemEffectReady(i,actor)).flatMap(i=>readItemEffects(i).filter(e=>e.kind==='temporary-wounds'&&e.enabled).map(e=>({itemId:i.id,effectId:e.id,label:e.label,...vitalityAvailability(actor,i.id,e.id,scene)})));}
const locks=new Set();
async function locked(actor,fn){const key=ref(actor);if(locks.has(key))throw Error('Item activation in progress.');locks.add(key);try{return await fn();}finally{locks.delete(key);}}
function authority(){if(!game.user?.isGM||game.user.id!==game.users?.activeGM?.id)throw Error('Use the active GM.');}
export async function activateVitality(actor,request,scene=globalThis.canvas?.scene){
 authority();return locked(actor,async()=>{
  const {item,effect}=source(actor,request?.itemId,request?.effectId,'temporary-wounds'),availability=vitalityAvailability(actor,item.id,effect.id,scene);
  if(!availability.available)throw Error(availability.reason);
  const r=liveRecord(actor,scene),e=encounter(scene),key=scopeKey(effect.frequency,scene);
  r.pools.push({id:effect.id,itemId:item.id,label:effect.label,sceneId:e.sceneId,encounterId:e.encounterId,capacity:effect.amount,remaining:effect.amount});mark(r,effect.id,key);
  // One Actor update, no Action or Maneuver. Use receipt and reserve survive reload.
  authority();if(!await actor.update(patch(r)))throw Error('Temporary Wounds were not saved.');
  return {amount:effect.amount,total:temporaryWoundSummary(actor,scene).total};
 });
}
// Returns a resource patch; callers merge it into the SAME write as actual Wounds and receipts.
export function absorbTemporaryWounds(actor,damage,scene=globalThis.canvas?.scene){
 if(!int(damage,0,Number.MAX_SAFE_INTEGER))throw Error('Invalid wound damage.');
 if(!damage||!flag(actor,FLAG))return {remaining:damage,absorbed:0,patch:{}};
 const r=liveRecord(actor,scene);let remaining=damage;
 for(const p of r.pools){if(scene&&p.sceneId!==scene.id)continue;const amount=Math.min(remaining,p.remaining);p.remaining-=amount;remaining-=amount;if(!remaining)break;}
 const absorbed=damage-remaining;r.pools=r.pools.filter(p=>p.remaining>0);
 return {remaining,absorbed,patch:absorbed?patch(r):{}};
}
export function absorbPendingWounds(actor,pending,scene=globalThis.canvas?.scene){
 if(!pending.hit||pending.damageTrack==='strain'||pending.damageAfterSoak<=0)return {pending,absorbed:0,patch:{}};
 const result=absorbTemporaryWounds(actor,pending.damageAfterSoak,scene);
 if(!result.absorbed)return {pending,...result};
 return {...result,pending:{...pending,damageAfterSoak:result.remaining,postSoakDamageReduction:(pending.postSoakDamageReduction??0)+result.absorbed,temporaryWoundsAbsorbed:result.absorbed}};
}
// A situation is expressly declared by the GM/check caller. Only its separately declared
// Setback can be removed; other Defense, conditions, armor and critical penalties are untouched.
export function listSituationalEffects(actor,skillId,scope,scene=globalThis.canvas?.scene){
 const r=record(actor);
 return items(actor).filter(i=>itemEffectReady(i,actor)).flatMap(i=>readItemEffects(i).filter(e=>e.enabled&&e.kind==='situational-check'&&e.scope===scope&&(skillId==null||!e.skillIds.length||e.skillIds.includes(skillId))).map(e=>{const key=scopeKey(e.frequency,scene);return {itemId:i.id,effectId:e.id,contextId:e.contextId,contextLabel:e.contextLabel,label:e.label,frequency:e.frequency,boost:e.boost,removeSetback:e.removeSetback,available:key!==undefined&&!used(r,e.id,key)};}));
}
export function planSituationalCheck(actor,skillId,scope,input={},scene=globalThis.canvas?.scene){
 const {contextId='',setback=0}=input;
 if(!int(setback,0,10)||contextId&&!safeId(contextId))throw Error('Invalid declared situational Setback.');
 if(!contextId)return {boost:0,remaining:setback,removed:0,labels:[],uses:[]};
 const candidates=listSituationalEffects(actor,skillId,scope,scene).filter(e=>e.available&&e.contextId===contextId);
 let remaining=setback,boost=0;const uses=[],labels=[],seen=new Set();
 for(const e of candidates){if(seen.has(e.effectId))continue;seen.add(e.effectId);const removed=Math.min(remaining,e.removeSetback);if(!removed&&!e.boost)continue;remaining-=removed;boost+=e.boost;labels.push(`${e.label}${e.boost?' +'+e.boost+' Boost':''}${removed?' remove '+removed+' situational Setback':''}`);if(e.frequency!=='none')uses.push({id:e.effectId,key:scopeKey(e.frequency,scene)});}
 return {boost,remaining,removed:setback-remaining,labels,uses};
}
export async function commitSituationalUses(actor,plan){
 if(!plan?.uses?.length)return;
 return locked(actor,async()=>{const r=record(actor);for(const u of plan.uses){if(typeof u.key!=='string'||used(r,u.id,u.key))throw Error('This item effect was already used. Review the check.');mark(r,u.id,u.key);}if(!await actor.update(patch(r)))throw Error('Item-use record was not saved.');});
}
Hooks.once('ready',()=>{game.genesysItemRuntime=Object.freeze({version:1,temporaryWounds:temporaryWoundSummary,vitalityAvailability,listSituationalEffects,planSituationalCheck});});
