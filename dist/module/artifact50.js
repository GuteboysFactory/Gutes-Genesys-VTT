// GM-local native binding. No shared flag, item name or content ID proves ownership.
const SID='genesys-vtt',TOME='adventurers-tome';
const native='trueblood-sword';
const scopes=Object.freeze(['flames48','judgment48','radiance48','protection48']);
const flag=(i,k)=>i?.getFlag?.(SID,k)??i?.flags?.[SID]?.[k];
const active=()=>!!globalThis.game?.world?.id&&game.user?.isGM===true&&game.users?.activeGM?.id===game.user.id;
const id=v=>typeof v==='string'&&v.length>0&&v.length<=250;
export const reservedSword50=i=>i?.type==='weapon'&&([native,native+'-dormant'].includes(flag(i,'contentId'))||String(i.name??'').trim().toLowerCase()==='trueblood sword'||String(i.system?.provenance?.sourceId??'').includes(native));
function actualActor(a){
 if(!a?.uuid)return false;
 return a.isToken?game.genesysVtt?.initiative?.resolveActorRef?.(a.uuid)===a:game.actors?.get(a.id)===a&&a.uuid==='Actor.'+a.id;
}
function physical(i){
 const s=i?.system,q=s?.qualities;
 return i?.type==='weapon'&&s?.skillId==='melee-light'&&s.attackMode==='melee'&&['auto','one-handed'].includes(s.engagedProfile)&&s.damageCharacteristic==='brawn'&&s.damage===6&&s.critical===2&&s.range==='engaged'&&s.encumbrance===3&&s.hardPoints===2&&s.price===0&&(!s.damageType47||s.damageType47==='core')&&Array.isArray(q)&&q.length===3&&[['defensive',1],['pierce',1],['unwieldy',3]].every(([id,rank])=>q.some(x=>x.id===id&&x.rank===rank));
}
function provider(){
 const m=game.modules?.get(TOME),g=m?.api?.genesys,p=g?.privateArtifact;
 return m?.active&&g?.hasCapability?.('privateArtifactV1')===true&&p?.version===1&&typeof p.resolveBinding==='function'?p:null;
}
export function grant50(a,i){
 try{
  if(!active()||!reservedSword50(i)||!actualActor(a)||a.items?.get?.(i.id)!==i||i.parent!==a||i.uuid!==a.uuid+'.Item.'+i.id||!physical(i)||flag(i,'dropped')||flag(i,'carried')===false||flag(i,'adversaryReference')||Number(a.getFlag?.(SID,'itemDamage')?.[i.id]??0)>=3)return null;
  const p=provider(),b=p?.resolveBinding(Object.freeze({worldId:game.world.id,actorUuid:a.uuid,itemUuid:i.uuid}));
  if(!b||b.status!=='ok'||b.worldId!==game.world.id||b.nativeContentId!==native||b.canonicalSourceVerified!==true||b.itemUuid!==i.uuid||b.bearerActorUuid!==a.uuid||!id(b.instanceId)||!id(b.ownerActorUuid)||!id(b.revision)||b.stageApproved!==true||b.unique!==true)return null;
  let allowed;
  if(b.normalImprint===true&&b.ownerActorUuid===a.uuid)allowed=[...scopes];
  else{
   const x=b.exceptionalGrant;
   if(!x||x.extraordinary!==true||x.iomedaeConsent!==true||x.approvedBy!==game.user.id||x.revoked!==false||!id(x.grantId)||!Array.isArray(x.scope)||!x.scope.length||!x.scope.every(s=>scopes.includes(s))||!(x.untilRevoked===true&&x.expiresAt==null||Number.isSafeInteger(x.expiresAt)&&x.expiresAt>Date.now()))return null;
   allowed=scopes.filter(s=>x.scope.includes(s));
  }
  return Object.freeze({allowed:Object.freeze(allowed),key:JSON.stringify([game.world.id,game.user.id,b.instanceId,b.revision,b.ownerActorUuid,a.uuid,i.uuid,b.exceptionalGrant?.grantId??'',allowed]),actor:a,item:i,provider:p});
 }catch{return null}
}
export const hasDivine50=(a,i,scope)=>grant50(a,i)?.allowed.includes(scope)===true;
const strikes=new Map();
for(const hook of ['adventurersTomeVaultLockChanged','adventurersTomePrivateNotesChanged','adventurersTomeVaultContentChanged','updateUser','deleteUser','canvasTearDown','closeGame'])Hooks.on(hook,()=>strikes.clear());
globalThis.addEventListener?.('pagehide',()=>strikes.clear());
function same(a,b){return !!a&&!!b&&a.key===b.key&&a.provider===b.provider&&a.actor===b.actor&&a.item===b.item}
export function rememberStrike50(state,a,i,t,start){
 const fresh=grant50(a,i);
 if(!state?.blade48||!same(start,fresh)||i.system.equipped!==true||!actualActor(t)){if(state)state.blade48=null;return false}
 const allowed=fresh.allowed.filter(s=>s!=='protection48');
 if(!allowed.length){state.blade48=null;return false}
 state.blade48.allowed=allowed;
 strikes.set(state.id,{grant:fresh,target:t});
 while(strikes.size>250)strikes.delete(strikes.keys().next().value);
 return true;
}
export function validStrike50(c,a,t,scope){
 const s=strikes.get(c?.id);
 return !!s&&s.grant.actor===a&&s.target===t&&actualActor(t)&&c.attackerUuid===a.uuid&&c.targetUuid===t.uuid&&s.grant.item.system.equipped===true&&c.blade48?.allowed?.includes(scope)&&same(s.grant,grant50(a,s.grant.item))&&s.grant.allowed.includes(scope);
}
Hooks.once('ready',()=>{game.genesysNativeArtifactV1=Object.freeze({version:1,capability:'trueblood-binding',status(a,i){const g=grant50(a,i);return g?{status:'authorized',allowed:[...g.allowed]}:{status:'dormant'}}})});
