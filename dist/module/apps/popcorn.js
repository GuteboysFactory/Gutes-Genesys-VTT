import {isGenesysActor} from '../../domain/adversaries/actor-types.js';
import {level32,showPortrait32} from '../access32.js';
import {art31} from '../encounter31.js';
import {presentation,privateActor} from '../privacy27.js';
import {participants} from '../picker21.js';
import {badges} from '../status-2018.js';
import {protectedActor50} from '../protected50.js';
import {candidate51,approveInitiative51} from '../private-initiative51.js';
import {readSceneInitiativeState as read,resolveInitiativeActorReference as resolve,actorInitiativeRef as ref,joinPopcorn,rollActorInitiative,addSceneInitiativeParticipant,claimSceneInitiativeSlot,endSceneInitiativeTurn,getSceneTurnActionEligibility} from '../initiative-service.js';
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const warn=e=>ui.notifications.warn(e.message);
const owned=a=>a&&(game.user.isGM||a.isOwner);
const pc=a=>a?.system?.role==='pc'||(!a?.system?.role&&a?.hasPlayerOwner);
const lookup=(id)=>read().entries.find(e=>e.actorRef===id);
const ask=(title,body,buttons,extra={})=>foundry.applications.api.DialogV2.wait({
 window:{title},position:{width:435},content:'<section class="gv-picker">'+body+'</section>',
 buttons:[...buttons,{action:'cancel',label:'Cancel',callback:()=>null}],rejectClose:false,...extra});
