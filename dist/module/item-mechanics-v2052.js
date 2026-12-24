// Generic item mechanics. Only authored, structured effects; no adventure-name matching.
import {ready,dropped,broken} from './equipment-state.js';
import {resolveAttackMode} from '../domain/combat/index.js';
export const ITEM_EFFECTS_FLAG='itemEffects2052';
export const ITEM_CHARGES_FLAG='itemCharges2052';
const SID='genesys-vtt';
export const ITEM_EFFECT_TYPES=Object.freeze(['weapon','armor','gear','implement']);
const flag=(doc,key)=>doc?.getFlag?.(SID,key)??doc?.flags?.[SID]?.[key];
const list=a=>Array.from(a?.items?.contents??a?.items??[]);
const id=s=>typeof s==='string'&&/^[a-zA-Z0-9._:-]{1,160}$/.test(s);
const number=(n,min,max,label)=>{if(!Number.isSafeInteger(n)||n<min||n>max)throw Error(`Invalid ${label} (${min}-${max}).`);return n;};
const enumValue=(v,allowed,label)=>{if(!allowed.includes(v))throw Error(`Invalid ${label}.`);return v;};
const text=(v,label)=>{if(typeof v!=='string'||!v.trim()||v.length>120)throw Error(`Invalid ${label}.`);return v.trim();};
const ids=(v,label)=>{if(!Array.isArray(v)||v.length>40||v.some(x=>!id(x)))throw Error(`Invalid ${label}.`);return [...new Set(v)];};
export const itemEffectReady=(i,a)=>ITEM_EFFECT_TYPES.includes(i?.type)&&!flag(i,'adversaryReference')&&ready(i,a)&&(i.type!=='gear'||Number(i.system?.quantity??1)>0);
const carried=(i,a)=>i?.type==='gear'&&!flag(i,'adversaryReference')&&!dropped(i)&&!broken(i,a)&&flag(i,'carried')!==false;
const pickItem=(a,k)=>a?.items?.get?.(k)??list(a).find(i=>i.id===k);
const matchTarget=(row,target)=>{
 if(!target)return false;
 const tags=[...(Array.isArray(target.system?.tags)?target.system.tags:[]),...(Array.isArray(target.system?.profile?.tags)?target.system.profile.tags:[]),...(Array.isArray(flag(target,'targetTags2052'))?flag(target,'targetTags2052'):[])].map(t=>String(t).toLowerCase());
 return (!row.targetTags.length||row.targetTags.every(t=>tags.includes(t.toLowerCase())))&&Number(target.system?.silhouette??1)>=row.minimumSilhouette;
};
export function normalizeItemEffects(rows=[],type){
 if(!Array.isArray(rows)||rows.length>40)throw Error('Invalid item effects.');
 const used=new Set();let ammo=false;
 return rows.map(r=>{
  if(!r||!id(r.id)||used.has(r.id)||r.enabled!==undefined&&typeof r.enabled!=='boolean')throw Error('Invalid or duplicate item effect ID.');
  used.add(r.id);
  const base={id:r.id,label:text(r.label,'effect name'),enabled:r.enabled!==false,kind:r.kind};
  if(!ITEM_EFFECT_TYPES.includes(type))throw Error('Item type does not support effects.');
  if(r.kind==='defense')return {...base,axis:enumValue(r.axis,['melee','ranged','both'],'defense axis'),mode:enumValue(r.mode,['provide','increase'],'defense mode'),value:number(r.value,1,4,'defense')};
  if(r.kind==='temporary-wounds')return {...base,amount:number(r.amount,1,100,'temporary Wounds'),frequency:enumValue(r.frequency,['session','encounter'],'activation frequency')};
  if(r.kind==='situational-check'){
   const contextId=r.contextId;if(!id(contextId))throw Error('Choose an explicit situation ID.');
   const skillIds=ids(r.skillIds??[],'skills');
   const scope=enumValue(r.scope,['skill','magic','resistance'],'situational check scope');
   const frequency=enumValue(r.frequency,['none','day','round','session'],'situational frequency');
   const boost=number(r.boost??0,0,10,'Boost'),removeSetback=number(r.removeSetback??0,0,10,'situational Setback removal');
   if(!boost&&!removeSetback)throw Error('Specify a situational modifier.');
   return {...base,contextId,contextLabel:text(r.contextLabel,'situation label'),skillIds,scope,frequency,boost,removeSetback};
  }
  if(r.kind==='check'){
   const skills=ids(r.skillIds,'skills');if(!skills.length)throw Error('Choose at least one explicitly affected skill.');
   const scope=enumValue(r.scope,['skill','attack','magic','all'],'check scope');
   const boost=number(r.boost??0,0,10,'Boost'),removeSetback=number(r.removeSetback??0,0,10,'Setback removal');
   if(!boost&&!removeSetback)throw Error('Specify a check modifier.');
      const usage=enumValue(r.usage??(['weapon','implement'].includes(type)?'selected':'equipped'),['equipped','selected'],'equipment usage');
   if(usage==='selected'&&!['weapon','implement'].includes(type))throw Error('Only weapons and implements can require selection.');
   return {...base,skillIds:skills,scope,usage,boost,removeSetback};
  }
  if(['weapon-bonus','ammunition'].includes(r.kind)){
   if(r.kind==='weapon-bonus'&&type!=='weapon'||r.kind==='ammunition'&&(type!=='gear'||ammo))throw Error('Attack bonuses require a weapon or one ammunition effect on a gear Item.');
   if(r.kind==='ammunition')ammo=true;
   const skillIds=ids(r.skillIds??[],'compatible skills');if(r.kind==='ammunition'&&!skillIds.length)throw Error('Choose the exact compatible ranged skill(s).');
   const targetTags=ids(r.targetTags??[],'target tags');
   const minimumSilhouette=number(r.minimumSilhouette??0,0,10,'minimum silhouette');
   const boost=number(r.boost??0,0,10,'Boost'),pierce=number(r.pierce??0,0,10,'Pierce'),vicious=number(r.vicious??0,0,10,'Vicious');
   if(!boost&&!pierce&&!vicious)throw Error('Specify an attack bonus.');
   return {...base,skillIds,targetTags,minimumSilhouette,boost,pierce,vicious};
  }
  throw Error('Unsupported item effect kind.');
 });
}
export function readItemEffects(item){return normalizeItemEffects(flag(item,ITEM_EFFECTS_FLAG)??[],item?.type);}
export function itemDefenseSources(actor,axis){
 return list(actor).filter(i=>itemEffectReady(i,actor)).flatMap(i=>readItemEffects(i).filter(r=>r.enabled&&r.kind==='defense'&&(r.axis===axis||r.axis==='both')).map(r=>({label:`${i.name}: ${r.label}`,kind:r.mode,value:r.value})));}
