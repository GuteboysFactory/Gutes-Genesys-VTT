import {ready} from './equipment-state.js'
import {modal,esc} from './talents26.js'
import {rollNarrativePool} from '../domain/dice/index.js'
import {createPendingCombatResolution,buildCombatCommitPlan} from '../domain/combat/index.js'
import {postProtected} from './privacy27.js'
const sid='genesys-vtt',flag='protectedMelee30'
let session
function gm(){return game.user?.isGM&&game.user.id===game.users.activeGM?.id}
function require30(ok){if(!ok)throw Error('Protected attack unavailable. Check the GM connection, owner and turn.')}
function turnKey(scene,state){
 return JSON.stringify([game.world.id,scene.id,scene.getFlag(sid,'ruleEncounterId')||'',state.round,state.turnNumber,state.activeActivationId,state.activeActorRef])
}
function valid(s,a){
 return s.status==='active'&&s.roundPhase!=='end-round'&&!s.turn?.actionUsed&&a?.system?.role==='pc'&&s.activeActorRef===a.uuid&&s.entries.some(e=>e.side==='pc'&&e.actorRef===a.uuid&&e.encounterStatus==='active'&&!e.pendingRoll)
}
function allowedWeapon(i,a){
 return i?.type==='weapon'&&['melee-light','melee-heavy','melee'].includes(i.system.skillId)&&i.system.range==='engaged'&&ready(i,a)&&!i.system.qualities?.some(q=>['stun-damage'].includes(q.id))
}
function isolated(uuid,name){
 const id=uuid.split('.')[1]
 return !game.actors.get(id)&&!game.actors.contents.some(a=>a.uuid===uuid||a.name===name)&&
 !game.scenes.contents.some(s=>Array.from(s.tokens??[]).some(t=>t.actorId===id||t.actor?.uuid===uuid)||JSON.stringify(s.flags?.[sid]??{}).includes(uuid))
}
export async function connect30(){
 require30(gm()&&location.origin==='http://localhost:30000')
 const scene=canvas.scene
 const api=await import('./initiative-service.js')
 const state=api.readSceneInitiativeState(scene),a=api.resolveInitiativeActorReference(state.activeActorRef)
 require30(valid(state,a)&&!a.isToken)
 const code=await modal('GM · Protected melee','<p>Test world only. Confirm an engaged private target for '+esc(a.name)+' on this turn. No NPC document or token may be present.</p><label>GM code<input type="password" autocomplete="off" required pattern="[a-f0-9]{64}"></label>',null,el=>el.querySelector('input').value,'Allow this turn')
 if(!code)return
 const post=async(op,body={})=>{
  require30(gm())
  const r=await fetch('http://127.0.0.1:41730/'+op,{method:'POST',credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',headers:{Authorization:'Bearer '+code,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(4500)})
  require30(r.ok);return r.json()
 }
 const target=await post('status')
 if(!isolated(target.uuid,target.name))throw Error('Private NPC is still present in the world. Use a clean test copy.')
 const turn=turnKey(scene,state)
 const {ticket}=await post('offer',{turn})
 require30(gm()&&canvas.scene===scene&&api.readSceneInitiativeState(scene).revision===state.revision&&target.active)
 session={ticket,post,turn}
 await scene.setFlag(sid,flag,{ticket,revision:state.revision})
 ui.notifications.info('Protected melee available for this PC turn.')
}
export function mount30(root,state,a,request){
 const scene=globalThis.canvas?.scene,offer=scene?.getFlag?.(sid,flag)
 if(!offer?.ticket||offer.revision!==state.revision||!valid(state,a)||game.user.isGM||!a.isOwner||a.isToken)return
 const host=root.querySelector('.gv-pop');if(!host||host.querySelector('.gv-private30'))return
 const box=document.createElement('div');box.className='gv-private30'
 const weapons=Array.from(a.items.contents??a.items).filter(i=>allowedWeapon(i,a))
 box.innerHTML='<span>Unknown figure · Engaged</span><select aria-label="Melee weapon">'+weapons.map(w=>'<option value="'+esc(w.id)+'">'+esc(w.name)+'</option>').join('')+'</select><button type="button">Attack</button>'
 const b=box.querySelector('button')
 if(!weapons.length){b.disabled=true;b.textContent='Equip a melee weapon'}
 b.onclick=async()=>{
  if(b.disabled)return
  b.disabled=true
  try{await request(a,box.querySelector('select').value,offer.ticket,state.revision,scene)}
  catch(e){ui.notifications.warn(e.message);b.disabled=false}
 }
 host.append(box)
}
export async function run30({a,itemId,ticket,scene,userId,read,eligible,consume}){
 const link=session,s=read(),turn=turnKey(scene,s)
 function verify(){
  const user=game.users.get(userId),current=read(),offer=scene.getFlag(sid,flag)
  require30(gm()&&link&&session===link&&ticket===link.ticket&&turn===link.turn&&typeof ticket==='string'&&offer?.ticket===ticket&&offer.revision===s.revision)
  require30(canvas.scene===scene&&current.revision===s.revision&&valid(current,a)&&eligible().allowed&&game.actors.get(a.id)===a)
  require30(user?.active&&!user.isGM&&a.testUserPermission(user,'OWNER')&&(!user.viewedScene||(user.viewedScene.id??user.viewedScene)===scene.id))
  require30(typeof itemId==='string'&&allowedWeapon(a.items.get(itemId),a))
 }
 verify()
 const key={ticket,turn,attempt:crypto.randomUUID()}
 const data=await link.post('target',key)
 const {prepareActorCombatAttack}=await import('./combat-service.js')
 verify()
 require30(isolated(data.uuid,data.name)&&data.active)
 const target={type:'character',uuid:data.uuid,id:data.uuid.slice(6),items:[],system:{role:'nemesis',characteristics:data.characteristics,conditions:[],soak:data.soak,adversaryRank:data.adversary,defense:data.defense,wounds:{value:data.wounds,threshold:data.threshold},strain:{value:data.strain,threshold:0},silhouette:1}}
 const item=a.items.get(itemId),p=prepareActorCombatAttack(a,item,target,'engaged')
 require30(p.attackMode==='melee')
 const result=rollNarrativePool(p.preparedWeaponAttack.check.construction.pool)
 const plan=buildCombatCommitPlan(p,createPendingCombatResolution(p,result))
 require30(!plan.strain)
 const loss=plan.wounds?plan.wounds.after-plan.wounds.before:0
 const audit={userId,pc:a.uuid,itemId,result,loss}
 try{
  await link.post('stage',{...key,loss,audit})
  verify()
  await consume()
  require30(read().turn.actionUsed)
  try{await link.post('commit',key)}catch{await link.post('commit',key)}
 }catch(e){ui.notifications.error('Check private GM database and PC action before continuing. Do not reroll.');throw e}
 session=null
 const content='<p>'+esc(a.name)+' · '+esc(item.name)+' · '+(result.succeeded?'Success':'Failure')+' · '+loss+' Wounds</p>'
 try{await postProtected({content},result,{actor:a,target,kind:'combat'})}
 catch{ui.notifications.warn('Attack saved. Chat failed. Do not roll again.')}
 ui.notifications.info('GM · '+loss+' Wounds applied.')
 return true
}
