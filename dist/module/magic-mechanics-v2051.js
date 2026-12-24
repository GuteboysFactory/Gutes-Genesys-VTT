import {enabledNpcAbilities,npcPacketGross} from './npc-ability-rules-v2052.js';
// Reusable magic attack mechanics. No adventure names, IDs, or source-specific values.
import { addDice, upgradeNegative } from '../domain/pool/index.js';
import { ready } from './equipment-state.js';

const SID='genesys-vtt';
const TYPES=Object.freeze({acid:'acid',fire:'fire',ice:'cold',lightning:'electricity'});
const integer=(v)=>Number.isSafeInteger(v)&&v>=0?v:0;
export function normalizeMagicEnergy(input={}) {
 const effects={...(input.effects??{})};
 const requested=input.manualEnergy??input.damageType;
 if(requested!==undefined&&requested!==null&&requested!==''&&requested!=='untyped'){
  if(input.actionId!=='attack')throw Error('Damage type requires an Attack spell.');
  if(requested==='acid'){
   if(effects.acid!==undefined&&effects.acid!==1)throw Error('Invalid acid damage selection.');
   effects.acid=1;
  }else if(!Object.entries(TYPES).some(([effect,type])=>type===requested&&effects[effect]===1)&&requested!=='mixed')throw Error('Damage type must match an existing selected effect.');
 }
 if(effects.acid&&['fire','ice','lightning'].some(id=>effects[id]))throw Error('Acid damage cannot be substituted for an existing elemental effect.');
 return effects;
}
export function magicAttackProfile(selected=[],knowledgeRank=0){
 const ids=new Set(selected.filter(e=>e.count!==0).map(e=>e.effect.id));
 const types=Object.entries(TYPES).filter(([id])=>ids.has(id)).map(([,type])=>type);
 if(types.includes('acid')&&types.length>1)throw Error('Acid damage must be a distinct damage packet.');
 const lore=integer(knowledgeRank),qualities=[];
 const add=(id,rank=1)=>{if(rank>0)qualities.push({id,rank});};
 if(ids.has('blast'))add('blast',lore);
 if(ids.has('deadly'))add('vicious',lore);
 if(ids.has('fire'))add('burn',lore);
 if(ids.has('ice'))add('ensnare',lore);
 if(ids.has('impact')){add('knockdown');add('disorient',lore);}
 if(ids.has('lightning')){add('stun',lore);add('auto-fire');}
 if(ids.has('destructive')){add('sunder');add('pierce',lore);}
 if(ids.has('non-lethal'))add('stun-damage');
 return {damageType:types.length===1?types[0]:types.length?'mixed':'untyped',damageTypes:types,qualities,critical:ids.has('deadly')?2:3};
}
export function magicTargetPool(pool,snapshot,{prone=false}={}){
 const defense=Math.min(4,integer(snapshot?.rangedDefense));
 const adversary=integer(snapshot?.adversaryRank);
 const heroicDifficulty=integer(snapshot?.heroicDifficulty);
 // Spell difficulty is composed separately; Close Combat is still a ranged magic attack.
 let next=addDice(pool,{difficulty:heroicDifficulty,setback:defense+(prone?1:0)});
 next=upgradeNegative(next,adversary);
 return {pool:next,defense,adversary,heroicDifficulty,prone};
}
// Optional data-driven direct-damage adjustments. An absent trait means no numeric change.
// Resist/vulnerability are flat adjustments before Soak; equipment only contributes while ready.
// No PF damage multipliers, periodic acid, Sunder, Blast or Burn are inferred from the type.
export function typedDamageAdjustment(target,type,{situational=0,immune=false}={}){
 if(!Number.isSafeInteger(situational)||Math.abs(situational)>1000)throw Error('Invalid situational damage adjustment.');
 if(typeof immune!=='boolean')throw Error('Invalid damage immunity.');
 if(!['acid','fire','cold','electricity'].includes(type))return {type,resistance:0,vulnerability:0,situational,immune};
 const get=(d)=>d?.getFlag?.(SID,'damageTypeTraits')??d?.flags?.[SID]?.damageTypeTraits??{};
 const rows=[get(target)[type],...enabledNpcAbilities(target,'typed-trait').filter(r=>r.damageType===type),...Array.from(target?.items?.contents??target?.items??[]).filter(i=>['armor','weapon','gear','implement'].includes(i.type)&&ready(i,target)&&!(i.getFlag?.(SID,'adversaryReference')??i.flags?.[SID]?.adversaryReference)&&(i.type!=='gear'||Number(i.system?.quantity??1)>0)).map(i=>get(i)[type])].filter(Boolean);
 for(const r of rows){if(typeof r!=='object'||Array.isArray(r)||['resistance','vulnerability'].some(k=>r[k]!==undefined&&(!Number.isSafeInteger(r[k])||r[k]<0||r[k]>1000))||r.immune!==undefined&&typeof r.immune!=='boolean')throw Error('Invalid typed damage trait.');}
 return {type,resistance:Math.max(0,...rows.map(r=>integer(r.resistance))),vulnerability:Math.max(0,...rows.map(r=>integer(r.vulnerability))),situational,immune:immune||rows.some(r=>r.immune===true)};
}
export function adjustTypedGross(gross,adjustment){
 return adjustment.immune?0:Math.max(0,gross-adjustment.resistance+adjustment.vulnerability+adjustment.situational);
}

export function directDamageAdjustment(target,type,gross,options={}){
 const adjustment=typedDamageAdjustment(target,type,options);
 return {adjustment,gross:npcPacketGross(target,adjustTypedGross(gross,adjustment),{direct:true,area:!!options.area}),immune:adjustment.immune};
}