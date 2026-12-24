import {offer44,readSelection44,diceSelection44} from './narrative-dice-transfer-v1818.js';
import {send37} from './initiative-service.js'
import {configure,unarmed} from './apps/attack-window.js'
import {regular32} from './access32.js'
import {ready} from './equipment-state.js'
import {actorCheckCharacteristicRuleChoices} from './check-ui.js'
import {rollActorCombatAttackToChat} from './combat-service.js'
import {readNarrativeDiceInbox,applyNarrativeDiceTransfers} from './narrative-dice-transfer-v1818.js'
import {state31} from './encounter31.js'

const inFlight=new Set()
function requireValid(value){if(!value)throw Error('Attack changed. Check the target, turn and weapon.')}
export async function request37(actor,item,target,range,o){
 requireValid(!inFlight.has(actor.uuid)&&(regular32(target)||target?.system.role==='pc'&&!target.token?.hidden))
 const state=state31(),key=state?.entries?.find(e=>e.actorRef===target.uuid)?.portraitKey31
 const input=o.input37??{variant:o.sourceVariant,ammo:o.ammoId,rule:o.sourceId?o.sourceId+'|'+o.ruleId:''}
 const bare=!item.id||item.id==='unarmed'
 inFlight.add(actor.uuid)
 try{
  return await send37('attack37',actor,{key,ref:key?undefined:target.uuid,range,input,
   weapon:bare?null:item.id,stun:bare&&item.system.qualities?.some(q=>q.id==='stun-damage'),
   second:o.secondaryItemId,secondaryStat:o.secondaryCharacteristicOverrideId})
 }finally{inFlight.delete(actor.uuid)}
}
export async function attack37(actor,user,q,scene,state,resolve,pay37){
 const active=state.status==='active'
 const ref=q.key?state31(scene)?.entries?.find(e=>e.side==='npc'&&e.portraitKey31===q.key)?.actorRef:q.ref
 const row=state.entries.find(e=>e.actorRef===ref)
 const target=resolve(row?.actorRef??q.ref)
 requireValid((regular32(target)||target?.system.role==='pc'&&!target.token?.hidden)&&target!==actor&&['engaged','short','medium','long','extreme'].includes(q.range))
 if(active){
  requireValid(state.activeActorRef===actor.uuid&&!state.turn.actionUsed&&state.roundPhase!=='end-round'&&
   row?.encounterStatus==='active'&&!row.pendingRoll&&state.entries.some(e=>e.actorRef===actor.uuid&&e.side==='pc'&&e.encounterStatus==='active'))
 }else{
  requireValid(!q.key&&(target.testUserPermission?.(user,'OBSERVER')||Array.from(scene.tokens??[]).some(t=>!t.hidden&&t.actor?.uuid===target.uuid)))
 }
 const item=q.weapon===null?structuredClone(unarmed):actor.items.get(q.weapon)
 requireValid(item?.type==='weapon'&&ready(item,actor))
 if(q.weapon===null&&q.stun)item.system.qualities.push({id:'stun-damage',rank:1})
 const v=q.input
 requireValid(v&&Object.values(v).every(x=>['number','string','boolean'].includes(typeof x)||x==null))
 let helper
 if(v.helper){
  helper=resolve(v.helper)
  requireValid(active&&helper&&helper!==actor&&helper.testUserPermission(user,'OBSERVER')&&state.entries.some(e=>e.actorRef===helper.uuid&&e.side==='pc'&&!e.pendingRoll&&e.encounterStatus==='active'))
 }
 const opts=configure(actor,item,helper,v,'player')
 if(q.second){
  const second=actor.items.get(q.second)
  requireValid(second?.type==='weapon'&&ready(second,actor))
  if(q.secondaryStat)requireValid(actorCheckCharacteristicRuleChoices(actor,second.system.skillId,{tags:['combat','weapon-attack']}).some(c=>c.characteristicId===q.secondaryStat))
  Object.assign(opts,{secondaryItemId:q.second,secondaryCharacteristicOverrideId:q.secondaryStat,oneHandedConfirmed:true})
 }
 opts.saved44=v.saved44;opts.controller37=user.id
 opts.pay37=pay37
 opts.verifyPool=p=>{
  const inbox=diceSelection44(actor,v.saved44).filter(t=>!t.attackOnly||!t.against||t.against===target.uuid)
  const pool=applyNarrativeDiceTransfers(p.preparedWeaponAttack.check.construction.pool,inbox).pool
  if(v.expected)requireValid(JSON.stringify(pool)===v.expected)
 }
 await rollActorCombatAttackToChat(actor,item,target,q.range,opts)
 return true
}
