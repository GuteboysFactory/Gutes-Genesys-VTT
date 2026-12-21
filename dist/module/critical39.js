import {roller} from './critical-roller.js';
import {eligible31} from './encounter31.js';
const SID='genesys-vtt';
const setting=k=>game.settings.get(SID,k);
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
export function prepare39(r,ctx,visibility){
 if(!r?.positive?.combat?.card39)return r;
 const {actor,target,controller37}=ctx;
 const mode=setting('criticalRoller');
 const owner=visibility==='public'&&setting('critChat19')!=='gm'?
  roller(['victim','attacker','received','caused','gm','auto'].includes(mode)?mode:'victim',target,actor,game.users):null;
 const player=owner&&!owner.isGM?owner:null;
 const pc=player&&[actor,target].find(a=>a.system.role==='pc'&&a.testUserPermission?.(player,'OWNER'));
 const scene=globalThis.canvas?.scene;
 const fallback=visibility==='public'&&controller37&&setting('critChat19')!=='gm'&&!['gm','auto','received'].includes(mode);
 r.roll39={visibility,user:pc?player.id:fallback?controller37:game.user.id,pc:pc?.uuid??(fallback?actor.uuid:''),
  scene:scene?.id,encounter:scene?.getFlag?.(SID,'ruleEncounterId')??null};
 return r;
}
export function buttonData39(r){
 if(!r?.roll39)return;
 const {user,pc}=r.roll39;
 return {user,pc,threshold:r.positive.jobs39?.[0]===-1,rev:r.positive.rev,pending:!!r.positive.jobs39?.length};
}
export function allowed39(ticket){
 return game.user.id===ticket.user||!!game.user.isGM&&!game.users.get(ticket.user)?.active;
}
export async function die39(){
 const Roll=globalThis.Roll??globalThis.foundry?.dice?.Roll;
 if(!Roll)return 1+Math.floor(Math.random()*100);
 const die=await new Roll('1d100').evaluate();
 if(!Number.isInteger(die.total)||die.total<1||die.total>100)throw Error('Invalid d100.');
 return die.total;
}
const running=new Set();
export async function resolve39(r,next,actor,target){
 const index=next.jobs39?.[0],c=next.combat;
 if(!actor||!target||!c?.card39||!Number.isInteger(index)||!c.id||c.targetUuid!==target.uuid||c.attackerUuid!==actor.uuid)throw Error('Critical unavailable.');
 const key=c.id+':'+index;
 if(running.has(key))throw Error('Critical already in progress.');
 running.add(key);
 try{
  const rolling39=r.roll39?.visibility??(c.hidden37?'secret':'public');
  if(index===-1){
   const source='core:wound-threshold:'+c.id;
   const lib=await import('./combat-service.js');
   const prior=target.system.criticalInjuries?.find(i=>i.sourceId===source);
   const injury=prior??(await (await import('./critical-service.js')).inflictCriticalInjury(target,{
    ...c.attack47,attackerUuid:actor.uuid,card39:rolling39,viciousRank:c.critical.viciousRank
   },source)).state;
   if(injury.secondaryStatus==='pending')lib.scheduleCriticalSecondaryPrompt(target,injury.id);
  }else{
   const critical=index?c.extraCriticals?.[index-1]:c.critical;
   const lib=await import('./narrative-spend-service.js');
   if(!critical||!await lib.applyPendingCritical(target,{...c,critical,rolling39}))throw Error('Critical unavailable.');
   if(!index)await game.genesysTerrinothTalents?.impalingStrike?.(actor,target,c);
  }
  next.jobs39.shift();
  next.log.push('Critical Injury · Rolled');
 }finally{running.delete(key)}
}
export async function report39(actor,r,mod){
 const attacker=await Promise.resolve().then(()=>foundry.utils.fromUuid(mod.attackerUuid)).catch(()=>null);
 const mode=setting('critChat19'), users=Array.from(game.users.contents??game.users);
 const secret=mod.card39!=='public'||mode==='gm'||!eligible31(actor)||!eligible31(attacker);
 const whisper=secret?[game.user.id]:mode==='owners'?[...new Set([game.user.id,...users.filter(u=>u.isGM||
  actor.testUserPermission?.(u,'OWNER')||attacker.testUserPermission?.(u,'OWNER')).map(u=>u.id)])]:[];
 const send=(content,whisper)=>foundry.documents.ChatMessage.create({content,whisper,speaker:{alias:'Critical Injury'}});
 const injury=r.injury;
 const content='<section class="genesys-critical-card crit18"><header>Critical Injury</header><strong>'+esc(actor.name)+
 '</strong><p>d100 · '+r.rawRoll+' &nbsp; Modifier '+(r.total-r.rawRoll>=0?'+':'')+(r.total-r.rawRoll)+' &nbsp; Total '+r.total+
 '</p><p><strong>'+esc(injury.name)+'</strong> · '+esc(injury.severity)+'</p><p>'+esc(injury.effect)+'</p></section>';
 if(secret&&game.user.isGM)await (await import('./visibility32.js')).secret32(content,'Critical Injury');
 else await send(content,whisper);
 if(mod.card39==='details'&&mode!=='gm')await send('<section class="genesys-critical-card crit18"><strong>Critical Injury · Resolved</strong></section>',mode==='owners'?users.filter(u=>u.isGM||actor.testUserPermission?.(u,'OWNER')||attacker?.testUserPermission?.(u,'OWNER')).map(u=>u.id):[]);
}
