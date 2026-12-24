import {emptyInitiativeState} from '../domain/initiative/index.js';
import {enabledNpcAbilities,npcConditionImmune,RANGE_BANDS,normalizeNpcAbility} from './npc-ability-rules-v2052.js';
import {prepareActorSkillEngineCheck,rollPreparedActorCheckToChat} from './check-ui.js';
import {getSceneTurnActionEligibility,readSceneInitiativeState,consumeSceneEncounterAction} from './initiative-service.js';
import {getActorSkillDefinitions} from './skills-service.js';
import {makeConditionState} from '../domain/conditions/index.js';
import {protectedActor50} from './protected50.js';
const SID='genesys-vtt',FLAG='npcAbilityUsage2052',running=new Set();
const ref=a=>a?.uuid??a?.id;
const flag=(a,k)=>a?.getFlag?.(SID,k)??a?.flags?.[SID]?.[k];
function authority(){if(!game.user?.isGM||game.users?.activeGM?.id!==game.user.id)throw Error('The active GM resolves creature abilities.');}
function usageKey(scene,state,ability,target){
 if(state.status!=='active'||ability.frequency==='none')return '';
 const encounter=String(scene?.getFlag?.(SID,'ruleEncounterId')??'');
 if(!encounter)return '';
 return JSON.stringify([scene.id,encounter,ability.id,ref(target),...(ability.frequency==='turn'?[state.round,state.turnNumber,state.activeActivationId]:[])]);
}
export function planNpcResistanceAction(actor,abilityId,targets,range,scene=globalThis.canvas?.scene){
 authority();if(protectedActor50(actor))throw Error('Protected Actor resources use the existing private integration.');
 const ability=enabledNpcAbilities(actor,'resistance-check').find(r=>r.id===abilityId);
 if(!ability)throw Error('The ability is disabled or no longer exists.');
 if(!Array.isArray(targets)||!targets.length||targets.length>40||!RANGE_BANDS.includes(range)||RANGE_BANDS.indexOf(range)>RANGE_BANDS.indexOf(ability.range))throw Error('Choose eligible targets within the configured range.');
 const state=scene?readSceneInitiativeState(scene):emptyInitiativeState(),eligibility=scene?getSceneTurnActionEligibility(actor,'action',scene):{allowed:true,outsideEncounter:true};
 if(!eligibility.allowed)throw Error(eligibility.reason||'No Action available.');
 const used=new Set(),usage=flag(actor,FLAG),encounter=String(scene?.getFlag?.(SID,'ruleEncounterId')??'');
 const current=usage?.sceneId===scene?.id&&usage?.encounterId===encounter&&Array.isArray(usage.keys)?usage.keys:[];
 const rows=targets.map(target=>{
  const key=ref(target);if(!key||key===ref(actor)||used.has(key)||protectedActor50(target)||target.isOwner===false&&!game.user.isGM)throw Error('Choose distinct eligible creature targets.');used.add(key);
  if(state.status==='active'&&!state.entries.some(row=>row.actorRef===key&&(row.encounterStatus??'active')==='active'))throw Error('Target is not an active encounter participant.');
  const usageKey52=usageKey(scene,state,ability,target);
  if(usageKey52&&current.includes(usageKey52))throw Error('This target has already been affected by the ability in the configured usage period.');
  const immune=npcConditionImmune(target,ability.condition);
  if(!immune&&!getActorSkillDefinitions(target).some(s=>s.id===ability.skillId))throw Error('The selected resistance skill is not available for '+target.name+'.');
  const prepared=immune?null:prepareActorSkillEngineCheck(target,ability.skillId,{difficulty:ability.difficulty});
  return {target,immune,prepared,key:usageKey52};
 });
 return {ability,state,eligibility,rows,current,encounter};
}
function conditionPatch(target,ability,remaining,source){
 const conditions=(target.system.conditions??[]).map(r=>({...r}));
 const same=conditions.find(r=>r.active!==false&&r.conditionId===ability.condition);
 if(same&&(same.durationType!=='turns'||String(same.sourceId??'').startsWith('critical:')))return null;
 if(same)same.remaining=Math.max(Number(same.remaining??0),remaining);
 else conditions.push(makeConditionState(ability.condition,`npc-ability:${crypto.randomUUID()}`,source,ability.condition==='prone'?{}:{durationType:'turns',remaining}));
 return {'system.conditions':conditions};
}
export async function executeNpcResistanceAction(actor,abilityId,targets,range,scene=globalThis.canvas?.scene,{roll=rollPreparedActorCheckToChat,consume=consumeSceneEncounterAction}={}){
 authority();const id=ref(actor);if(running.has(id))throw Error('This creature ability is already resolving.');running.add(id);
 try{
  const plan=planNpcResistanceAction(actor,abilityId,targets,range,scene),{ability}=plan;
  if(!plan.eligibility.outsideEncounter)await consume(actor,scene);
  // Mark attempted targets before rolling. A failed document/chat write is a manual follow-up, not a free repeat.
  const keys=[...new Set([...plan.current,...plan.rows.map(r=>r.key).filter(Boolean)])];
  if(!plan.eligibility.outsideEncounter&&keys.length)await actor.setFlag(SID,FLAG,{sceneId:scene.id,encounterId:plan.encounter,keys});
  const outcomes=[];
  for(const row of plan.rows){
   const target=row.target;
   if(row.immune){outcomes.push({target:ref(target),immune:true,applied:false});continue;}
   try{
    authority();const prepared=row.prepared;prepared.skillLabel=ability.label+' – '+prepared.skillLabel;
    const {result}=await roll(prepared,target.name,target.id,target);
    if(result.succeeded){outcomes.push({target:ref(target),succeeded:true,applied:false,result});continue;}
    if(npcConditionImmune(target,ability.condition)){outcomes.push({target:ref(target),immune:true,applied:false,result});continue;}
    // If target is currently acting, count its present turn plus the stated future target turns.
    const remaining=ability.turns+(plan.state.activeActorRef===ref(target)?1:0);
    const patch=conditionPatch(target,ability,remaining,`npc-ability:${ability.id}`);
    if(patch)await target.update(patch);
    outcomes.push({target:ref(target),succeeded:false,applied:!!patch,result});
   }catch(error){outcomes.push({target:ref(target),pending:true,applied:false,reason:String(error.message??error)});}
  }
  return {ability,outcomes,actionSpent:!plan.eligibility.outsideEncounter};
 }finally{running.delete(id);}
}