export function itemCheckModifiers(actor,skillId,scope,{weaponId,implementId}={}){
 return list(actor).filter(i=>itemEffectReady(i,actor)).flatMap(i=>readItemEffects(i).filter(r=>r.enabled&&r.kind==='check'&&(r.scope===scope||r.scope==='all')&&r.skillIds.includes(skillId)&&(r.usage==='equipped'||i.type==='weapon'&&scope==='attack'&&i.id===weaponId||i.type==='implement'&&scope==='magic'&&i.id===implementId)).map(r=>({id:`item:${i.id}:${r.id}`,label:`${i.name}: ${r.label}`,priority:30,pool:{add:{boost:r.boost},remove:{setback:r.removeSetback}}})));}
function ammoEffect(actor,item,weapon,target){
 if(!carried(item,actor)||!Number.isSafeInteger(item.system.quantity)||item.system.quantity<=0||!weapon||resolveAttackMode(weapon.system)!=='ranged')return null;
 const r=readItemEffects(item).find(x=>x.enabled&&x.kind==='ammunition');
 return r&&r.skillIds.includes(weapon.system.skillId)&&matchTarget(r,target)?r:null;
}
export function listAttackAmmunition(actor,weapon,target){return list(actor).flatMap(i=>{const effect=ammoEffect(actor,i,weapon,target);return effect?[{id:i.id,name:i.name,quantity:i.system.quantity,effect}]:[]});}
export function selectedAmmunition(actor,weapon,target,ammoId){
 if(!ammoId)return null;
 const item=pickItem(actor,ammoId),effect=ammoEffect(actor,item,weapon,target);
 if(!effect)throw Error('Ammunition unavailable, incompatible, or target does not qualify.');
 return {id:item.id,name:item.name,quantity:item.system.quantity,effect};
}
export function normalizeCombatTags(tags){return ids(tags,'combat tags').map(t=>t.toLowerCase()).filter((v,i,a)=>a.indexOf(v)===i);}
function increaseQuality(weapon,id,amount){if(!amount)return;const q=weapon.qualities.find(q=>q.id===id);if(q)q.rank+=amount;else weapon.qualities.push({id,rank:amount});}
// The weapon argument is a fresh, normalized attack profile, not the embedded Item.
export function applyItemAttackBonuses(actor,item,target,weapon){
 const rows=itemEffectReady(item,actor)?readItemEffects(item).filter(r=>r.enabled&&r.kind==='weapon-bonus'&&(!r.skillIds.length||r.skillIds.includes(weapon.skillId))&&matchTarget(r,target)).map(r=>({label:`${item.name}: ${r.label}`,effect:r,id:`item:${item.id}:${r.id}`})):[];

 for(const row of rows){increaseQuality(weapon,'pierce',row.effect.pierce);increaseQuality(weapon,'vicious',row.effect.vicious);}
 return rows.map(r=>({id:r.id,label:r.label,priority:20,pool:{add:{boost:r.effect.boost}}}));
}
export function applyAmmunitionBonus(weapon,ammo){
 if(!ammo)return [];
 const r=ammo.effect;increaseQuality(weapon,'pierce',r.pierce);increaseQuality(weapon,'vicious',r.vicious);
 return [{id:`ammo:${ammo.id}:${r.id}`,label:`${ammo.name}: ${r.label} (+${r.boost} Boost, +${r.pierce} Pierce, +${r.vicious} Vicious; 1 unit)`,priority:20,pool:{add:{boost:r.boost}}}];
}
const locks=new Set();
export async function withItemUseLock(actor,itemId,fn){
 if(!itemId)return fn();
 const key=`${actor.uuid??actor.id}:${itemId}`;if(locks.has(key))throw Error('This item is already being used.');
 locks.add(key);try{return await fn()}finally{locks.delete(key);}
}
export async function spendAttackAmmunition(actor,weapon,target,prepared){
 if(!prepared)return;
 const current=selectedAmmunition(actor,weapon,target,prepared.id);
 if(JSON.stringify(current.effect)!==JSON.stringify(prepared.effect)||current.quantity!==prepared.quantity)throw Error('Ammunition changed; review the attack again.');
 const item=pickItem(actor,prepared.id);
 if(!await item.update({'system.quantity':current.quantity-1}))throw Error('Ammunition could not be consumed.');
}
export function normalizeItemCharges(data){
 if(data==null)return null;
 const capacity=number(data.capacity,1,1000,'charge capacity');
 return {capacity,remaining:number(data.remaining,0,capacity,'remaining charges')};
}
export const readItemCharges=item=>normalizeItemCharges(flag(item,ITEM_CHARGES_FLAG));
// Manual counters only. Spell activation / cost remains in the actual rule action.
export async function spendItemCharge(item,delta){
 if(!item?.isOwner&&!globalThis.game?.user?.isGM)throw Error('Item ownership required.');
 if(![-1,1].includes(delta))throw Error('Use one charge at a time.');
 return withItemUseLock(item.actor??item.parent??item,item.id,async()=>{
  const c=readItemCharges(item);if(!c)throw Error('No charge counter configured.');
  const next=normalizeItemCharges({...c,remaining:c.remaining+delta});
  if(!await item.update({[`flags.${SID}.${ITEM_CHARGES_FLAG}`]:next}))throw Error('Charge counter update denied.');return next;
 });
}
// Shared authoring/import contract, not an additional approval step.
Hooks.once('ready',()=>{game.genesysItemMechanics=Object.freeze({version:2,effectsFlag:ITEM_EFFECTS_FLAG,chargesFlag:ITEM_CHARGES_FLAG,normalizeEffects:normalizeItemEffects,normalizeCharges:normalizeItemCharges,normalizeCombatTags,readEffects:readItemEffects,readCharges:readItemCharges,listAmmunition:listAttackAmmunition});});
