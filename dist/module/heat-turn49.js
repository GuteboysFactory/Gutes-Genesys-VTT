import {absorbTemporaryWounds} from './item-runtime-v2052.js';
import {immune47} from './rules47.js';
import {damageImmune,suppressedCriticals} from '../domain/heroic/primary-effects.js';
import {normalizeMinionGroup,suffersAutomaticThresholdCritical} from '../domain/adversaries/index.js';
const SID='genesys-vtt',FLAG='heatRuntime49';
export const turn49=(state,scene)=>[scene?.id,scene?.getFlag?.(SID,'ruleEncounterId'),state?.round,state?.turnNumber,state?.activeActivationId,state?.activeActorRef].join(':');
export function heatKind49(injury){
 if(injury?.table47!=='heat'||injury.active===false||injury.healed)return null;
 const n=Number(injury.total);
 if(n>=16&&n<=20)return 'sleeve';
 if(n>=41&&n<=45)return 'fire';
 if(n>=111&&n<=115)return 'torso';
 return null;
}
export function heatRows49(actor){
 const records=actor?.getFlag?.(SID,FLAG)??{},suppressed=new Set(suppressedCriticals(actor).map(i=>i.id));
 return (actor?.system?.criticalInjuries??[]).filter(i=>!suppressed.has(i.id)&&heatKind49(i)).map(injury=>({injury,kind:heatKind49(injury),record:records[injury.id]??null}));
}
export function initHeat49(actor,injury,scene,state){
 const kind=heatKind49(injury);
 if(!kind)return {};
 const records=actor.getFlag(SID,FLAG)??{};
 return {[('flags.'+SID+'.'+FLAG)]:{...records,[injury.id]:{kind,stage:'pending',origin:state?.status==='active'&&scene?turn49(state,scene):null}}};
}
export function heatPhase49(actor,injury){
 const record=actor.getFlag?.(SID,FLAG)?.[injury.id];
 if(!heatKind49(injury))return null;
 if(!record)return 'Legacy fire - GM confirms whether still active';
 if(record.stage==='resolved')return 'Fire effect resolved; Critical Injury remains';
 if(record.stage==='due')return 'Resolve now - Maneuver or 2 wounds';
 if(record.stage==='ongoing')return 'Ongoing fire - GM confirms damage and extinguishing';
 return 'Pending fire effect';
}
export async function beginHeat49(actor,state,scene){
 if(!game.user?.isGM||game.user.id!==game.users?.activeGM?.id)return;
 const records=structuredClone(actor.getFlag(SID,FLAG)??{});
 const turn=turn49(state,scene);let changed=false;
 for(const {injury,kind,record} of heatRows49(actor)){
  if(!record||!['pending','due'].includes(record.stage)||record.origin===turn||record.dueTurn===turn)continue;
  records[injury.id]={...record,stage:kind==='sleeve'?'due':'ongoing',dueTurn:turn};
  changed=true;
 }
 if(changed)await actor.update({['flags.'+SID+'.'+FLAG]:records});
}
export function dueSleeve49(actor,state,scene){
 const key=turn49(state,scene);
 return heatRows49(actor).find(r=>r.kind==='sleeve'&&r.record?.stage==='due'&&r.record.dueTurn===key);
}
export function heatAvailable49(actor,state,scene){
 const key=turn49(state,scene);
 return heatRows49(actor).filter(r=>r.record?.stage!=='resolved'&&(!r.record||r.record.stage==='due'&&r.record.dueTurn===key||r.record.stage==='ongoing'));
}
export function findHeat49(actor,id,state,scene){
 return heatAvailable49(actor,state,scene).find(r=>r.injury.id===id);
}
export function heatWounds49(actor,amount,scene=globalThis.canvas?.scene){
 const before=Number(actor.system.wounds?.value),role=actor.system.role;
 if(!Number.isSafeInteger(before)||before<0||!Number.isSafeInteger(amount)||amount<0)throw Error('Invalid Heat injury damage.');
 const minion=role==='minion',threshold=minion?normalizeMinionGroup({...actor.system.minionGroup,wounds:before}).groupWoundThreshold:Number(actor.system.wounds.threshold);
 if(!Number.isFinite(threshold)||threshold<0)throw Error('Invalid wound threshold.');
 const actual=immune47(actor)||damageImmune(actor.system.heroicAbility)?0:amount;
 const absorption=absorbTemporaryWounds(actor,actual,scene);
 const after=Math.min(Math.max(before,threshold*2),before+absorption.remaining);
 const patch={...absorption.patch,'system.wounds.value':after};
 if(minion)patch['system.minionGroup.casualties']=normalizeMinionGroup({...actor.system.minionGroup,wounds:after}).casualties;
 return {patch,damage:after-before,threshold:suffersAutomaticThresholdCritical(role)&&before<=threshold&&after>threshold};
}
export async function commitHeat49(actor,row,state,scene,choice){
 if(!game.user?.isGM||game.users?.activeGM?.id!==game.user.id)throw Error('Active GM required.');
 const live=findHeat49(actor,row.injury.id,state,scene);
 if(!live||live.kind!==row.kind)throw Error('Fire injury changed.');
 const key=turn49(state,scene),old=live.record??{kind:row.kind,stage:row.kind==='sleeve'?'due':'ongoing'};
 const records=structuredClone(actor.getFlag(SID,FLAG)??{});
 const once=row.kind==='sleeve';
 const resolving=['maneuver','extinguished','already','accept'].includes(choice);
 if(once&&!['maneuver','already','accept'].includes(choice)||!once&&!['extinguished','already','apply','covered'].includes(choice))throw Error('Invalid Heat injury choice.');
 if(!once&&!resolving&&old.lastDamageTurn===key)throw Error('Heat damage already reviewed this turn.');
 const amount=choice==='accept'?2:choice==='apply'?(row.kind==='torso'?4:1):0;
 const harm=heatWounds49(actor,amount,scene);
 records[row.injury.id]={...old,stage:resolving?'resolved':'ongoing',lastDamageTurn:key,choice,damage:harm.damage};
 await actor.update({...amount?harm.patch:{},['flags.'+SID+'.'+FLAG]:records});
 if(amount)ui.notifications.info(actor.name+' - '+harm.damage+' Heat wounds applied.');
 if(harm.threshold)ui.notifications.warn(actor.name+' - Wound threshold exceeded. GM: resolve threshold Critical.');
 return harm.damage;
}
