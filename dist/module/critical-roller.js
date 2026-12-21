import {createGenesysChat} from './chat21.js';
const SID='genesys-vtt', setting='criticalRoller',waiting=new Map();
globalThis.Hooks?.once?.('init',()=>game.settings.register(SID,setting,{
 name:'Critical Injury · Who rolls the d100?',scope:'world',config:true,type:String,default:'victim',
 hint:'Combat cards require a click. Automatic assigns the combat button to the GM. Other requests can time out after 60 seconds.',
 choices:{victim:'Players · injured first, then attacker',attacker:'Players · attacker first, then injured',received:'Injured player only, otherwise GM',caused:'Attacking player only, otherwise GM',gm:'GM always',auto:'Automatic'}
}));
export function roller(mode,target,source,users){
 const owner=a=>{
  if(!a)return;
  const list=Array.from(users.contents??users).filter(u=>u.active&&!u.isGM&&a.testUserPermission?.(u,'OWNER'));
  return list.find(u=>u.character?.uuid===a.uuid)??list[0];
 };
 const candidates={victim:[target,source],attacker:[source,target],received:[target],caused:[source],gm:[]}[mode];
 return candidates?.map(owner).find(Boolean)??(candidates?users.activeGM:null);
}
const send=data=>createGenesysChat(data);
const valid=d=>Number.isInteger(d)&&d>=1&&d<=100;
async function ask(who,expires){
 const api=foundry.applications.api.DialogV2;
 let dialog,timer;
 const timeout=new Promise(resolve=>{timer=setTimeout(()=>{resolve(false);dialog?.close?.()},Math.max(0,expires-Date.now()))});
 try{
  const pressed=await Promise.race([timeout,api.wait({
   window:{title:'Critical Injury · d100'},position:{width:370},rejectClose:false,
   content:'<section class="gr-window gr-red"><div class="gr-balance"><i class="fa-solid fa-heart-crack"></i> Critical Injury</div><p>'+({victim:'Your character suffered a Critical Injury.',attacker:'Your character caused a Critical Injury.',gm:'Roll for a Critical Injury.'})[who]+'</p><small>Modifiers are added after the roll. Close for an automatic roll.</small></section>',
   render:(_e,d)=>{dialog=d},buttons:[{action:'roll',label:'Roll d100',callback:()=>true},{action:'auto',label:'Automatic',callback:()=>false}]
  })]);
  if(!pressed||Date.now()>=expires)return null;
  const RollClass=globalThis.Roll??foundry.dice.Roll;
  return await new RollClass('1d100').evaluate();
 }finally{clearTimeout(timer)}
}
globalThis.Hooks?.on?.('createChatMessage',async(m,_options,uid)=>{
 const f=m.flags?.[SID]?.criticalD100;
 if(!f||f.to!==game.user.id||m.author?.id!==uid||!m.whisper?.includes(game.user.id))return;
 if(f.reply){
  const job=waiting.get(f.reply);
  if(!job||job.from!==uid||Date.now()>=job.until)return;
  const r=m.rolls?.[0];
  if(f.pass)job.finish(null);
  else if(r?.formula==='1d100'&&valid(r.total))job.finish(r.total);
  return;
 }
 if(!['victim','attacker','gm'].includes(f.who)||!Number.isFinite(f.until)||f.until<=Date.now()||f.until>Date.now()+65000)return;
 if(!game.users.get(uid)?.isGM&&!game.user.isGM)return;
 try{
  const roll=await ask(f.who,f.until);
  if(Date.now()>=f.until)return;
  await send({whisper:[uid,game.user.id],content:roll?'Critical Injury · d100 · '+roll.total:'Critical Injury · Automatic',rolls:roll?[roll]:[],flags:{[SID]:{criticalD100:{to:uid,reply:f.id,pass:!roll}}}});
 }catch(e){console.warn('Critical Injury request failed',e)}
});
export async function criticalDie(target,sourceUuid){
 if(!globalThis.game?.settings?.get||!game.users||!game.user)return null;
 try{
  const mode=game.settings.get(SID,setting);
  if(!mode||mode==='auto')return null;
  const source=sourceUuid?await foundry.utils.fromUuid(sourceUuid):null;
  let u=roller(mode,target,source,game.users);
  if(!game.user.isGM&&u&&u.id!==game.user.id&&!u.isGM)u=game.users.activeGM;
  if(!u)return null;
  const who=u.isGM?'gm':target.testUserPermission?.(u,'OWNER')?'victim':'attacker';
  const until=Date.now()+60000;
  if(u.id===game.user.id){
   const roll=await ask(who,until);
   if(!roll)return null;
   try{await send({content:'Critical Injury · d100 · '+roll.total,rolls:[roll],whisper:[...new Set([u.id,game.users.activeGM?.id].filter(Boolean))]})}catch(e){console.warn(e)}
   return roll.total;
  }
  const id=foundry.utils.randomID();
  return await new Promise(resolve=>{
   const finish=n=>{clearTimeout(timer);waiting.delete(id);if(!n)ui.notifications.info('Critical Injury · automatic d100');resolve(n)};
   const timer=setTimeout(()=>finish(null),60000);
   waiting.set(id,{from:u.id,finish,until});
   send({whisper:[game.user.id,u.id],content:'Critical Injury · d100 requested',flags:{[SID]:{criticalD100:{id,to:u.id,who,until:until-2000}}}}).catch(()=>finish(null));
  });
 }catch(e){console.warn('Critical Injury · using automatic roll',e);return null}
}