// Runs inside the existing locked quality receipt flow. It spends no extra Action or damage.
export async function resolveNpcHitRider(target,state,spend,{roll=rollPreparedActorCheckToChat}={}){
 authority();
 const q=state.activeQualities?.find(q=>q.id===spend.optionId&&q.effectId==='npc-rider');
 const ability=q&&normalizeNpcAbility(q.ability);
 if(!state.hit||state.targetUuid!==ref(target)||!ability||ability.kind!=='on-hit-resistance'||state.hitProfile?.weaponId!==ability.weaponId||spend.symbol!=='Advantage'||spend.amount!==ability.advantageCost)throw Error('The saved hit does not permit this creature ability.');
 const key=JSON.stringify([state.attackerUuid,ability.id,ability.frequency==='turn'&&q.scope?q.scope:state.id]);
 const old=flag(target,'npcHitRiderJournal2052')??[];
 if(old.includes(key))throw Error('This on-hit ability was already attempted for this target and attacking turn. Check the original result.');
 const immune=npcConditionImmune(target,ability.condition);
 if(!immune&&!getActorSkillDefinitions(target).some(s=>s.id===ability.skillId))throw Error('The resistance skill is unavailable for this target.');
 const prepared=immune?null:prepareActorSkillEngineCheck(target,ability.skillId,{difficulty:ability.difficulty});
 // The journal reserves the attempt before dice, including after reload. The normal quality receipt saves the spent budget and condition together.
 await target.setFlag(SID,'npcHitRiderJournal2052',[...old,key]);
 if(immune){spend.conditionImmune=true;return {};}
 try{
  prepared.skillLabel=ability.label+' – '+prepared.skillLabel;
  const {result}=await roll(prepared,target.name,target.id,target);
  spend.saveSucceeded=!!result.succeeded;
  if(result.succeeded)return {};
  if(npcConditionImmune(target,ability.condition)){spend.conditionImmune=true;return {};}
  const active=globalThis.canvas?.scene?.getFlag?.(SID,'initiativeState')?.activeActorRef;
  const patch=conditionPatch(target,ability,ability.turns+(active===ref(target)?1:0),`npc-rider:${ability.id}`);
  if(patch){spend.conditionId=ability.condition;spend.duration=ability.condition==='prone'?null:ability.turns;}
  return patch??{};
 }catch(error){spend.pending=true;spend.pendingReason=String(error.message??error);return {};}
}