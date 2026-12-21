import {createGenesysChat} from './chat21.js';
const SYSTEM_ID = "genesys-vtt";
const POSITION_SETTING = "storyPointCounterPosition";
let counter = null;
let actionPending = false;

function number(value) {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? Math.max(0, Math.trunc(parsed)) : 0;
}

function defaultPosition(element = counter) {
  return {
    left: Math.max(8, window.innerWidth - (element?.offsetWidth || 238) - 318),
    top: Math.max(8, window.innerHeight - (element?.offsetHeight || 68) - 46)
  };
}

function clampPosition(position, element = counter) {
  const fallback = defaultPosition(element);
  const width = element?.offsetWidth || 238;
  const height = element?.offsetHeight || 68;
  const left = Number(position?.left);
  const top = Number(position?.top);
  return {
    left: Math.max(8, Math.min(Number.isFinite(left) ? left : fallback.left, Math.max(8, window.innerWidth - width - 8))),
    top: Math.max(8, Math.min(Number.isFinite(top) ? top : fallback.top, Math.max(8, window.innerHeight - height - 8)))
  };
}

function applyPosition(position) {
  if (!counter) return;
  const next = clampPosition(position);
  counter.style.left = `${next.left}px`;
  counter.style.top = `${next.top}px`;
}

async function savePosition() {
  if (!counter) return;
  const next = clampPosition({ left: Number.parseFloat(counter.style.left), top: Number.parseFloat(counter.style.top) });
  applyPosition(next);
  await game.settings.set(SYSTEM_ID, POSITION_SETTING, next);
}

