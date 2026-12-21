import {painkillerHealing,painkillerState} from './painkillers-v1885.js';
import {runPatientRecovery} from './recovery-patients-v1887.js';
import {talentRank} from './recovery-talents-v1881.js';
const SID='genesys-vtt',FLAG='pendingPotion50';
const accepted=new Set(['healing-elixir','health-elixir','painkiller','painkillers','rot-equipment:healing-elixir','rot-equipment:health-elixir','core-equipment:painkiller','core-equipment:painkillers']);
const flag=(i,k)=>i?.getFlag?.(SID,k)??i?.flags?.[SID]?.[k];
function authority(){if(!game.user?.isGM||game.users?.activeGM?.id!==game.user.id)throw Error('Active GM required.');}
export function dose50(i){
 return i?.type==='gear'&&Number.isSafeInteger(i.system?.quantity)&&i.system.quantity>0&&!flag(i,'dropped')&&flag(i,'carried')!==false&&(accepted.has(flag(i,'contentId'))||accepted.has(i.system?.provenance?.sourceId));
}
export function potionOptions50(actor){
 if(actor?.system?.role!=='pc')return [];
 return Array.from(actor.items?.contents??actor.items??[]).filter(dose50);
}
export function potionNext50(actor){return painkillerHealing(painkillerState(actor).uses,talentRank(actor,'core-talent:painkiller-specialization'));}
export function potionView50(actor,scene){
 if(!actor||actor.system.role!=='pc'||!game.user?.isGM&&!actor.isOwner)return null;
 const marker=scene?.getFlag(SID,'potion50'),job=flag(actor,FLAG);
 if(job||marker?.pending&&marker.actorRef===actor.uuid)return {resume:true,label:'Resume Potion',title:'Resume interrupted dose without spending another maneuver',available:true};
 const items=potionOptions50(actor);if(!items.length)return null;
 const next=potionNext50(actor),quantity=items.reduce((n,i)=>n+i.system.quantity,0);
 return {label:'Potion +'+next,available:next>0&&Number(actor.system.wounds.value)>0,title:quantity+' carried dose(s); next dose heals up to '+next+' Wounds; one Maneuver; daily uses '+painkillerState(actor).uses+'/5',quantity};
}
export async function beginPotion50(actor,itemId,revision,turn,state){
 authority();if(actor.system.role!=='pc')throw Error('Quick potion use is PC only.');
 const old=painkillerState(actor),item=potionOptions50(actor).find(i=>i.id===itemId);
 if(old.revision!==revision||!item)throw Error('Dose or daily record changed. Reopen the control.');
 if(!potionNext50(actor)||!(Number(actor.system.wounds.value)>0))throw Error('No healing from this dose; use manual GM controls if intended.');
 const job={id:crypto.randomUUID(),actorRef:actor.uuid,itemId:item.id,beforeQty:item.system.quantity,revision,turn,maneuvers:state.turn.maneuversUsed,actionUsed:state.turn.actionUsed,healing:potionNext50(actor)};
 await actor.update({[`flags.${SID}.${FLAG}`]:job});if(flag(actor,FLAG)?.id!==job.id)throw Error('Dose reservation was not saved.');return job;
}
export async function finishPotion50(actor,job){
 authority();const old=painkillerState(actor);
 if(old.last?.id===job.id&&!flag(actor,FLAG))return old;
 if(flag(actor,FLAG)?.id!==job.id||old.revision!==job.revision)throw Error('Pending dose record changed; GM review required.');
 const item=actor.items.get?.(job.itemId)??Array.from(actor.items).find(i=>i.id===job.itemId);
 if(!item)throw Error('The saved dose is missing. Restore the item before resuming.');
 if(flag(item,'lastPotionUse50')!==job.id){
  if(!dose50(item)||item.system.quantity!==job.beforeQty)throw Error('Saved dose quantity changed; reconcile before resuming.');
  await item.update({'system.quantity':job.beforeQty-1,[`flags.${SID}.lastPotionUse50`]:job.id});
 }
 if(flag(item,'lastPotionUse50')!==job.id||item.system.quantity!==job.beforeQty-1)throw Error('Dose consumption was not saved; resume after reconciliation.');
 const before=Number(actor.system.wounds.value);if(!Number.isSafeInteger(before)||before<0)throw Error('Invalid wounds.');
 const after=Math.max(0,before-job.healing),record={...old,uses:old.uses+1,revision:old.revision+1,last:{id:job.id,operation:'quick-use',providerRef:actor.uuid,healing:job.healing,before,after,timestamp:Date.now(),userId:game.user.id}};
 authority();await actor.update({'system.wounds.value':after,[`flags.${SID}.painkillers`]:record,[`flags.${SID}.${FLAG}`]:null});if(painkillerState(actor).last?.id!==job.id||flag(actor,FLAG))throw Error('Healing was not saved; resume dose.');return record;
}
// Calendar confirmation is an explicit GM decision, never an automatic real-time or session reset.
export async function resetPotionDay50(actor,dayKey){
 return runPatientRecovery(actor,async()=>{
  authority();if(!actor||actor.system.role!=='pc'||flag(actor,FLAG))throw Error('Finish pending potion uses before resetting the rules day.');
  const old=painkillerState(actor);if(old.dayResetKey50===dayKey)return old;
  const record={...old,uses:0,revision:old.revision+1,dayResetKey50:dayKey,last:{operation:'reset',previousUses:old.uses,timestamp:Date.now(),userId:game.user.id}};
  await actor.update({[`flags.${SID}.painkillers`]:record});return record;
 });
}
Hooks.on('preUpdateActor',(_a,changes)=>{if(!game.user?.isGM&&Object.keys(foundry.utils.flattenObject(changes)).some(k=>/^flags\.genesys-vtt\.(-=)?(pendingPotion50|painkillers)(\.|$)/.test(k)))return false;});
Hooks.on('preUpdateItem',(_i,changes)=>{if(!game.user?.isGM&&Object.keys(foundry.utils.flattenObject(changes)).some(k=>/^flags\.genesys-vtt\.(-=)?lastPotionUse50(\.|$)/.test(k)))return false;});
