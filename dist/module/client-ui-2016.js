// Use the same singleton in the sidebar and its detached Combat tab.
function mountCombat(app,html){
 const root=html?.querySelector?html:html?.[0]??app?.element;
 if(!root?.querySelector||root.querySelector('[data-genesys-encounter16]'))return;
 const button=document.createElement('button');
 button.type='button';button.dataset.genesysEncounter16='';
 button.innerHTML='<i class="fa-solid fa-bolt" aria-hidden="true"></i> Genesys Encounter';
 button.addEventListener('click',()=>game.genesysVtt.encounter.open());
 const header=root.querySelector('.combat-tracker-header,.combat-header,.directory-header,header:not(.window-header)');
 if(header)header.after(button);
 else (root.querySelector('.window-content')??root).prepend(button);
}
Hooks.on('renderCombatTracker',mountCombat);
const logs=new WeakMap();
const selector='#chat-log,.chat-log,.chat-scroll,[data-application-part="log"],[data-application-part="chat-log"]';
function scroller(el){
 for(let node=el;node&&node!==document.body;node=node.parentElement){
  if(/auto|scroll/.test(getComputedStyle(node).overflowY))return node;
 }
 return el?.closest(selector);
}
function watch(log,added){
 if(!log)return;
 const existing=logs.get(log);
 if(existing)return existing;
 const reverse=()=>getComputedStyle(log).flexDirection==='column-reverse';
 const gap=()=>reverse()?Math.abs(log.scrollTop):log.scrollHeight-log.clientHeight-log.scrollTop;
 let follow=gap()<=12+(added?.offsetHeight||0),frame=0,last=log.scrollTop;
 const update=()=>{
  if(!follow||frame)return;
  frame=requestAnimationFrame(()=>{
   frame=0;
   if(!follow||!log.isConnected||!log.clientHeight)return;
   log.scrollTop=reverse()?0:log.scrollHeight;
   last=log.scrollTop;
  });
 };
 log.addEventListener('scroll',()=>{
  if(gap()<=10)follow=true;
  else if(log.scrollTop<last-1)follow=false;
  last=log.scrollTop;
 },{passive:true});
 log.addEventListener('wheel',e=>{if(e.deltaY<0)follow=false},{passive:true});
 log.addEventListener('keydown',e=>{if(['PageUp','Home','ArrowUp'].includes(e.key))follow=false});
 let tail;
 const size=new ResizeObserver(update);
 size.observe(log);
 function refresh(){
  const cards=log.querySelectorAll('.chat-message,[data-message-id]');
  const next=reverse()?(cards[0]??log.firstElementChild):(cards[cards.length-1]??log.lastElementChild);
  if(next!==tail){
   if(tail)size.unobserve(tail);
   tail=next;
   if(tail)size.observe(tail);
  }
  update();
 }
 const observer=new MutationObserver(refresh);
 observer.observe(log,{childList:true,subtree:true});
 const binding={refresh,stop(){observer.disconnect();size.disconnect();cancelAnimationFrame(frame)}};
 logs.set(log,binding);refresh();return binding;
}
function scan(root=document){
 const nodes=[...(root.matches?.(selector)?[root]:[]),...root.querySelectorAll(selector)];
 for(const node of nodes)watch(scroller(node))?.refresh();
}
for(const hook of ['renderChatLog','renderChatPopout','renderChatSidebarTab']){
 Hooks.on(hook,(app,html)=>requestAnimationFrame(()=>scan(html?.querySelectorAll?html:html?.[0]??document)));
}
Hooks.once('ready',()=>{
 scan();
 for(const node of document.querySelectorAll('#combat,#sidebar-tabs ~ [data-tab="combat"],.combat-sidebar'))mountCombat(null,node);
});
Hooks.on('renderChatMessageHTML',(_m,html)=>{
 requestAnimationFrame(()=>{
  if(!html?.isConnected)return;
  const area=html.parentElement?.closest(selector);
  if(area)watch(scroller(area),html)?.refresh();
 });
});
Hooks.on('adventurersTomeDiceComplete',()=>requestAnimationFrame(()=>scan()));

// The macro bar belongs to each client. Keep its macros and key bindings intact.
Hooks.once('init',()=>game.settings.register('genesys-vtt','showActionBar',{
 name:'Show Action Bar',hint:'Show the Foundry macro hotbar at the bottom of your screen.',
 scope:'client',config:true,type:Boolean,default:false,onChange:showBar18
}));
function showBar18(value){document.body.classList.toggle('hide-hotbar18',!value)}
Hooks.once('ready',()=>showBar18(game.settings.get('genesys-vtt','showActionBar')));

import {badges} from './status-2018.js';
let layer18,frame18;
Hooks.on('updateActor',a=>{if(canvas?.ready&&canvas.tokens?.placeables?.some(t=>t.actor===a||t.actor?.uuid===a.uuid))refreshBadges()});
function refreshBadges(){
 if(frame18)return;
 frame18=requestAnimationFrame(()=>{
  frame18=0;
  const c=globalThis.canvas,view=c?.app?.canvas??c?.app?.view,screen=c?.app?.screen;
  if(!c?.ready||!view||!screen||!c.stage?.worldTransform){layer18?.remove();return}
  const rect=view.getBoundingClientRect(),children=[];
  for(const t of c.tokens?.placeables??[]){
   if(!t.visible||t.isVisible===false||t.destroyed||!(game.user.isGM||t.actor?.isOwner&&!t.document.hidden))continue;
   const html=badges(t.actor);if(!html)continue;
   const pos=c.stage.worldTransform.apply({x:t.x+t.w/2,y:t.y+t.h});
   if(pos.x<0||pos.y<0||pos.x>screen.width||pos.y>screen.height)continue;
   const el=document.createElement('div');el.className='map18';el.innerHTML=html;
   el.style.left=rect.left+pos.x*rect.width/screen.width+'px';
   el.style.top=rect.top+pos.y*rect.height/screen.height+'px';children.push(el);
  }
  layer18??=document.createElement('div');
  if(layer18.childElementCount===children.length&&children.every((n,i)=>n.isEqualNode(layer18.children[i]))&&layer18.isConnected)return;
  layer18.replaceChildren(...children);
  if(!layer18.isConnected)document.body.append(layer18);
 });
}
for(const hook of ['genesysSessionChanged','genesysOptions19','canvasReady','canvasPan','refreshToken','updateToken','deleteToken','createToken','sightRefresh','resizeCanvas','updateUser'])Hooks.on(hook,refreshBadges);
Hooks.on('canvasTearDown',()=>{cancelAnimationFrame(frame18);frame18=0;layer18?.remove()});