const activeGM=()=>game.user?.isGM && game.users?.activeGM?.id === game.user.id;
const requests=new Map();
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const warn=e=>ui.notifications.warn(e.message);
export function requestSpend(state){
 const gm=game.users.activeGM;
 if(!gm)throw Error('An active GM is required.');
 const id=foundry.utils.randomID();
 return new Promise((resolve,reject)=>{
  const finish=err=>{clearTimeout(timer);requests.delete(id);err?reject(Error(err)):resolve()};
  const timer=setTimeout(()=>finish('Check the Story Point balance before trying again.'),12000);
  requests.set(id,{gm:gm.id,finish});
  createGenesysChat({whisper:[game.user.id,gm.id],content:'Story Point · Player spend requested',flags:{[SYSTEM_ID]:{pointRequest:{gm:gm.id,id,revision:state.revision}}}}).catch(e=>finish(e.message));
 });
}
Hooks.on('createChatMessage',async(m,options,userId)=>{
 const req=m.flags?.[SYSTEM_ID]?.pointRequest;
 if(!req||!activeGM()||req.gm!==game.user.id||m.author?.id!==userId||!game.users.get(userId)?.active||game.users.get(userId).isGM||!m.whisper?.includes(game.user.id))return;
 let ok=false;
 try{await game.genesysStoryPoints.spend('player',1,req.revision);ok=true}catch(e){warn(e)}
 await m.update({content:ok?'Story Point · Transferred to GM':'Story Point · Balance changed or unavailable',[`flags.${SYSTEM_ID}.pointReply`]:{id:req.id,ok}});
});
Hooks.on('updateChatMessage',(m,change,options,userId)=>{
 const reply=m.flags?.[SYSTEM_ID]?.pointReply,job=requests.get(reply?.id);
 if(job&&job.gm===userId)job.finish(reply.ok?null:'Story Point unavailable. Check the balance.');
});
export async function edit(state,defaultsOnly=false){
 const opening=state.opening??{player:3,gm:2};
 if(defaultsOnly)state={...state,...opening};
 const fields=[['total','Total Story Points',state.player+state.gm],['player','Player pool',state.player],['gm','GM pool',state.gm]];
 const content=`<section class="gr-window sp-edit16"><div class="gr-heading"><div><b>Story Points</b><small>${defaultsOnly?'Opening distribution · current points stay unchanged':'Current distribution'}</small></div></div>
 ${fields.map(([id,label,n])=>`<label>${label}<input required type="number" step="1" min="0" name="${id}" value="${n}"></label>`).join('')}
 <label>Lock total during play<input name="locked" type="checkbox" ${state.locked?'checked':''}></label>
 <small>Use the arrows to spend a point. Edit the total here.</small>
 <label>Use as session opening<input type="checkbox" name="remember" ${state.useOpening?"checked":""}></label>
 <button type="button" data-restore16 ${state.useOpening?"":"hidden"}>Restore ${state.opening?'opening':'suggested split'} · ${opening.player} / ${opening.gm}</button>
 <details><summary>Recent activity</summary>${state.history.slice(0,8).map(h=>'<small>'+esc(h.label)+' · '+h.after.player+' / '+h.after.gm+'</small>').join('')}</details></section>`;
 const controller=new AbortController();
 const field=(root,key)=>root.querySelector('[name="'+key+'"]');
 const sync=e=>{
  const root=e.target.closest?.('.sp-edit16');if(!root)return;
  const total=field(root,'total'),player=field(root,'player'),gm=field(root,'gm');
  if(e.target.name==='remember'){root.querySelector('[data-restore16]').hidden=!e.target.checked;return}
  if(e.target.closest('[data-restore16]')){player.value=opening.player;gm.value=opening.gm;total.value=opening.player+opening.gm;return}
  if(e.type!=='input'||!e.target.validity.valid)return;
  if(e.target===total){player.value=Math.min(total.valueAsNumber,player.valueAsNumber||0);gm.value=total.valueAsNumber-player.valueAsNumber}
  if(e.target===player||e.target===gm){
   const other=e.target===player?gm:player;
   total.value=Math.max(total.valueAsNumber||0,e.target.valueAsNumber);
   other.value=total.valueAsNumber-e.target.valueAsNumber;
  }
 };
 for(const type of ['click','input'])document.addEventListener(type,sync,{signal:controller.signal});
 try{
  const result=await foundry.applications.api.DialogV2.wait({window:{title:'Edit Story Points'},position:{width:395},content,rejectClose:false,buttons:[
   {action:'cancel',label:'Cancel',callback:()=>null},
   {action:'save',label:'Save',callback:(_,b,d)=>{
    const get=k=>field(d.element,k);
    return {player:get('player').valueAsNumber,gm:get('gm').valueAsNumber,total:get('total').valueAsNumber,locked:get('locked').checked,remember:get('remember').checked,revision:state.revision};
   }}]});
  if(result)await game.genesysStoryPoints.configure({...result,defaultsOnly});
 }finally{controller.abort()}
}
let last;
function renderCounter(){
 if(!counter)return;
 const state=game.genesysStoryPoints?.snapshot?.();if(!state)return;
 const gm=activeGM(),total=state.player+state.gm;
 const disabled=actionPending||state.checkPending||state.heroicPending;
 const button=(action,label,title,blocked=false)=>`<button type="button" data-sp16="${action}" title="${title}" aria-label="${title}" ${disabled||blocked?'disabled':''}>${label}</button>`;
 const side=k=>`<div class="is-${k} sp-side"><small>${k==='gm'?'GM':'Players'}</small><div><strong>${state[k]}</strong></div></div>`;
 const dots=total<=20?Array.from({length:total},(_,i)=>'<i class="'+(i<state.player?'sp-green':'sp-gold')+'"></i>').join(''):'';
 counter.innerHTML=`<div class="sp-head"><div class="genesys-sp-counter-grip-v1833" title="Drag to move"><i class="fa-solid fa-grip-vertical"></i>Story Points · ${total}</div>${gm?button('edit','Edit','Edit Story Points'):''}</div>
 <div class="sp-pips" aria-hidden="true">${dots}</div><div class="sp-pools">${side('player')}<div class="sp-arrows">${button('spend-player','→','Players to GM',!state.player||!game.users.activeGM||game.user.isGM&&!gm)+button('spend-gm','←','GM to players',!gm||!state.gm)}</div>${side('gm')}</div>`;
 if(last&&state.player!==last.player&&total===last.player+last.gm&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches){
  const dir=state.player>last.player?-1:1;
  const spark=document.createElement('span');spark.className='sp-spark';spark.textContent='✦';counter.append(spark);
  spark.animate([{transform:'translateX('+(-49*dir)+'px)',opacity:0},{opacity:1,offset:.35},{transform:'translateX('+(49*dir)+'px)',opacity:0}],{duration:480}).onfinish=()=>spark.remove();
 }
 last=state;
}
function installDrag() {
  let drag = null;
  let frame = 0;
  const paint = () => {
    frame = 0;
    if (drag) counter.style.transform = `translate3d(${drag.dx}px, ${drag.dy}px, 0)`;
  };
  counter.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || !event.target.closest(".genesys-sp-counter-grip-v1833")) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, left: Number.parseFloat(counter.style.left), top: Number.parseFloat(counter.style.top), dx: 0, dy: 0 };
    counter.setPointerCapture?.(event.pointerId);
    counter.classList.add("is-dragging");
  });
  counter.addEventListener("pointermove", (event) => {
    if (!drag || drag.id !== event.pointerId) return;
    const next = clampPosition({ left: drag.left + event.clientX - drag.x, top: drag.top + event.clientY - drag.y });
    drag.dx = next.left - drag.left;
    drag.dy = next.top - drag.top;
    if (!frame) frame = requestAnimationFrame(paint);
    event.preventDefault();
  });
  const finish = (event) => {
    if (!drag || (event?.pointerId !== undefined && drag.id !== event.pointerId)) return;
    const next = { left: drag.left + drag.dx, top: drag.top + drag.dy };
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    drag = null;
    counter.style.transform = "none";
    counter.classList.remove("is-dragging");
    applyPosition(next);
    void savePosition();
  };
  counter.addEventListener("pointerup", finish);
  counter.addEventListener("pointercancel", finish);
}

