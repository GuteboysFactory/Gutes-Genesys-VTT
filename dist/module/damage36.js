import {immune47} from './rules47.js';
import {state31} from './encounter31.js'
import {regular32} from './access32.js'
import {createPendingCombatResolution,buildCombatCommitPlan} from '../domain/combat/index.js'
import {damageImmune} from '../domain/heroic/primary-effects.js'
const sid='genesys-vtt'
const busy=new Set()
const reviewed=new Map()
function detail(r){return 'Damage '+r.damageBeforeSoak+' − Soak '+r.effectiveSoak+' = '+r.damageAfterSoak}
function saveDetail(m,plan){
 const key=game.user.id+':'+m.id
 reviewed.set(key,detail(plan.resolution))
 if(reviewed.size>100)reviewed.delete(reviewed.keys().next().value)
}
const keyOK=k=>typeof k==='string'&&/^[a-f0-9-]{36}$/.test(k)
const check=(v)=>{if(!v)throw Error('Attack or encounter changed. Check the target before applying damage.')}
const activeGM=()=>game.user?.isGM&&game.user.id===game.users?.activeGM?.id
const entry=(s,a,side)=>s?.entries?.find(e=>e.side===side&&e.actorRef===a?.uuid)
export function hit36(ctx,result){
 if(ctx.kind!=='combat'||!result.succeeded||ctx.actor?.system?.role!=='pc'||!regular32(ctx.target)||!Number.isSafeInteger(ctx.gross36))return
 const amount=ctx.gross36
 if(ctx.applied27)return {amount,status:'resolved'}
 const s=state31(),key=entry(s,ctx.target,'npc')?.portraitKey31
 if(!ctx.item36||ctx.manual36||!keyOK(key)||s?.status!=='active'||!entry(s,ctx.actor,'pc'))return {amount,status:'manual'}
 return {amount,status:'review',key,pc:ctx.actor.uuid,item:ctx.item36,range:ctx.range36,success:result.net.success}
}
function locate(m,resolve){
 const q=m.flags?.[sid]?.hit36,s=state31()
 check(activeGM()&&q?.status==='review'&&keyOK(q.key)&&s?.status==='active'&&/^[a-zA-Z0-9_-]+$/.test(m.id))
 const npc=s.entries.find(e=>e.side==='npc'&&e.portraitKey31===q.key)
 check(npc&&s.entries.some(e=>e.side==='pc'&&e.actorRef===q.pc))
 const a=resolve(q.pc),t=resolve(npc.actorRef),u=game.users.get(m.author?.id??m.author)
 check(u&&a?.system?.role==='pc'&&a.testUserPermission?.(u,'OWNER')&&regular32(t)&&t.isOwner&&!t.testUserPermission?.(u,'OWNER'))
 return {q,a,t}
}
function calculate(m,resolve,api){
 const {q,a,t}=locate(m,resolve)
 const item=a.items.get(q.item)
 check(item?.type==='weapon'&&Number.isSafeInteger(q.success)&&q.success>0&&q.success<=100)
 const prepared=api.prepareActorCombatAttack(a,item,t,q.range)
 const pending=createPendingCombatResolution(prepared,{succeeded:true,net:{success:q.success}})
 check(pending.originalDamage===q.amount)
 if(damageImmune(t.system.heroicAbility)||prepared.profile47?.fire&&immune47(t)){pending.originalDamage=0;pending.damageAfterSoak=0;pending.damageBeforeSoak=0}
 const plan=buildCombatCommitPlan(prepared,pending)
 const signature=JSON.stringify([q,a.uuid,t.uuid,item.name,plan])
 return {t,a,item,pending,prepared,plan,signature}
}
const receipt=(t,m)=>t.getFlag?.(sid,'damageReceipts36')?.[m.id]===true
const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
async function review(m,button,resolve,api){
 const id=m.id
 if(busy.has(id))return
 busy.add(id);button.disabled=true
 try{
  const current=()=>game.messages.get(id)
  let {t,a,item,plan,signature}=calculate(current(),resolve,api)
  if(!receipt(t,m)){
   const r=plan.resolution
   const tracks=[plan.wounds&&'Wounds '+plan.wounds.before+' → '+plan.wounds.after,plan.strain&&'Strain '+plan.strain.before+' → '+plan.strain.after].filter(Boolean).join(' · ')
   const accept=await foundry.applications.api.DialogV2.wait({window:{title:'Review damage'},position:{width:420},rejectClose:false,
    content:'<p><b>'+escape(a.name)+' → '+escape(t.name)+'</b></p><p>'+escape(item.name)+' · '+r.baseDamage+' + '+r.success+' successes</p><p>Damage '+r.damageBeforeSoak+' − Soak '+r.effectiveSoak+' = '+r.damageAfterSoak+'</p><p>'+ (tracks||'No damage')+'</p><p>Use current defenses. If already applied manually, cancel.</p>',
    buttons:[{action:'cancel',label:'Cancel',callback:()=>false},{action:'apply',label:'Apply damage',callback:()=>true}]})
   if(accept!==true)return
   const live=calculate(current(),resolve,api)
   check(signature===live.signature&&!receipt(live.t,m))
   const committed=await api.commitPendingCombatResolutionToActor(live.t,live.prepared,live.pending,live.a.uuid,id)
   check(committed.applied&&receipt(live.t,m))
   saveDetail(m,committed.plan)
   if(committed.automaticCritical?.state?.secondaryStatus==='pending')api.scheduleCriticalSecondaryPrompt(live.t,committed.automaticCritical.state.id)
  }
  await current().update({['flags.'+sid+'.hit36.status']:'resolved'})
  button.textContent='Damage resolved';button.disabled=true
 }catch(e){ui.notifications.warn(e.message)}finally{busy.delete(id);if(button.textContent!=='Damage resolved')button.disabled=false}
}
export async function paint36(m,root){
 const q=m.flags?.[sid]?.hit36
 if(!q||m.visible===false||m.isContentVisible===false)return
 const area=root?.querySelector?.('.gv-outcome .gv-folds')
 if(!area)return
 const old=area.parentElement.querySelector('.gv36')
 old?.remove()
 const card=document.createElement('div');card.className='gv36'
 const text=document.createElement('div')
 text.textContent='Damage before soak · '+q.amount
 card.append(text)
 const status=document.createElement('small')
 status.textContent=q.status==='resolved'?'Damage resolved':q.status==='review'?'Awaiting GM review':'GM must apply manually'
 card.append(status);area.before(card)
 if(q.status==='resolved'&&game.user.isGM){
  text.textContent=reviewed.get(game.user.id+':'+m.id)??text.textContent
 }
 if(!activeGM()||q.status!=='review')return
 try{
  const [api,{resolveInitiativeActorReference:resolve}]=await Promise.all([import('./combat-service.js'),import('./initiative-service.js')])
  const {t}=locate(m,resolve)
  const done=receipt(t,m)
  if(!done){
   const {plan}=calculate(m,resolve,api)
   const r=plan.resolution
   text.textContent=detail(r)
  }
  const b=document.createElement('button');b.type='button';b.textContent=done?'Damage applied · Sync card':'Review damage'
  b.onclick=e=>{e.preventDefault();e.stopPropagation();void review(m,b,resolve,api)}
  status.replaceWith(b)
 }catch{status.textContent='Check NPC and weapon manually before applying damage.'}
}