const seen=new Set();
let busy=false;
export async function rollPending(id){
 const entry=lookup(id),actor=resolve(id),scene=canvas.scene;
 if(!entry?.pendingRoll||!owned(actor))return;
 seen.add(entry.pendingRoll);
 const privateNpc=protectedActor50(actor);
 if(privateNpc&&(!game.user.isGM||game.users.activeGM?.id!==game.user.id))return;
 const candidate=privateNpc?candidate51(actor,scene):null;
 const title=candidate?.label??actor.name;
 const review=candidate&&!candidate.approved?'<p>Review the private initiative values once. Choosing a skill approves these values and rolls normally.</p><p><strong>Cool:</strong> Presence '+candidate.ratings.cool.characteristic+' · Rank '+candidate.ratings.cool.skillRank+'<br><strong>Vigilance:</strong> Willpower '+candidate.ratings.vigilance.characteristic+' · Rank '+candidate.ratings.vigilance.skillRank+'</p>':'<p>Choose your initiative skill.</p>';
 const skill=await ask('Initiative · '+title,'<h3>'+esc(title)+'</h3>'+review,
 ['cool','vigilance'].map(key=>({action:key,label:key==='cool'?'Cool':'Vigilance',callback:()=>key})));
 if(!['cool','vigilance'].includes(skill))return;
 if(scene!==canvas.scene||lookup(id)?.pendingRoll!==entry.pendingRoll)throw Error('Initiative changed. Check the token row.');
 if(candidate){
  await approveInitiative51(actor,scene,candidate);
  if(scene!==canvas.scene||lookup(id)?.pendingRoll!==entry.pendingRoll)throw Error('Initiative changed. Check the token row.');
 }
 await rollActorInitiative(actor,entry.side,skill,scene);
}
let openForPlayer;
async function prompts(){
 if(busy||!globalThis.canvas?.ready||!game.user)return;
 busy=true;
 let attempted=false;
 try{
  for(const entry of read().entries){
   if(!entry.pendingRoll||seen.has(entry.pendingRoll))continue;
   const actor=resolve(entry.actorRef);
   if(!owned(actor))continue;
   const players=Array.from(game.users.contents??game.users).filter(u=>u.active&&!u.isGM&&actor.testUserPermission?.(u,'OWNER'));
   const player=players.find(u=>u.character?.uuid===actor.uuid)??players[0];
   if((entry.side==='pc'&&player?player.id:game.users.activeGM?.id)!==game.user.id)continue;
   if(!game.user.isGM)openForPlayer?.();
   attempted=true;await rollPending(entry.actorRef);
   break;
  }
 }catch(e){warn(e);}
 finally{busy=false;}
 if(attempted)schedule();
}
let timer;
function schedule(){clearTimeout(timer);timer=setTimeout(()=>void prompts(),180);}
export function setupPrompts(getTracker,openTracker){
 openForPlayer=()=>{if(!getTracker()?.rendered)openTracker();};
 let opened='';
 function syncEncounter(){
  const scene=globalThis.canvas?.scene;
  if(!scene||!canvas.ready||!game.user)return;
  if(game.settings?.get?.('genesys-vtt','autoOpen19')===false)return;
  const state=read(scene);
  const invitation=state.status==='collecting'&&scene.getFlag('genesys-vtt','prepare18');
  if(state.status!=='active'&&!invitation){opened='';return}
  const key=scene.id+':'+(invitation||scene.getFlag('genesys-vtt','ruleEncounterId')||'active');
  if(key===opened)return;
  opened=key;
  const app=getTracker();
  if(!app?.rendered)openTracker(false);
  else if(app.minimized)void app.maximize?.();
 }
 Hooks.once('ready',()=>{
  syncEncounter();schedule();
  game.socket?.on?.('connect',()=>{opened='';setTimeout(()=>{syncEncounter();schedule()},250)});
 });
 Hooks.once('ready',()=>document.addEventListener('input',e=>{
   if(!e.target.matches?.('[data-gv-search]'))return;
   for(const l of e.target.closest('.gv-picker').querySelectorAll('label')) l.hidden=!l.textContent.toLowerCase().includes(e.target.value.trim().toLowerCase());
 }));
 Hooks.on('updateScene',scene=>{
  if(scene.id!==globalThis.canvas?.scene?.id)return;
  schedule();
  syncEncounter();
  const app=getTracker();
  if(app?.rendered){if(read(scene).status==='ended')void app.close();else void app.render({force:true})}
 });
 Hooks.on('genesysOptions19',key=>{if(key==='autoOpen19'){opened='';syncEncounter()}const app=getTracker();if(app?.rendered)void app.render({force:true})});
 Hooks.on('canvasReady',()=>{syncEncounter();schedule()});
 Hooks.on('userConnected',schedule);
}
export function picture(actor){
 if(!game.user.isGM&&privateActor(actor))return presentation(actor).portrait??art31(actor);
 const token=canvas.tokens?.placeables?.find(t=>t.actor?.uuid===actor?.uuid&&(game.user.isGM||t.visible));
 const src=token?.document?.texture?.src??actor?.prototypeToken?.texture?.src;
 return src&&!/\.(webm|mp4)(\?|$)/i.test(src)?src:actor?.img||'icons/svg/mystery-man.svg';
}
export async function chooseJoin(gm=false){
 const scene=canvas.scene;
 const list=new Map();
 for(const actor of [...(canvas.tokens?.placeables??[]).filter(t=>game.user.isGM||t.visible).map(t=>t.actor),...game.actors.contents]){
  if(!isGenesysActor(actor)||!owned(actor)||(!gm&&!pc(actor))||lookup(ref(actor)))continue;
  const token=actor.token;
  list.set(ref(actor),{actor,name:token?.name||actor.name,tag:(actor.system.role||'PC')+' · '+(token?'Token ':'Actor ')+(token?.id||actor.id)});
 }
 const selected=await participants([...list.values()].map(v=>v.actor),{title:gm?'Add participants':'Join encounter',single:!gm});
 const ids=selected?.who;
 for(const id of ids??[]){
  if(scene!==canvas.scene)throw Error('Scene changed.');
  const actor=list.get(id).actor;
  if(gm)await addSceneInitiativeParticipant(actor);else await joinPopcorn(actor);
 }
 if(ids?.length)schedule();
}
export async function tokenClick(id){
 const actor=resolve(id),state=read(),e=lookup(id);
 if(!owned(actor)&&e?.side==='npc'&&actor){
  if(level32(actor)==='read')return actor.sheet.render(true);
  return showPortrait32(actor);
 }
 if(!owned(actor)||!e)return;
 if(e.pendingRoll)return rollPending(id);
 if(state.status!=='active')return;
 if(state.activeActorRef===id)return endSceneInitiativeTurn(actor);
 if(state.actedActorRefs.includes(id)&&state.roundPhase!=='end-round')return;
 if(state.activeActorRef)throw Error('Finish the current turn first.');
 await claimSceneInitiativeSlot(actor);
}
export async function attack(id){
 const scene=canvas.scene,state=read(),attacker=resolve(state.activeActorRef),defender=resolve(id);
 const check=()=>{
  const now=read();
  if(scene!==canvas.scene||state.status!=='active'||now.revision!==state.revision||!owned(attacker)||now.activeActorRef!==ref(attacker))throw Error('Claim your turn before attacking.');
  if(lookup(id)?.pendingRoll||!defender||lookup(id)?.encounterStatus!=='active'||resolve(id)!==defender)throw Error('Choose another active participant.');
  const eligibility=getSceneTurnActionEligibility(attacker,'action');
  if(!eligibility.allowed)throw Error(eligibility.reason);
 };
 check();
 const {actionMenu:openAttackWindow}=await import('../enc26.js');
 check();
 return openAttackWindow(attacker,defender,state,resolve,check);
}
export function bindStrip(root){
 const strip=root.querySelector('.gv-pop');
 if(!strip||strip.dataset.bound)return;
 strip.dataset.bound='1';
 for(const b of strip.querySelectorAll('[data-gv-turn]')){const a=resolve(b.dataset.gvTurn);if(a&&(game.user.isGM||a.isOwner))b.insertAdjacentHTML('beforeend',badges(a))}
 strip.addEventListener('contextmenu',e=>{
  const target=e.target.closest('[data-gv-turn]');
  if(!target||target.disabled||!owned(resolve(read().activeActorRef)))return;
  e.preventDefault();e.stopPropagation();
  void attack(target.dataset.gvTurn).catch(warn);
 });
 strip.addEventListener('click',e=>{
  const b=e.target.closest('[data-gv-turn],[data-gv-join]');
  if(!b||b.disabled)return;
  b.disabled=true;
  const work=b.hasAttribute('data-gv-turn')?tokenClick(b.dataset.gvTurn):chooseJoin(b.dataset.gvJoin==='gm'&&game.user.isGM);
  void work.catch(warn).finally(()=>{b.disabled=false;});
 });
}