function installCounter() {
  if (counter?.isConnected) return;
  counter = document.createElement("aside");
  counter.className = "genesys-story-point-counter-v1833";
  counter.setAttribute("aria-label", "Genesys Story Point pools");
  document.body.append(counter);
  renderCounter();
  applyPosition(game.settings.get(SYSTEM_ID, POSITION_SETTING));
  installDrag();
  counter.addEventListener("click", async (event) => {
    const button=event.target.closest('[data-sp16]');
    if(!button||button.disabled||actionPending)return;
    const api=game.genesysStoryPoints,action=button.dataset.sp16;
    actionPending=true;renderCounter();
    try{
      if(!activeGM()){
        if(!game.user.isGM&&action==='spend-player')await requestSpend(api.snapshot());
      }else if(action==='edit')await edit(api.snapshot());
      
      else if(action.startsWith('spend-'))await api.spend(action.slice(6));
      else if(action.startsWith('move-'))await api.move(action.slice(5));
      else await api.adjust(action.slice(0,-1),action.endsWith('+')?1:-1);
    }
    catch (error) { ui?.notifications?.warn?.(error?.message ?? "Story Point transfer failed."); }
    finally { actionPending = false; renderCounter(); }
  });
}

Hooks.once("init", () => {
  game.settings.register(SYSTEM_ID, POSITION_SETTING, {
    name: "Story Point Counter Position",
    scope: "client",
    config: false,
    type: Object,
    default: {}
  });
});

Hooks.once("ready", () => {
  installCounter();
  window.addEventListener("resize", () => applyPosition(game.settings.get(SYSTEM_ID, POSITION_SETTING)));
});
Hooks.on("genesysStoryPointsChanged", renderCounter);


Hooks.on("updateUser", renderCounter);
Hooks.on("userConnected", renderCounter);
Hooks.on("genesysGmDockResync", renderCounter);
