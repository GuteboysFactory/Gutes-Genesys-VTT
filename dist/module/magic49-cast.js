// M2 QA. Local cast mutex plus existing authoritative encounter action command.
import {magicStrainAmount} from './magic-effect-rules-v1810.js';
import {evaluateActorVoluntaryStrainCost} from './adversary-service.js';
import {getSceneTurnActionEligibility,consumeSceneEncounterAction} from './initiative-service.js';
const running=new Set();
export async function withMagicCast(actor,cast){
 if(!actor||(!game.user?.isGM&&!actor.isOwner))throw Error('Caster ownership required.');
 const ref=actor.uuid??actor.id;
 if(!ref||running.has(ref))throw Error('A spell is already being resolved.');
 running.add(ref);
 try{return await cast()}finally{running.delete(ref)}
}
export async function spendMagicAction(actor,cost){
 const scene=globalThis.canvas?.scene;
 const state=scene?getSceneTurnActionEligibility(actor,'action',scene):{allowed:true,outsideEncounter:true};
 if(!state.allowed)throw Error(state.reason||'Magic requires an available action.');
 const extra=state.outsideEncounter?0:(game.genesysCriticalLifecycle?.actionStrain?.(actor)??0);
 const combined=cost+(cost>0?magicStrainAmount(actor,extra):extra);
 const check=evaluateActorVoluntaryStrainCost(actor,combined);
 if(!check.allowed)throw Error(check.reason||'Cannot pay magic strain.');
 if(!state.outsideEncounter)await consumeSceneEncounterAction(actor,scene);
 const after=evaluateActorVoluntaryStrainCost(actor,cost);
 if(!after.allowed)throw Error(after.reason||'Cannot pay magic strain after spending action.');
}
