import {isWinded} from '../domain/criticals/strain-restriction.js';
import {resolveAttackMode} from '../domain/combat/index.js';
import {normalizeWeaponRuleData} from '../domain/items/index.js';

export function frenzyRanks(actor,item){
 if(!item||resolveAttackMode(normalizeWeaponRuleData(item.system))!=='melee'||isWinded(actor)||actor.system.role==='minion')return 0;
 const talents=Array.from(actor.items?.contents??actor.items??[]).filter(t=>t.type==='talent'&&t.system?.enabled!==false&&
  (/^(?:.*:)?frenzied-attack$/i.test(t.system?.sourceId??t.system?.provenance?.sourceId??'')||/^frenzied attack$/i.test(t.name?.trim())));
 const resource=actor.system[actor.system.role==='rival'?'wounds':'strain'];
 const available=Number(resource?.threshold)-Number(resource?.value)-(globalThis.game?.genesysCriticalLifecycle?.actionStrain?.(actor)??0);
 return Math.max(0,Math.min(Number.isFinite(available)?available:0,5,Math.max(0,...talents.map(t=>Math.trunc(Number(t.system?.rank)||1)))));
}

export async function payAttack(actor,request,scene,state,consume){
 const {story,frenzy,itemId}=request;
 const entry=state.entries.find(e=>e.actorRef===state.activeActorRef);
 if(!entry||state.status!=='active'||state.turn?.actionUsed||scene.getFlag('genesys-vtt','maneuverPayment')?.pending)
  throw Error('Review the active turn before spending resources.');
 const item=itemId===null?{system:{skillId:'brawl',attackMode:'melee'}}:actor.items.get(itemId);
 if(!item||!Number.isInteger(frenzy)||frenzy<0||frenzy>frenzyRanks(actor,item))throw Error('Attack talent or cost changed.');
 const side=entry.side==='pc'?'player':'gm';
 if(story&&story!==side)throw Error('Story Point pool changed.');
 if(!story)return consume(frenzy);
 const points=game.genesysStoryPoints,id='attack-'+foundry.utils.randomID();
 await points.beginCheck(id,{[side]:1});
 let next;
 try{next=await consume(frenzy);}
 catch(error){await points.cancelCheck(id);throw error;}
 await points.finishCheck(id);
 return next;
}
