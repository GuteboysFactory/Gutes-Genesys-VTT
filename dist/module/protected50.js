// RC11 contract: only branded GM-local ephemeral items can supply reviewed stats.
import {grant50} from './artifact50.js';
const TOME='adventurers-tome',skills={melee:'brawn','melee-heavy':'brawn','melee-light':'brawn',brawl:'brawn',ranged:'agility','ranged-light':'agility','ranged-heavy':'agility',gunnery:'agility'};
const chars=['brawn','agility','intellect','cunning','willpower','presence'];
const integer=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
const active=()=>game.user?.isGM===true&&game.users?.activeGM?.id===game.user.id;
export function protectedActor50(a){
 const base=a?.isToken?a.token?.baseActor??game.actors?.get(a.token?.actorId):a;
 return a?.getFlag?.(TOME,'gapProtectedNpc')===true||base?.getFlag?.(TOME,'gapProtectedNpc')===true;
}
export function protectedProvider50(){
 try{const m=game.modules.get(TOME),g=m?.api?.genesys,p=g?.privateAttackV2;
 return active()&&m?.active&&g?.hasCapability?.('privateAttackV2')===true&&p?.version===2&&typeof p.authorize==='function'&&typeof p.valid==='function'?p:null;}catch{return null}
}
const registered=new WeakMap();
export function resolveArtifactAttack50(actor,request,grant){
 if(grant?.artifact?.attackId!==request.attackId||request.range!=='engaged'||grant?.artifact?.damageMode!=='native-item'||typeof grant.artifact.itemUuid!=='string')throw Error('Protected artifact attack unavailable.');
 const item=Array.from(actor.items?.values?.()??actor.items??[]).find(i=>i.uuid===grant.artifact.itemUuid);
 if(!item||item.system.equipped!==true||!grant50(actor,item))throw Error('Authentic equipped artifact binding required.');
 return item;
}
export function bindProtected50(item,actor,target,request,grant,p){
 const s=grant?.attackerProfile,c=s?.characteristics,r=s?.skills;
 if(!active()||protectedProvider50()!==p||!protectedActor50(actor)||protectedActor50(target)||grant?.ready!==true||!s||s.actorUuid!==actor.uuid||s.sourceActorUuid!==request.actorUuid||!['nemesis','rival'].includes(s.role)||typeof s.revision!=='string'||!s.revision||s.approved!==true||!c||!chars.every(k=>integer(c[k],1,6))||!r||!Object.hasOwn(skills,item.system.skillId)||!integer(r[item.system.skillId],0,5)||!integer(s.silhouette,0,10)||p.valid(request.commandId)!==true)throw Error('Reviewed protected NPC stats or ready equipment unavailable.');
 if(request.targetUuid!==target.uuid)throw Error('Protected target reference mismatch.');
 const artifact=!!grant.artifact;
 if(artifact&&resolveArtifactAttack50(actor,request,grant)!==item||!artifact&&(item.id||item.system.damageCharacteristic!=='none'))throw Error('Protected attack must use reviewed fixed damage or authentic artifact.');
 const data=Object.freeze({role:s.role,characteristicId:skills[item.system.skillId],characteristicValue:c[skills[item.system.skillId]],skillRank:r[item.system.skillId],silhouette:s.silhouette,brawn:c.brawn,agility:c.agility});
 registered.set(item,{actor,target,request,p,data,artifact});
 return item;
}
export function protectedStats50(actor,item,target){
 if(protectedActor50(target))throw Error('Protected target: GM reference only until private resource integration is available.');
 if(!protectedActor50(actor))return null;
 const x=registered.get(item);
 if(!active()||!x||x.actor!==actor||x.target!==target||protectedProvider50()!==x.p||x.p.valid(x.request.commandId)!==true||x.artifact&&(!grant50(actor,item)||item.system.equipped!==true))throw Error('Protected NPC: approved private profile required.');
 return x.data;
}
