import {readSceneInitiativeState as read,resolveInitiativeActorReference as resolve,standOption,standUp,condition49,getSceneTurnActionEligibility} from '../initiative-service.js';
import {statuses,escape18 as esc} from '../status-2018.js';
import {burnAwaitingTick49} from '../rules47.js';
import {dueSleeve49,heatAvailable49,heatRows49,turn49} from '../heat-turn49.js';
let timer,last='',dialog,busy=false;
function context(){
 const scene=globalThis.canvas?.scene,s=scene&&canvas.ready&&read(scene);
 const a=s?.status==='active'&&s.activeActorRef&&resolve(s.activeActorRef);
 return {scene,s,a,key:a?turn49(s,scene):''};
}
function allowed(a,s,force){
 const pc=s.entries.find(e=>e.actorRef===s.activeActorRef)?.side==='pc';
 const owners=pc?Array.from(game.users.contents??game.users).filter(u=>u.active&&!u.isGM&&a.testUserPermission?.(u,'OWNER')):[];
 const who=owners.find(u=>u.character?.uuid===a.uuid)??owners[0]??game.users.activeGM;
 return who?.id===game.user.id||force&&game.users.activeGM?.id===game.user.id;
}
function actions(a,s,scene){
 const list=[],add=(label,choice)=>list.push({label,choice});
 const heat=heatAvailable49(a,s,scene),due=dueSleeve49(a,s,scene);
 for(const row of heat.filter(x=>x.kind==='sleeve'&&(!due||x.injury.id===due.injury.id))){
  const prefix=row.record?'Sleeve on Fire':'Sleeve on Fire (legacy review)';
  if(getSceneTurnActionEligibility(a,'maneuver',scene,true).allowed)add(prefix+' - put out sleeve (1 maneuver)',{kind:'sleeve',injuryId:row.injury.id,choice:'maneuver'});
  add(prefix+' - accept 2 wounds',{kind:'sleeve',injuryId:row.injury.id,choice:'accept'});
  add(prefix+' - already resolved (GM confirms)',{kind:'sleeve',injuryId:row.injury.id,choice:'already'});
 }
 if(due)return list;
 const stand=standOption(a,scene);
 if(stand)add(stand,{kind:'stand',label:stand});
 const canAct=getSceneTurnActionEligibility(a,'action',scene).allowed;
 if(a.getFlag('genesys-vtt','burn47')?.remaining&&canAct){
  add('Extinguish Burn - hard ground / Average (1 action)',{kind:'burn',surface:'hard'});
  add('Extinguish Burn - soft ground / Easy (1 action)',{kind:'burn',surface:'soft'});
 }
 for(const row of heat.filter(x=>x.kind!=='sleeve')){
  const name=row.kind==='torso'?'Torso Ablaze':'Fire!';
  if(row.record?.lastDamageTurn!==turn49(s,scene)){
   add(name+' - apply '+(row.kind==='torso'?4:1)+' wounds (GM confirms)',{kind:'heat-damage',injuryId:row.injury.id,choice:'apply'});
   add(name+' - damage already covered (GM confirms)',{kind:'heat-damage',injuryId:row.injury.id,choice:'covered'});
  }
  if(canAct){
   add(name+' - extinguish, hard ground / Average (1 action)',{kind:'heat-fire',injuryId:row.injury.id,surface:'hard'});
   add(name+' - extinguish, soft ground / Easy (1 action)',{kind:'heat-fire',injuryId:row.injury.id,surface:'soft'});
  }
  add(name+' - already extinguished (GM confirms)',{kind:'heat-damage',injuryId:row.injury.id,choice:'already'});
 }
 return list;
}
async function check(force=false){
 const c=context(),{scene,s,a,key}=c;
 if(key!==last&&dialog){dialog.close?.();dialog=null}
 if((!force&&key===last)||busy)return;
 if(a&&!force&&(burnAwaitingTick49(a,s,scene)||heatRows49(a).some(r=>r.record?.stage==='pending'&&r.record.origin!==key)))return;
 last=key;
 if(!a||!allowed(a,s,force)||(!force&&game.settings?.get?.('genesys-vtt','reminders19')===false))return;
 busy=true;
 try{
  while(context().key===key){
   const current=read(scene),rows=statuses(a).filter(x=>x.prompt&&(force||x.k!=='critical'||game.settings?.get?.('genesys-vtt','critReminders19')!==false));
   const opts=actions(a,current,scene);
   if(!rows.length&&!opts.length){if(force)ui.notifications.info('No active conditions or condition actions.');break}
   const prone=rows.some(x=>x.k==='prone'),pending=dueSleeve49(a,current,scene);
   let content='<section class="gr-window reminder18"><div class="gr-heading"><div><b>'+esc(a.name)+'</b><small>Your turn - Round '+current.round+'</small></div></div>'+
     rows.map(x=>'<article><strong><i class="fa-solid fa-'+x.icon+'"></i> '+esc(x.name)+'</strong><small>'+esc(x.detail)+'</small></article>').join('');
   if(a.getFlag('genesys-vtt','burn47')?.remaining)content+='<p>Ground: use an Action and Coordination. Water: ask the GM to confirm actual immersion using the manual extinguish control.</p>';
   if(pending)content+='<p>Resolve Sleeve on Fire before other actions. The Critical remains until healed.</p>';
   if(opts.length>1)content+='<label>Condition action<select name="condition49">'+opts.map((x,i)=>'<option value="'+i+'">'+esc(x.label)+'</option>').join('')+'</select></label>';
   content+='</section>';
   const buttons=[{action:'continue',label:pending?'Close - unresolved':prone?'Remain Prone / Continue':a.getFlag('genesys-vtt','burn47')?.remaining?'Continue (remain burning)':'Continue',callback:()=>null}];
   if(opts.length)buttons.unshift({action:'perform',label:opts.length===1?opts[0].label:'Perform selected action',callback:(_e,_b,d)=>opts.length===1?0:Number(d.element.querySelector('[name=condition49]').value)});
   const choice=await foundry.applications.api.DialogV2.wait({window:{title:'Your turn - Conditions & Critical Injuries'},position:{width:520},content,buttons,rejectClose:false,render:(_e,d)=>{dialog=d}});
   dialog=null;
   if(choice==null||!opts[choice]||context().key!==key)break;
   try{
    const selected=opts[choice].choice;
    if(selected.kind==='stand')await standUp(a,selected.label,scene);
    else await condition49(a,selected,scene);
   }catch(error){ui.notifications.warn(error.message);break}
  }
 }finally{busy=false;dialog=null;if(context().key!==last)schedule()}
}
export function reopenConditions49(){return check(true)}
function schedule(){clearTimeout(timer);timer=setTimeout(()=>void check().catch(e=>ui.notifications.warn(e.message)),240)}
for(const event of ['ready','canvasReady','updateScene','updateActor','userConnected'])Hooks.on(event,schedule);
Hooks.on('canvasTearDown',()=>{clearTimeout(timer);dialog?.close?.();dialog=null;last=''});
