import {absorbPendingWounds} from './item-runtime-v2052.js';
import {damageTypeFromProfile,npcRecoverySuppressionPatch,npcConditionImmune} from './npc-ability-rules-v2052.js';
import {directDamageAdjustment} from './magic-mechanics-v2051.js';
import {setPendingGrossDamage} from '../domain/combat/index.js';
import {magicStrainAmount} from './magic-effect-rules-v1810.js';
import {immune47,attack47,burnPatch47,TRUEBLOOD_BURN} from './rules47.js';
import {normalizeMinionGroup} from '../domain/adversaries/index.js';
import {createPendingCombatResolution,buildCombatCommitPlan,resolveAttackMode} from '../domain/combat/index.js';
import {damageImmune} from '../domain/heroic/primary-effects.js';
import {runPatientRecovery} from './recovery-patients-v1887.js';
import {saveQuality50,readQuality50} from './quality-receipt50.js';
import {protectedActor50} from './protected50.js';
import {makeConditionState} from '../domain/conditions/index.js';
const SID='genesys-vtt';
async function finishReceipt(target,key){
 const records=target.getFlag(SID,'qualitySpends')??{},marker=records[key],receipt=readQuality50(target,key,marker);
 if(!receipt)throw Error('Protected receipt unavailable. Review the already-applied result manually.');
 if(receipt.thresholdCritical&&!receipt.criticalComplete){
  const source=`quality:${key}`;
  if(!(target.system.criticalInjuries??[]).some(i=>i.sourceId===source))await game.genesysCombatRuntime.inflictCriticalInjury(target,{...receipt.attack47,attackerUuid:receipt.state?.attackerUuid,viciousRank:receipt.viciousRank??0},source);
  for(const injury of target.system.criticalInjuries??[])if(injury.runtimePending)await game.genesysCriticalLifecycle?.inflicted?.(target,injury);
  const completed={...receipt,criticalComplete:true};
  if(marker.protected50)saveQuality50(target,key,completed);
  else await target.update({[`flags.${SID}.qualitySpends`]:{...(target.getFlag(SID,'qualitySpends')??{}),[key]:completed}});
 }
 await game.genesysCriticalLifecycle?.reconcileBleeding?.(target);
 return receipt.state;
}
/** The resource update and post-spend budget share a target receipt; critical follow-up is resumable. */
export function applyQualityEffect(target,state,spend,options={}){return runPatientRecovery(target,()=>applyLocked(target,state,spend,options));}
async function applyLocked(target,state,spend,{itemId}={}){
 if(protectedActor50(target))throw Error('Protected target resources require private commit integration.');
 if(!game.user?.isGM||game.users?.activeGM?.id!==game.user.id)throw Error('The active GM applies weapon quality effects.');
 const receipts=target.getFlag(SID,'qualitySpends')??{};
 const key=`${state.id}:${state.spends.length-1}`,old=receipts[key];
 if(old){if(readQuality50(target,key,old)?.qualityId!==spend.qualityId)throw Error('This result already has a saved quality spend. Reopen the saved outcome or review manually.');return finishReceipt(target,key);}
 const patch={},rank=Number(spend.rank),role=target.system.role;let critical47=null,thresholdCritical=false,viciousRank=0;
 if(spend.qualityId==='sunder'){
  const item=target.items.get(itemId);if(!item||!['weapon','armor','implement'].includes(item.type)||!item.system.equipped)throw Error('Choose a wielded/equipped item.');
  if(item.system.qualities?.some(q=>q.id==='reinforced'))throw Error('Reinforced items are immune to Sunder.');
  const earlier=state.spends.find(s=>s.qualityId==='sunder'&&s.itemId);
  if(earlier&&earlier.itemId!==itemId)throw Error('Repeated Sunder activations must affect the same item.');
  const damage=target.getFlag(SID,'itemDamage')??{},before=Number(damage[itemId]??0);
  if(before>=4)throw Error('This item is already destroyed.');
  patch[`flags.${SID}.itemDamage`]={...damage,[itemId]:before+1};spend.itemId=itemId;spend.condition=['undamaged','minor','moderate','major','destroyed'][before+1];
 }else if(['linked','secondary-hit'].includes(spend.qualityId)){
  const profile=spend.secondary||spend.qualityId==='secondary-hit'?state.secondaryProfile:(state.regularAmmoProfile??state.hitProfile);
  if(!profile)throw Error('Saved weapon profile missing.');
  const runtime=game.genesysCombatRuntime;if(!runtime)throw Error('Combat service is not ready.');
  const snapshot=runtime.actorCombatSnapshot(target),weapon={...profile.weapon,damage:profile.baseDamage,qualities:(profile.weapon?.qualities??[]).filter(q=>!['pierce','breach','stun-damage'].includes(q.id))};
  if(profile.damageTrack==='strain')weapon.qualities.push({id:'stun-damage',rank:1});
  const prepared={preparedWeaponAttack:{weapon},damageCharacteristicValue:0,target:{...snapshot,soak:profile.effectiveSoak,reinforced:false},attackMode:resolveAttackMode(weapon),targetRange:state.targetRange??'engaged'};
  let pending=createPendingCombatResolution(prepared,{net:{success:profile.success}});
  critical47=attack47(profile.profile47,profile.baseDamage);
  const type=damageTypeFromProfile(profile.profile47),adjusted=directDamageAdjustment(target,type,pending.grossDamage);
  pending=setPendingGrossDamage(pending,adjusted.immune?0:adjusted.gross);
  if(!adjusted.immune&&!damageImmune(target.system.heroicAbility)&&!(profile.profile47?.fire&&immune47(target))){
   pending=await runtime.resolveCombatReactionWindow(prepared,pending,target,'pre-soak');
   pending=await runtime.resolveCombatReactionWindow(prepared,pending,target,'pre-commit');
  }else {pending.originalDamage=0;pending.damageBeforeSoak=0;pending.damageAfterSoak=0;}
  const absorption=absorbPendingWounds(target,pending);pending=absorption.pending;Object.assign(patch,absorption.patch);
  const plan=buildCombatCommitPlan(prepared,pending);
  if(plan.wounds){patch['system.wounds.value']=plan.wounds.after;if(pending.damageTrack!=='strain'&&pending.damageAfterSoak>0)Object.assign(patch,npcRecoverySuppressionPatch(target,type,Math.min(pending.damageAfterSoak,plan.wounds.after-plan.wounds.before)));}
  if(plan.strain)patch['system.strain.value']=plan.strain.after;
  if(plan.minionGroup)patch['system.minionGroup.casualties']=plan.minionGroup.casualtiesAfter;
  thresholdCritical=role==='pc'&&plan.wounds?.before<=plan.wounds?.threshold&&plan.wounds?.after>plan.wounds?.threshold;
  viciousRank=profile.weapon?.qualities?.find(q=>q.id==='vicious')?.rank??0;
  spend.damage=pending.damageAfterSoak;spend.temporaryWoundsAbsorbed=absorption.absorbed;spend.track=profile.damageTrack;spend.reactions=pending.appliedReactions;
  if(pending.damageAfterSoak>0&&Number(profile.weapon?.critical)>0){state.extraCriticals??=[];state.extraCriticals.push({attack47:critical47,slotId:`hit-${state.spends.length-1}`,label:spend.qualityId==='secondary-hit'?'Secondary hit':'Linked hit',eligible:true,rating:Number(profile.weapon.critical),viciousRank,targetRole:role,pendingActivations:0,resolved:false});}
  if(spend.qualityId==='secondary-hit')state.activeQualities=[...(state.activeQualities??[]),...(state.secondaryQualities??[])];
 }else if(spend.qualityId==='burn'){
  if(!state.hit||state.targetUuid!==target.uuid)throw Error('Burn requires a hit against the selected target.');
  const q=state.activeQualities?.find(q=>q.id===spend.optionId&&(q.effectId??q.id)==='burn');
  const profile=spend.secondary?state.secondaryProfile:state.hitProfile;
  if(!q||!profile||!Number.isSafeInteger(rank)||rank<1||rank!==q.rank||!Number.isSafeInteger(profile.baseDamage))throw Error('Burn profile unavailable.');
  if(profile.profile47?.trueblood48||profile.profile47?.truebloodCap49)throw Error('Trueblood Sword has no ordinary Burn quality.');
  const effective=rank;
  Object.assign(patch,burnPatch47(target,{burn47:effective,base47:profile.baseDamage,burnKind49:profile.profile47?.fire?'fire':'contextual'},'quality:'+key));
  spend.burnApplied=Object.keys(patch).length>0;spend.burnRating=effective;
 }else if(['knockdown','disorient','ensnare','concussive'].includes(spend.qualityId)){
  if(!state.hit||state.targetUuid!==target.uuid)throw Error('This quality requires a hit against the selected target.');
  const q=state.activeQualities?.find(q=>q.id===spend.optionId&&(q.effectId??q.id)===spend.qualityId);
  if(!q||!Number.isSafeInteger(rank)||rank<1||rank!==q.rank)throw Error('Condition quality profile unavailable.');
  const conditionId={knockdown:'prone',disorient:'disoriented',ensnare:'immobilized',concussive:'staggered'}[spend.qualityId];
  const existing=Array.from(target.system.conditions??[]),same=existing.find(c=>c.active!==false&&c.conditionId===conditionId&&c.durationType==='turns');
  if(npcConditionImmune(target,conditionId)){spend.conditionImmune=true;}else if(conditionId==='prone'){
   if(!existing.some(c=>c.active!==false&&c.conditionId==='prone'))existing.push(makeConditionState(conditionId,'quality:'+key,'quality:'+spend.qualityId));
  }else if(same){existing[existing.indexOf(same)]={...same,remaining:Math.max(Number(same.remaining??0),rank)};}
  else existing.push(makeConditionState(conditionId,'quality:'+key,'quality:'+spend.qualityId,{durationType:'turns',remaining:rank}));
  patch['system.conditions']=existing;spend.conditionId=conditionId;spend.duration=conditionId==='prone'?null:rank;
 }else if(spend.qualityId==='npc-rider'){
  const {resolveNpcHitRider}=await import('./npc-ability-action-v2052.js');
  Object.assign(patch,await resolveNpcHitRider(target,state,spend));
 }else if(spend.qualityId==='stun'){
  const track=['minion','rival'].includes(role)?'wounds':'strain';
  const amount=damageImmune(target.system.heroicAbility)?0:magicStrainAmount(target,rank),before=Number(target.system[track].value);
  const threshold=role==='minion'?normalizeMinionGroup({...target.system.minionGroup,wounds:before}).groupWoundThreshold:Number(target.system[track].threshold);
  if(!Number.isSafeInteger(before)||!Number.isSafeInteger(amount))throw Error('Invalid hit resource.');
  patch[`system.${track}.value`]=Math.min(threshold>0?threshold*2:Infinity,before+amount);spend.damage=amount;spend.track=track;
  if(role==='minion')patch['system.minionGroup.casualties']=normalizeMinionGroup({...target.system.minionGroup,wounds:patch['system.wounds.value']}).casualties;
 }else return state;
 spend.manualEffect=!!spend.pending;
 const receipt={qualityId:spend.qualityId,state:structuredClone(state),thresholdCritical,viciousRank,attack47:critical47};
 const attacker=game.genesysVtt?.initiative?.resolveActorRef?.(state.attackerUuid)??game.actors?.get?.(String(state.attackerUuid??'').replace(/^Actor\./,''));
 const hidden=state.protected50||state.hidden37||!!attacker&&attacker.system?.role!=='pc';
 if(hidden)saveQuality50(target,key,receipt);
 patch[`flags.${SID}.qualitySpends`]={...receipts,[key]:hidden?{protected50:true,applied:true}:receipt};
 await target.update(patch);return finishReceipt(target,key);
}
export function itemDamageModifiers(actor,item){
 const stage=Number(actor.getFlag?.(SID,'itemDamage')?.[item.id]??0);
 if(stage>=3)throw Error(stage>=4?'The weapon is destroyed.':'The weapon is major damaged and unusable until repaired.');
 return stage===1?[{id:'item:minor-damage',pool:{add:{setback:1}}}]:stage===2?[{id:'item:moderate-damage',difficultyDelta:1}]:[];
}
Hooks.once('ready',()=>{game.genesysQualityEffects={applyQualityEffect,itemDamageModifiers};});
