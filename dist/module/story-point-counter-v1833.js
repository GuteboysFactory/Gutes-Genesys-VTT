import {createGenesysChat} from './chat21.js';
const SYSTEM_ID = "genesys-vtt";
const POSITION_SETTING = "storyPointCounterPosition";
const STYLE_SETTING = "storyPointCounterStyle";
export const COUNTER_STYLES=Object.freeze({
 ornate:'Ornate - royal parchment',
 compact:'Compact - gemstone strip',
 minimal:'Minimal - two spheres'
});
export function normalizeCounterStyle(value){return Object.hasOwn(COUNTER_STYLES,value)?value:'ornate';}
const currentStyle=()=>normalizeCounterStyle(game.settings.get(SYSTEM_ID,STYLE_SETTING));
let counter = null, actionPending = false, layout = {scale:1}, gesture = null;
const clamp=(n,min,max)=>Math.max(min,Math.min(n,max));
export function normalizeCounterLayout(value={}) {
 const next={scale:clamp(Number.isFinite(value?.scale)?value.scale:1,.7,1.5)};
 if(Number.isFinite(value?.left)&&Number.isFinite(value?.top))Object.assign(next,{left:value.left,top:value.top});
 return next;
}
export function layoutKey(world,user){return JSON.stringify([world??'',user??'']);}
const currentKey=()=>layoutKey(game.world?.id,game.user?.id);
export function counterPosition(position,viewport,size,players){
 const fallback=players&&players.width>0&&players.height>0?{left:players.left,top:players.top-size.height-8}:{left:15,top:viewport.height-size.height-90};
 return {left:clamp(Number.isFinite(position?.left)?position.left:fallback.left,8,Math.max(8,viewport.width-size.width-8)),top:clamp(Number.isFinite(position?.top)?position.top:fallback.top,8,Math.max(8,viewport.height-size.height-8))};
}
function applyLayout(){
 if(!counter)return;
 counter.style.setProperty('--sp-scale',String(layout.scale));
 const playerBox=document.querySelector('#players')?.getBoundingClientRect();
 const position=counterPosition(layout,{width:window.innerWidth,height:window.innerHeight},{width:counter.offsetWidth,height:counter.offsetHeight},playerBox);
 counter.style.left=position.left+'px';counter.style.top=position.top+'px';
 counter.classList.toggle('sp-menu-below',position.top<120);
}
async function saveLayout(){
 const old=game.settings.get(SYSTEM_ID,POSITION_SETTING)??{};
 await game.settings.set(SYSTEM_ID,POSITION_SETTING,{byUser:{...(old.byUser??{}),[currentKey()]:normalizeCounterLayout(layout)}});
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
 <small>Click a gemstone or sphere to spend one point. Edit the total here.</small>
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
  if(result&&typeof result==='object')await game.genesysStoryPoints.configure({...result,defaultsOnly});
 }finally{controller.abort()}
}

