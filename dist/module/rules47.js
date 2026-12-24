import {absorbTemporaryWounds} from './item-runtime-v2052.js';
import {DAMAGE_TYPES,npcRecoverySuppressionPatch} from './npc-ability-rules-v2052.js';
import {typedDamageAdjustment,adjustTypedGross} from './magic-mechanics-v2051.js';
import {tables47} from './tables47.js';
import {lookupCriticalInjury} from '../domain/criticals/index.js';
import {damageImmune} from '../domain/heroic/primary-effects.js';
import {normalizeMinionGroup} from '../domain/adversaries/index.js';
import {reservedSword50,grant50,hasDivine50} from './artifact50.js';
const flag=(i,k)=>i?.getFlag?.(SID,k)??i?.flags?.[SID]?.[k];
export const TRUEBLOOD_BURN=1;
export const namedTrueblood49=reservedSword50;
const SID='genesys-vtt';
export const labels47=Object.freeze({core:'Core',crush:'Crush',puncture:'Puncture',slash:'Slash',cold:'Cold',electricity:'Electricity',heat:'Heat / Fire'});
export function table47(id){return typeof id==='string'&&Object.hasOwn(labels47,id)?id:'core'}
export function lookup47(total,id){
 const base=lookupCriticalInjury(total),k=table47(id);
 if(k==='core')return base;
 const row=tables47[k][total<=130?Math.floor((Math.max(1,total)-1)/5):total<=140?26:total<=150?27:28];
 const sep=row.indexOf(':'),name=row.slice(0,sep),text=row.slice(sep+1).trim();
 const secondary=name==='Horrific Injury'?lookupCriticalInjury(106).secondary:name==='Gruesome Injury'?lookupCriticalInjury(126).secondary:null;
 const note=text.includes('‡')&&!secondary?' d10: 1–3 Brawn, 4–6 Agility, 7 Intellect, 8 Cunning, 9 Presence, 10 Willpower.':'';
 return {min:base.min,max:base.max,severity:base.severity,difficulty:base.difficulty,name:labels47[k]+' · '+name,secondary,
 effect:text.replace(/[‡*]/g,'').trim()+note+' · GM adjudication'+(text.includes('*')?' · Reroll duplicates.':'')};
}
export function signature47(actor){
 const cfg=actor?.getFlag?.(SID,'heroicPrimaryConfig'),item=cfg?.weaponId&&actor.items?.get?.(cfg.weaponId);
 if(!item||reservedSword50(item)||item.getFlag?.(SID,'dropped')||item.type!=='weapon'||item.getFlag?.(SID,'carried')===false||item.getFlag?.(SID,'adversaryReference'))return null;
 return {id:item.id,immune:cfg.fire47==='carried'||cfg.fire47==='equipped'&&item.system.equipped===true,
 burn:Math.min(namedTrueblood49(item)?TRUEBLOOD_BURN:10,Math.max(0,Math.trunc(Number(cfg.burn47)||0))),table:table47(cfg.table47)};
}
export function profile47(actor,item){
 const cfg=signature47(actor),match=cfg&&item?.id===cfg.id,kind=table47(item?.system?.damageType47);
 if(reservedSword50(item))return {trueblood48:!!grant50(actor,item)?.allowed.some(s=>s!=='protection48'),truebloodCap49:true,table:'core',fire:false,burn:0};
 const type=flag(item,'damageType'); const typed=DAMAGE_TYPES.includes(type)||type==='untyped';
 return {table:match&&cfg.table!=='core'?cfg.table:kind,fire:typed?type==='fire':kind==='heat'||match&&cfg.table==='heat',...(typed?{damageType:type}:{}),burn:match?cfg.burn:0,truebloodCap49:namedTrueblood49(item)};
}
export const immune47=actor=>!!signature47(actor)?.immune||Array.from(actor?.items?.values?.()??actor?.items??[]).some(i=>hasDivine50(actor,i,'protection48'));
export function attack47(profile,damage){
 return {table47:table47(profile?.table),burn47:profile?.burn||0,base47:Math.max(0,Math.trunc(Number(damage)||0))};
}
export function burnPatch47(actor,mod,source){
 const kind=mod.burnKind49??'fire';
 const rank=Math.min(10,Math.trunc(Number(mod.burn47)||0)),base=Math.trunc(Number(mod.base47)||0);
 if(rank<=0||base<=0||!Number.isSafeInteger(rank)||!Number.isSafeInteger(base)||kind==='fire'&&immune47(actor)||damageImmune(actor.system.heroicAbility))return {};
 const old=actor.getFlag?.(SID,'burn47'),state=globalThis.game?.genesysVtt?.initiative?.sceneState?.(globalThis.canvas?.scene);
 // Keep one coherent non-stacking exposure. Never combine one source's
 // higher base damage with another source's longer duration.
 if(old?.remaining>0&&(old.source===source||old.base>base||old.base===base&&old.remaining>=rank))return {};
 const acting=state&&(state.activeActorRef===actor.uuid||state.activeActorRef===actor.id);
 const last=acting?turnKey(state,globalThis.canvas?.scene):old?.last??'';
 const lastRound=acting?roundKey49(state,globalThis.canvas?.scene):old?.lastRound??'';
 return {'flags.genesys-vtt.burn47':{remaining:rank,base,last,lastRound,source,kind}};
}
export function roundKey49(state,scene){return [scene?.id,scene?.getFlag?.(SID,'ruleEncounterId'),state.round].join(':')}
function turnKey(state,scene){return [scene?.id,scene?.getFlag?.(SID,'ruleEncounterId'),state.round,state.turnNumber,state.activeActivationId].join(':')}
export function burnAwaitingTick49(actor,state,scene){
 const burn=actor.getFlag?.(SID,'burn47'),key=roundKey49(state,scene);
 return !!burn?.remaining&&burn.lastRound!==key&&!String(burn.last??'').startsWith(key+':');
}
const locks=new Set();
export async function tick47(actor,state,scene){
 if(!game.user?.isGM||game.user.id!==game.users?.activeGM?.id||locks.has(actor.uuid))return;
 const burn=actor.getFlag?.(SID,'burn47'),last=turnKey(state,scene),lastRound=roundKey49(state,scene);
 if(!burn?.remaining||burn.last===last||burn.lastRound===lastRound||String(burn.last??'').startsWith(lastRound+':'))return;
 locks.add(actor.uuid);
 try{
 const burnType=(burn.kind??'fire')==='fire'?'fire':'untyped';
 const w=actor.system.wounds,damage=burnType==='fire'&&immune47(actor)||damageImmune(actor.system.heroicAbility)?0:Math.max(0,adjustTypedGross(burn.base,typedDamageAdjustment(actor,burnType))-Number(game.genesysCombatRuntime?.actorCombatSnapshot?.(actor)?.soak??actor.system.soak??0));
 const minion=actor.system.role==='minion',before=Number(w.value);
 const threshold=minion?normalizeMinionGroup({...actor.system.minionGroup,wounds:before}).groupWoundThreshold:w.threshold;
 const absorption=absorbTemporaryWounds(actor,damage,scene);
 const after=Math.min(Math.max(threshold*2,before),before+absorption.remaining);
 const extra=minion?{'system.minionGroup.casualties':normalizeMinionGroup({...actor.system.minionGroup,wounds:after}).casualties}:{};
 const remaining=burn.remaining-1;
 await actor.update({...extra,...absorption.patch,...npcRecoverySuppressionPatch(actor,burnType,after-before,scene),'flags.genesys-vtt.burn47':{...burn,last,lastRound,remaining},'system.wounds.value':after});
 ui.notifications.info(actor.name+' · Burn · '+(after-before)+' wounds · '+remaining+' remaining');
 if(!minion&&actor.system.role!=='rival'&&before<=threshold&&after>threshold)ui.notifications.warn(actor.name+' · Wound threshold exceeded. Resolve Heat / Fire via Manual Critical Controls.');
 }finally{locks.delete(actor.uuid)}
}
Hooks.on('preUpdateActor',(_a,changes)=>{
 if(!game.user?.isGM&&Object.keys(foundry.utils.flattenObject(changes)).some(k=>/^flags\.genesys-vtt\.(-=)?(heroicPrimaryConfig|burn47|bladeReceipts48|heatRuntime49)(\.|$)/.test(k)))return false;
});
export function preview47(_e,button){
 if(!game.user.isGM)return;
 const key=table47(button.closest('.genesys-critical-lab')?.querySelector('[data-table47]')?.value);
 const rows=[];
 for(let n=1;n<=151;n+=n<=126?5:10){
  const r=lookup47(n,key);
  rows.push('<tr><td>'+(r.max?r.min+'–'+r.max:'151+')+'</td><td>'+r.severity+'</td><td><strong>'+r.name+'</strong><br>'+r.effect+'</td></tr>');
 }
 return foundry.applications.api.DialogV2.wait({window:{title:'Critical Injuries · '+labels47[key]},position:{width:690},content:'<div class="table47"><p>'+(key==='core'?'Genesys Core · p. 115':'Roy Altman · Genesys Expanded Critical Injury Tables · pp. 9–14. Effects last until healed unless specified. GM resolves descriptive effects.')+'</p><table><thead><tr><th>Total</th><th>Severity</th><th>Injury</th></tr></thead><tbody>'+rows.join('')+'</tbody></table></div>',buttons:[{action:'close',label:'Close'}],rejectClose:false});
}
Hooks.on('preUpdateItem',(item,changes)=>{
 if(!game.user?.isGM&&item.type==='weapon'&&Object.hasOwn(foundry.utils.flattenObject(changes),'system.damageType47'))return false;
});
