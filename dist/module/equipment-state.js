import {rank as rank26} from './talents26.js';
const SID='genesys-vtt';
const npc=a=>['minion','rival','nemesis'].includes(a?.system?.role);
const flag=(i,k)=>i?.getFlag?.(SID,k)??i?.flags?.[SID]?.[k];
export const dropped=i=>!!flag(i,'dropped');
export const natural=i=>!!(i?.system?.natural||flag(i,'naturalWeapon')||i?.system?.qualities?.some(q=>q.id==='natural'));
export const broken=(i,a)=>Number(a?.getFlag?.(SID,'itemDamage')?.[i.id]??0)>=3;
export const equipped=i=>i.type==='weapon'?i.system?.equipped!==false:!!i.system?.equipped;
export const ready=(i,a)=>!!i&&equipped(i)&&!dropped(i)&&flag(i,'carried')!==false&&!broken(i,a);
const printed=(i,a)=>npc(a)&&(flag(i,'printedEquipment')??equipped(i));
export const disarmable=a=>Array.from(a?.items??[]).filter(i=>i.type==='weapon'&&!natural(i)&&ready(i,a));
function armor(a,field,active){
 return Math.max(0,...Array.from(a?.items??[]).filter(i=>i.type==='armor'&&active(i,a)).map(i=>Number(i.system[field]??0)));
}
export const armorDelta=a=>armor(a,'soak',ready)-armor(a,'soak',printed);
export function defenseSources(a,axis,stored){
 const sources=[],quality=axis==='melee'?'defensive':'deflection';
 let base=Number(stored);
 const bonus=a.system?.role==='pc'?rank26(a,'Defensive'):0;
 if(bonus){base=Math.max(0,base-bonus);sources.push({label:'Defensive',kind:'increase',value:bonus})}
 for(const i of a.items??[]){
  if(i.type==='armor'&&ready(i,a))sources.push({label:i.name,kind:'provide',value:Number(i.system.defense??0)});
  if(i.type==='weapon')for(const q of i.system.qualities??[])if(q.id===quality){
   const value=Number(q.rank??1);
   if(printed(i,a))base-=value;
   if(ready(i,a))sources.push({label:i.name+' · '+quality,kind:'increase',value});
  }
 }
 if(npc(a)&&armor(a,'defense',printed)>=base)base=0;
 sources.unshift({label:npc(a)?'NPC base':'Base',kind:'provide',value:Math.max(0,base)});
 return sources;
}
export async function setEquipment(a,i,op){
 const drop=op==='drop',pickup=op==='pickup',active=pickup||op==='draw';
 if(!['draw','stow','pickup','drop'].includes(op)||!['gear','armor','weapon','implement'].includes(i?.type)||natural(i)
 ||pickup!==dropped(i)||active===equipped(i)||active&&broken(i,a)||op==='draw'&&flag(i,'carried')===false||drop&&i.type!=='weapon')throw Error('Equipment state changed or unavailable.');
 const patch={'system.equipped':active};
 if(npc(a))patch['flags.genesys-vtt.printedEquipment']=printed(i,a);
 if(drop||pickup)Object.assign(patch,{'flags.genesys-vtt.dropped':drop,'flags.genesys-vtt.carried':pickup});
 if(!await i.update(patch,{genesysEquipment:true}))throw Error('Item update denied.');
}