export function counterCanSpend(side,state,{active=false,player=false,pending=false}={}){
 return ['player','gm'].includes(side)&&!pending&&!state.checkPending&&!state.heroicPending&&state[side]>0&&(active||(player&&side==='player'));
}
const colors={player:['#c68b16','#80500d','#ffe09a','#dfab3e','#8e5c09','#ac7210'],gm:['#981c32','#60101e','#f39aa8','#c63b54','#6c1326','#81182b']};
function gem(side,enabled,index,count){
 const [base,edge,light,top,dark,bottom]=colors[side];
 const title=(side==='player'?'Players to GM':'GM to players')+' — spend one Story Point';
 return '<button type="button" class="sp-gem2052 sp-'+side+'2052" data-sp16="spend-'+side+'" aria-label="'+title+' ('+(index+1)+' of '+count+')" title="'+title+'" '+(enabled?'':'disabled')+'><svg viewBox="0 0 36 36" aria-hidden="true" focusable="false"><path d="M18 1.8 34.2 18 18 34.2 1.8 18Z" fill="'+base+'" stroke="'+edge+'" stroke-width="1.3"/><path d="M18 2 11 11 2 18 11 25 18 34 25 25 34 18 25 11Z" fill="'+top+'"/><path d="M18 2 11 11 2 18 11 18 18 11Z" fill="'+light+'"/><path d="M18 2 25 11 34 18 25 18 18 11Z" fill="'+top+'"/><path d="M2 18 11 25 18 34 18 25 11 18Z" fill="'+bottom+'"/><path d="M34 18 25 25 18 34 18 25 25 18Z" fill="'+dark+'"/><path d="M18 10 26 18 18 26 10 18Z" fill="'+base+'" stroke="'+edge+'" stroke-opacity=".37" stroke-width=".6"/><path d="M11 18 18 11 25 18" fill="none" stroke="'+light+'" stroke-width=".8" stroke-opacity=".9"/><path d="M5 18 18 5" fill="none" stroke="#fff8d8" stroke-width=".8" stroke-opacity=".64"/></svg></button>';
}
function orb(side,enabled,count){
 const who=side==='player'?'Players':'GM';
 const title=who+': '+count+' - spend one Story Point';
 return '<button type="button" class="sp-orb2052 sp-'+side+'2052" data-sp16="spend-'+side+'" aria-label="'+title+'" title="'+title+'" '+(enabled?'':'disabled')+'><span>'+count+'</span></button>';
}
export function storyPointCounterMarkup(state,permissions={},style='ornate'){
 const count=side=>Math.max(0,Math.trunc(Number(state[side])||0));
 const total=count('player')+count('gm');
 style=normalizeCounterStyle(style);
 // Large custom pools remain usable in a scrollable strip. Above 200 use one gem plus exact counts per side.
 const sideGems=side=>Array.from({length:total>200?Math.min(count(side),1):count(side)},(_,i)=>gem(side,counterCanSpend(side,state,permissions),i,count(side))).join('');
 const countHtml=side=>'<strong class="sp-count2052 sp-'+side+'2052" title="'+(side==='gm'?'GM':'Players')+': '+count(side)+'" aria-label="'+(side==='gm'?'GM':'Players')+' '+count(side)+'">'+count(side)+'</strong>';
 const groupStart='<div class="sp-gems2052" role="group" aria-label="'+total+' Story Points">';
 const pools=style==='minimal'?groupStart+orb('player',counterCanSpend('player',state,permissions),count('player'))+orb('gm',counterCanSpend('gm',state,permissions),count('gm'))+'</div>':countHtml('player')+groupStart+sideGems('player')+sideGems('gm')+'</div>'+countHtml('gm');
 return '<div class="sp-row2052"><div class="genesys-sp-counter-grip-v1833" tabindex="0" role="button" aria-label="Move Story Point panel" title="Drag to move; arrow keys to reposition"><i class="fa-solid fa-grip-vertical" aria-hidden="true"></i></div>'+pools+'<details class="sp-menu2052"><summary aria-label="Story Point settings" title="Story Point settings"><i class="fa-solid fa-ellipsis-vertical" aria-hidden="true"></i></summary><div class="sp-menu-box2052">'+(permissions.active?'<button type="button" data-sp16="edit" '+(permissions.pending||state.checkPending||state.heroicPending?'disabled':'')+'>Edit Story Points</button>':'')+'<button type="button" data-sp16="reset-layout">Reset panel layout</button></div></details><div data-sp-resize tabindex="0" role="button" aria-label="Resize Story Point panel" title="Drag to resize; arrow keys to change size"></div></div>';
}
function permissions(){return {active:!!activeGM(),player:!!(!game.user?.isGM&&game.users?.activeGM),pending:actionPending};}
function renderCounter(){
 if(!counter)return;
 const state=game.genesysStoryPoints?.snapshot?.();if(!state)return;
 const focused=document.activeElement, key=focused&&counter.contains(focused)?focused.dataset.sp16:null;
 const oldScroll=counter.querySelector('.sp-gems2052')?.scrollLeft??0;
 const style=currentStyle();
 for(const variant of Object.keys(COUNTER_STYLES))counter.classList.toggle('sp-style-'+variant,variant===style);
 counter.innerHTML=storyPointCounterMarkup(state,permissions(),style);
 const group=counter.querySelector('.sp-gems2052');if(group)group.scrollLeft=style==='minimal'?0:oldScroll;
 if(key)counter.querySelector('[data-sp16="'+key+'"]:not(:disabled)')?.focus({preventScroll:true});
 applyLayout();
}
function currentPosition(){return {left:parseFloat(counter.style.left),top:parseFloat(counter.style.top)};}
function installDrag(){
 const stop=event=>{
  if(!gesture||(event.pointerId!==undefined&&event.pointerId!==gesture.id))return;
  gesture=null;counter.classList.remove('is-dragging');
  layout={...layout,...currentPosition()};saveLayout().catch(warn);
 };
 counter.addEventListener('pointerdown',event=>{
  if(event.button!==0||gesture)return;
  const resize=!!event.target.closest('[data-sp-resize]');
  if(!resize&&!event.target.closest('.genesys-sp-counter-grip-v1833'))return;
  gesture={id:event.pointerId,x:event.clientX,y:event.clientY,...currentPosition(),scale:layout.scale,width:counter.offsetWidth,height:counter.offsetHeight,resize};
  counter.setPointerCapture?.(event.pointerId);counter.classList.add('is-dragging');event.preventDefault();
 });
 counter.addEventListener('pointermove',event=>{
  if(!gesture||gesture.id!==event.pointerId)return;
  const dx=event.clientX-gesture.x,dy=event.clientY-gesture.y;
  layout=gesture.resize?normalizeCounterLayout({left:gesture.left,top:gesture.top,scale:gesture.scale*(1+(dx*gesture.width+dy*gesture.height)/(gesture.width**2+gesture.height**2))}):normalizeCounterLayout({scale:gesture.scale,left:gesture.left+dx,top:gesture.top+dy});
  applyLayout();event.preventDefault();
 });
 for(const name of ['pointerup','pointercancel','lostpointercapture'])counter.addEventListener(name,stop);
 counter.addEventListener('keydown',event=>{
  if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key))return;
  const resize=!!event.target.closest('[data-sp-resize]');
  if(!resize&&!event.target.closest('.genesys-sp-counter-grip-v1833'))return;
  const d=({ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]})[event.key];
  const position=currentPosition();
  layout=normalizeCounterLayout(resize?{...position,scale:layout.scale+(d[0]||d[1])*.05}:{scale:layout.scale,left:position.left+d[0]*10,top:position.top+d[1]*10});
  applyLayout();layout={...layout,...currentPosition()};saveLayout().catch(warn);event.preventDefault();
 });
}
function installCounter(){
 if(counter?.isConnected)return;
 counter=document.createElement('aside');counter.className='genesys-story-point-counter-v1833 sp-compact2052';
 counter.setAttribute('aria-label','Genesys Story Point pools');
 layout=normalizeCounterLayout(game.settings.get(SYSTEM_ID,POSITION_SETTING)?.byUser?.[currentKey()]);
 document.body.append(counter);renderCounter();installDrag();
 counter.addEventListener('click',async event=>{
  const button=event.target.closest('[data-sp16]');if(!button||button.disabled)return;
  const action=button.dataset.sp16,api=game.genesysStoryPoints;
  if(action==='reset-layout'){layout={scale:1};applyLayout();counter.querySelector('details').open=false;try{await saveLayout()}catch(e){warn(e)}return;}
  if(actionPending)return;
  const state=api.snapshot(),access=permissions(),side=action.startsWith('spend-')?action.slice(6):null;
  if(side&&!counterCanSpend(side,state,access))return;
  if(!side&&(action!=='edit'||!access.active||state.checkPending||state.heroicPending))return;
  actionPending=true;renderCounter();
  try{
   if(side){if(access.active)await api.spend(side,1,state.revision);else await requestSpend(state);}
   else await edit(state);
  }catch(error){ui.notifications.warn(error?.message??'Story Point transfer failed.');}
  finally{actionPending=false;renderCounter();}
 });
 document.addEventListener('pointerdown',event=>{if(!counter.contains(event.target)){const menu=counter.querySelector('details');if(menu)menu.open=false;}});
 if(typeof ResizeObserver==='function'){
  const playerList=document.querySelector('#players');if(playerList)new ResizeObserver(()=>{if(!gesture)applyLayout();}).observe(playerList);
 }
}
Hooks.once('init',()=>{
 game.settings.register(SYSTEM_ID,POSITION_SETTING,{name:'Story Point Counter Position',scope:'client',config:false,type:Object,default:{}});
 game.settings.register(SYSTEM_ID,STYLE_SETTING,{
  name:'Story Point Display',
  hint:'Choose your own Story Point appearance. This does not change the shared pools or how points are spent.',
  scope:'user',config:true,type:String,choices:COUNTER_STYLES,default:'ornate',requiresReload:false,onChange:renderCounter
 });
});
Hooks.once('ready',()=>{installCounter();window.addEventListener('resize',applyLayout);});
Hooks.on('renderPlayers',()=>{if(!gesture)applyLayout();});
for(const name of ['genesysStoryPointsChanged','updateUser','userConnected','genesysGmDockResync'])Hooks.on(name,renderCounter);
