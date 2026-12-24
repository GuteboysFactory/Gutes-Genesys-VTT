import {isGenesysActor} from '../domain/adversaries/actor-types.js';
import {itemDefenseSources} from './item-mechanics-v2052.js';
import {defenseSources} from './equipment-state.js';
import {resolveDefenseSources} from '../domain/equipment/defense.js';
import {encumbranceState} from '../domain/equipment/encumbrance.js';
import {getMagicBarrierDefense} from './magic-effect-rules-v1810.js';
const SID='genesys-vtt';
function loadInput(actor){
 const items=[...(actor?.items??[])];
 const bonus=items.reduce((n,item)=>n+(item.system?.equipped&&item.getFlag?.(SID,'contentId')==='backpack'?4:0),0)+Number(actor?.getFlag?.(SID,'encumbranceBonus')??0);
 return {brawn:globalThis.game?.genesysCriticalLifecycle?.effectiveCharacteristic?.(actor,"brawn",actor?.system?.characteristics?.brawn)??actor?.system?.characteristics?.brawn,bonus,items:items.filter(i=>['weapon','armor','gear','implement'].includes(i.type)).map(i=>({type:i.type,...i.system,wearable46:i.flags?.[SID]?.metadata?.wearable46===true,label38:i.name,pack38:i.getFlag?.(SID,'contentId')==='backpack',carried:i.getFlag?.(SID,'carried')!==false,reference:i.getFlag?.(SID,'adversaryReference')===true}))};
}
export function actorEncumbrance(actor){return encumbranceState(loadInput(actor))}
export function loadDetails(actor){
 const input=loadInput(actor), state=encumbranceState(input);
 const {value,threshold,overage}=state;
 const rows=[],tips=[];
 const weight=item=>encumbranceState({...input,items:[item]}).value;
 for(const item of input.items){
  if(!item.carried||item.reference)continue;
  const amount=weight(item),name=item.label38;
  const qty=item.type==='gear'?Number(item.quantity??1):1;
  let note=qty>1?qty+' × '+Number(item.encumbrance||0):'';
  if(item.type==='armor'||item.wearable46){
   const saving=weight({...item,equipped:false})-weight({...item,equipped:true});
   if(item.equipped)note='Worn −'+saving;
   else if(saving&&overage&&!input.items.some(i=>i.type==='armor'&&i.equipped&&i.carried&&!i.reference))tips.push('Equip '+name+' to reduce load by '+saving+'.');
  }
  if(item.pack38){
   if(item.equipped)note='+4 capacity';
   else if(overage)tips.unshift('Equip '+name+' for +4 capacity.');
  }
  rows.push({name,amount,note});
 }
 if(overage)tips.push('Move '+overage+' Enc to storage to clear the penalty. Unchecking EQ still counts carried items.');
 const base=5+Math.max(0,Number(input.brawn)||0);
 return {...state,rows:rows.sort((a,b)=>b.amount-a.amount),tips,base,extra:threshold-base,
  percent:Math.min(100,100*value/threshold),tone:overage?'over':value>=threshold*.8?'near':'ok',
  status:overage?overage+' over limit':threshold===value?'At limit':(threshold-value)+' free'};
}
export function physicalCheckModifiers(actor,check={}){
 const enc=actorEncumbrance(actor);
 return enc.overage>0&&['brawn','agility'].includes(check.characteristicId)?[{id:'core:encumbrance',priority:30,pool:{add:{setback:enc.overage}}}]:[];
}
export function actorDefense(actor,axis,stored=Number(actor.system.defense?.[axis]??0)){
 const sources=[...defenseSources(actor,axis,stored),...itemDefenseSources(actor,axis)];
 const barrier=getMagicBarrierDefense(actor);
 if(barrier>0)sources.push({label:'Magic Barrier: Add Defense',kind:'provide',value:barrier});
 for(const source of actor.getFlag?.(SID,'defenseSources')?.[axis]??[])sources.push(source);
 return resolveDefenseSources(sources);
}
export function brawnSoakUpdate(actor,changes){
 const brawn=changes['system.characteristics.brawn']??changes['system.characteristics']?.brawn??changes.system?.characteristics?.brawn;
 const explicit=changes['system.soak']??changes.system?.soak;
 if(brawn!==undefined&&explicit===undefined&&Number.isFinite(Number(brawn))){
  const delta=Number(brawn)-Number(actor.system.characteristics.brawn);
  if(delta)changes['system.soak']=Math.max(0,Number(actor.system.soak)+delta);
 }
 return changes;
}
Hooks.on('preUpdateActor',(actor,changes)=>{if(isGenesysActor(actor))brawnSoakUpdate(actor,changes);});
Hooks.once('ready',()=>{game.genesysPhysicalRules={actorEncumbrance,loadDetails,physicalCheckModifiers,actorDefense};});
