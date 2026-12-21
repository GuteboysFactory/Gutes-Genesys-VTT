import {isGenesysActor} from '../domain/adversaries/actor-types.js';
import {createGenesysChat} from './chat21.js';
import {assertRecoveryPatient,recoveryPatients,runPatientRecovery} from './recovery-patients-v1887.js';
import {talentRank} from './recovery-talents-v1881.js';
const SID='genesys-vtt';
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
function authority(){if(!game.user?.isGM||game.users?.activeGM?.id!==game.user.id)throw Error('Active GM required.');}
export function painkillerHealing(used,rank){
 if(!Number.isSafeInteger(used)||used<0||!Number.isSafeInteger(rank)||rank<0)throw Error('Invalid use count or talent rank.');
 return used>=5?0:5-used+rank;
}
export function painkillerState(actor){
 const row=actor.getFlag(SID,'painkillers')??{uses:0,revision:0};
 if(!Number.isSafeInteger(row.uses)||row.uses<0||!Number.isSafeInteger(row.revision)||row.revision<0)throw Error('Invalid painkiller record.');
 return row;
}
export async function applyPainkiller(patient,options,scene){
 return runPatientRecovery(patient,()=>applyLocked(patient,options,scene));
}
async function applyLocked(patient,options,scene){
 authority();
 const resolve=game.genesysVtt.initiative.resolveActorRef;
 const state=game.genesysVtt.initiative.sceneState(scene);
 assertRecoveryPatient(patient,scene);
 if(patient.getFlag(SID,'pendingPotion50'))throw Error('Resume the pending quick potion first.');
 const old=painkillerState(patient);
 if(options?.confirmed!==true||options.revision!==old.revision||!['use','reset'].includes(options.operation))throw Error('Patient record changed or confirmation missing. Reopen the panel.');
 let record,update;
 if(options.operation==='reset'){
  record={...old,uses:0,revision:old.revision+1,last:{operation:'reset',previousUses:old.uses,timestamp:Date.now(),userId:game.user.id}};
  update={[`flags.${SID}.painkillers`]:record};
 }else{
  const provider=resolve(options.providerRef);if(!provider||!isGenesysActor(provider))throw Error('Provider unavailable.');
  const before=Number(patient.system.wounds.value);if(!Number.isSafeInteger(before)||before<0)throw Error('Invalid wounds.');
  const rank=talentRank(provider,'core-talent:painkiller-specialization');
  const healing=painkillerHealing(old.uses,rank),after=Math.max(0,before-healing);
  record={...old,uses:old.uses+1,revision:old.revision+1,last:{operation:'use',providerRef:options.providerRef,rank,healing,before,after,timestamp:Date.now(),userId:game.user.id}};
  update={'system.wounds.value':after,[`flags.${SID}.painkillers`]:record};
 }
 authority();await patient.update(update);
 try{await createGenesysChat({speaker:{alias:patient.name},content:options.operation==='reset'?'<p>Painkiller daily-use counter reset by GM.</p>':`<p>Painkiller / healing potion #${record.uses}: wounds ${record.last.before} → ${record.last.after}. Provider specialization rank ${record.last.rank}. Inventory and maneuver were GM-confirmed; Critical Injuries and strain unchanged.</p>`});}catch{ui.notifications.warn('Painkiller record saved; chat failed. Do not repeat this use.');}
 return record;
}
export async function openPainkillers(patientId){
 authority();if(!canvas.scene)throw Error('Open a scene first.');const scene=canvas.scene,resolve=game.genesysVtt.initiative.resolveActorRef,state=game.genesysVtt.initiative.sceneState(scene);
 const patients=recoveryPatients(scene).filter(r=>!patientId||r.actor.uuid===patientId);
 if(!patients.length)throw Error('No eligible patient in this scene.');
 const providers=new Map(Array.from(game.actors.contents??[]).filter(a=>isGenesysActor(a)).map(a=>[a.uuid,a]));for(const e of state.entries){const a=resolve(e.actorRef);if(a)providers.set(e.actorRef,a);}
 const records=patients.map(e=>painkillerState(e.actor));
 const choice=await foundry.applications.api.DialogV2.wait({classes:['gm19dialog'],window:{title:'Painkillers / Healing Potions'},content:`<p>Record an already administered dose: 5/4/3/2/1 wounds, then no effect. The provider's enabled Painkiller Specialization adds its rank to the first five doses only. No strain or Critical Injury healing.</p><label>Patient<select name="patient">${patients.map((e,n)=>`<option value="${n}">${esc(e.actor.name)} · ${records[n].uses} doses since reset</option>`).join('')}</select></label><label>Provider<select name="provider">${[...providers].map(([ref,a])=>`<option value="${esc(ref)}">${esc(a.name)}</option>`).join('')}</select></label><label>Operation<select name="operation"><option value="use">Record administered dose</option><option value="reset">Reset daily count</option></select></label><label><input type="checkbox" name="confirmed">For a dose: item consumed, maneuver and engaged range/free hand checked. For reset: a new rules day is confirmed.</label><p>Inventory, timing and calendar are GM-managed. Counter belongs to the patient across encounters.</p>`,buttons:[{action:'apply',label:'Apply',callback:(_e,_b,d)=>{const n=Number(d.element.querySelector('[name=patient]').value);return {patient:patients[n]?.actor,revision:records[n]?.revision,providerRef:d.element.querySelector('[name=provider]').value,operation:d.element.querySelector('[name=operation]').value,confirmed:d.element.querySelector('[name=confirmed]').checked};}},{action:'cancel',label:'Cancel',callback:()=>null}],rejectClose:false});
 if(!choice)return;if(!choice.patient||canvas.scene!==scene)throw Error('Patient or scene changed.');
 const {resolveScenePainkiller}=await import('./initiative-service.js');await resolveScenePainkiller(choice.patient,choice,scene);
}
Hooks.once('ready',()=>{game.genesysPainkillers={applyPainkiller,openPainkillers,requestPotion};});

async function requestPotion(actor){
 const gm=game.users.activeGM;
 if(!gm||!actor?.isOwner)throw Error('Requires ownership and an active GM.');
 if(gm.id===game.user.id)return openPainkillers(actor.uuid);
 if(!await foundry.applications.api.DialogV2.confirm({classes:['gm19dialog'],window:{title:'Healing Potion'},content:'<p>Ask the GM to record an administered dose for '+esc(actor.name)+'?</p>',rejectClose:false}))return;
 await createGenesysChat({whisper:[game.user.id,gm.id],content:'Healing Potion · '+esc(actor.name)+' · requested',flags:{[SID]:{potion19:{actor:actor.uuid,gm:gm.id}}}});
}
Hooks.on?.('createChatMessage',async(m,_opts,uid)=>{
 const f=m.flags?.[SID]?.potion19;
 if(!f||game.users.activeGM?.id!==game.user.id||game.user.id!==f.gm||m.author?.id!==uid||!m.whisper?.includes(game.user.id))return;
 try{
  const actor=await foundry.utils.fromUuid(f.actor),user=game.users.get(uid);
  if(!user?.active||!actor?.testUserPermission?.(user,'OWNER'))return;
  await openPainkillers(actor.uuid);
 }catch(e){ui.notifications.warn(e.message)}
});
