import {configuredRegeneration,regenerationDecision} from './npc-ability-rules-v2052.js';
import {talentRank} from './recovery-talents-v1881.js';
const SID='genesys-vtt';
function authority(){if(!game.user?.isGM||game.users?.activeGM?.id!==game.user.id)throw Error('Active GM required for NPC abilities.');}
const running=new Set();
export async function beginNpcTurn(actor,state,scene){
 if(!actor||running.has(actor.uuid))return false;
 running.add(actor.uuid);try{return await beginTurn(actor,state,scene);}finally{running.delete(actor.uuid);}
}
async function beginTurn(actor,state,scene){
 authority();
 if(!actor || state.status!=='active' || state.activeActorRef!==actor.uuid || !['rival','nemesis'].includes(actor.system?.role))return false;
 if(configuredRegeneration(actor)){
  const decision=regenerationDecision(actor,state,scene);if(!decision)return false;
  authority();
  await actor.update({'system.wounds.value':decision.after,[`flags.${SID}.npcRegeneration2052`]:{key:decision.key,abilityId:decision.ability.id,blocked:decision.blocked,before:decision.before,after:decision.after},[`flags.${SID}.npcRegenSuppression2052`]:null});
  return true;
 }
 if(!talentRank(actor,'terrinoth-npc:ogre-regeneration'))return false;
 const entry=state.entries.find(e=>e.actorRef===actor.uuid);
 if(!entry || entry.encounterStatus && entry.encounterStatus!=='active')return false;
 const encounterId=String(scene.getFlag(SID,'ruleEncounterId')??'');
 if(!encounterId)throw Error('NPC regeneration needs a tracked encounter.');
 const key=`${state.round}:${state.turnNumber}:${state.activeActivationId}`;
 const old=actor.getFlag(SID,'npcTurnRecovery');
 const completed=old?.encounterId===encounterId&&old.sceneId===scene.id ? old.completed : [];
 if(completed.includes(key))return false;
 const before=Number(actor.system.wounds?.value);
 if(!Number.isSafeInteger(before)||before<0)throw Error('Invalid NPC wounds.');
 authority();
 await actor.update({'system.wounds.value':Math.max(0,before-3),[`flags.${SID}.npcTurnRecovery`]:{encounterId,sceneId:scene.id,completed:[...completed,key],last:{before,after:Math.max(0,before-3)}}});
 return true;
}
Hooks.once('ready',()=>Object.defineProperty(game,'genesysNpcAbilities',{configurable:true,value:Object.freeze({beginTurn:beginNpcTurn})}));
