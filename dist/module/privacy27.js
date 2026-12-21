import {paint36} from './damage36.js';
import {keep32,restore32,secret32,clearPlayerCache32} from './visibility32.js';
import {editor33,register33} from './observer33.js';
import {regular32,identity33} from './access32.js';
import {art31,state31,keys31} from './encounter31.js';
// No document, serialized roll, chat fragment or legacy flag is a public presentation.
const SID='genesys-vtt',KEY='approvedPresentations27',unknown='Unknown figure';
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
export function byRef(ref){
 if(!ref||typeof ref!=='string')return null;
 const g=globalThis.game;
 if(/^Actor\.[A-Za-z0-9_-]+$/.test(ref))return g?.actors?.get?.(ref.slice(6))??null;
 if(!ref.includes('.'))return g?.actors?.get?.(ref)??null;
 if(/^Scene\.[\w-]+\.Token\.[\w-]+(?:\.Actor\.[\w-]+)?$/.test(ref)){
  const token=g?.scenes?.get?.(ref.split('.')[1])?.tokens?.get?.(ref.split('.')[3]);
  if(token?.actor?.uuid===ref)return token.actor;
 }
 return null
}
export function privateActor(a){
 if(!a)return false;
 return a.system?.role!=='pc'||a.flags?.[SID]?.gmPrivate===true;
}
const html=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
function validated(input){
 if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>!['displayName','portrait'].includes(k)))throw Error('Only displayName and portrait are allowed.');
 const name=input.displayName??unknown,img=input.portrait??null;
 if(typeof name!=='string'||!name.trim()||name.length>80||/[<>\[\]{}@\x00-\x1f]/.test(name))throw Error('Use a plain display name.');
 if(img!==null&&(typeof img!=='string'||img.length>320||!/^([\w -]+\/)*[\w -]+\.(?:png|webp|jpg|jpeg)$/i.test(img)))throw Error('Use a relative public image path.');
 return {displayName:name.trim(),portrait:img};
}
// The adapter lives on the authenticated Tome boundary. Never ship a recipient table.
let transport,queue=Promise.resolve();
const hidden=()=>Object.freeze({displayName:unknown,portrait:null});
function local(kind,key){
 if(!transport||!key||typeof key!=='string')return hidden();
 try{
  const v=kind==='message'?transport.readMessage(key):transport.read(key);
  return v?Object.freeze(validated(v)):hidden();
 }catch{return hidden()}
}
export function presentation(a){return local('actor',a?.uuid)}
// Safe for shared labels, prompts and persisted flags even on the GM client.
export function label27(a){return !a||privateActor(a)&&!regular32(a)?unknown:a.name}
export function localLabel(a){return globalThis.game?.user?.isGM&&a?a.name:privateActor(a)&&presentation(a).displayName!==unknown?presentation(a).displayName:label27(a)}
export function publish(ref,input,recipients){
 const g=game,t=transport,writer=g.user?.id;
 if(!g.user?.isGM||!t)throw Error('GM and private Tome delivery required.');
 const approved=validated(input);
 if(!Array.isArray(recipients)||!recipients.length)throw Error('Explicit recipients required.');
 const ids=[...new Set(recipients)];
 const job=queue.then(async()=>{
  const a=byRef(ref);
  if(!g.user?.isGM||writer!==g.user.id||t!==transport||!a||a.uuid!==ref||!privateActor(a)||a.isOwner===false)throw Error('GM and an existing NPC required.');
  if(ids.some(id=>typeof id!=='string'||!id||!g.users.get(id)||g.users.get(id).isGM))throw Error('Invalid recipients.');
  await t.publish({ref,recipients:ids,presentation:Object.keys(input).length?approved:null});
  return true;
 });
 queue=job.catch(()=>{});return job;
}
export function restricted(ctx){
 if(!ctx)return false;
 const a=ctx.actor??byRef(ctx.actorId);
 return !!(ctx.protected27||privateActor(a)||(!a&&ctx.actorId)||privateActor(ctx.target));
}
const cards=[];
export function gmCard(content){
 if(!globalThis.game?.user?.isGM||typeof content!=='string')return;
 cards.unshift(content);cards.length=Math.min(20,cards.length);
}
export function showPrivate(){
 if(!game.user?.isGM)throw Error('GM required.');
 const el=document.createElement('dialog');el.className='gv26 genesys-vtt';
 el.innerHTML='<header><button type="button">Close</button><h2>GM · Local roll history</h2></header>';
 for(const card of cards){
  const node=document.createElement('article'),tmp=document.createElement('template');
  tmp.innerHTML=card;
  function copy(src,dest){
   for(const child of src.childNodes){
    if(child.nodeType===3){dest.append(child.nodeValue);continue}
    if(child.namespaceURI!=='http://www.w3.org/1999/xhtml')continue;
    const tag=child.localName;
    if(['script','style','iframe','object','template'].includes(tag))continue;
    const safe=document.createElement(['div','span','b','strong','p','section','i','small','br','hr','details','summary','h3','h4'].includes(tag)?tag:'span');
    for(const cls of child.classList)if(/^gv-[a-zA-Z0-9_-]+$/.test(cls))safe.classList.add(cls);
    if(child.dataset.dieType)safe.dataset.dieType=child.dataset.dieType;
    if(child.title)safe.title=child.title;
    copy(child,safe);dest.append(safe);
   }
  }
  copy(tmp.content,node);
  el.append(node,document.createElement('hr'));
 }
 if(!cards.length)el.append('No private results in this session.');
 el.querySelector('button').onclick=()=>el.close();el.onclose=()=>el.remove();
 document.body.append(el);el.showModal();
}
function card30(packet){
 const {displayName,kind,outcome,damage,track}=packet;
 const title=({combat:'Combat',weapon:'Weapon attack',initiative:'Initiative',magic:'Magic',social:'Social',check:'Skill check'})[kind]||'Check';
 const status=outcome==='success'?'Success':outcome==='ready'?'Ready':'Failure';
 const effect=Number.isSafeInteger(damage)&&damage>=0&&['wounds','strain'].includes(track)?'<div class="gv30-applied">'+damage+' '+(track==='wounds'?'Wounds':'Strain')+' applied</div>':'';
 return '<section class="gv27-result gv30-'+status.toLowerCase()+'"><strong>'+html(displayName)+'</strong><em>'+html(title)+'</em><div class="gv30-outcome">'+status+'</div>'+effect+'</section>'
}
export function publicRoll(result,ctx){
 const a=ctx.actor??byRef(ctx.actorId),target=ctx.target;
 const publicPc=a?.system?.role==='pc'&&!privateActor(a)&&a.hasPlayerOwner===true;
 const alias=privateActor(a)||!a?unknown:publicPc&&typeof a.name==='string'&&/^[^<>@\[\]{}\x00-\x1f]{1,80}$/.test(a.name)?a.name:'Player';
 const kind=['combat','weapon','initiative','magic','social'].includes(ctx.kind)?ctx.kind:'check';
 const outcome=kind==='initiative'?'ready':result?.succeeded===true?'success':'failure';
 const packet={version:1,displayName:alias,kind,outcome};
 if(target?.system?.role==='pc'&&!privateActor(target)&&ctx.applied27===true&&outcome==='success'){
  const dmg=ctx.damage27;
  if(Number.isSafeInteger(dmg)&&dmg>=0&&['wounds','strain'].includes(ctx.track27)){
   packet.damage=dmg;packet.track=ctx.track27;
  }
 }
 const content=card30(packet);
 return {speaker:{alias,actor:null,token:null,scene:null},rolls:[],content,flags:{[SID]:{publicRollV1:packet}}};
}
export function visible31(data){
 if(data.blind||data.whisper?.length)return false;
 if(data.rollMode&&data.rollMode!=='publicroll')return false;
 try{return !['gmroll','blindroll','selfroll'].includes(game.settings.get('core','rollMode'))}catch{return false}
}
export function postProtected(data,result,ctx,resolve){
 gmCard(data.content);
 if(!visible31(data))return secret32(data.content,ctx.actor?.name,resolve);

 const t=transport,a=ctx.actor??byRef(ctx.actorId);
 const msg=foundry.documents.ChatMessage.create(keep32(publicRoll(result,ctx),data.content,'protected',a?.name,resolve));
 return bind31(msg,a,t)
}
export function bind31(msg,a,t=transport){
 if(!t||!game.user?.isGM||!privateActor(a)||!a?.uuid)return msg;
 // Capture the grant at the time of this roll. Tome also checks current access at delivery.
 return Promise.resolve(msg).then(async m=>{
  if(m?.id&&t===transport)try{await t.bindMessage({ref:a.uuid,messageId:m.id})}
  catch{globalThis.ui?.notifications?.warn('Private name unavailable. Public roll remains anonymous.')}
  return m;
 });
}
export function sceneLabels(s,resolve,scene){
 const copy=structuredClone(s);
 const names=new Map();
 for(const e of copy.entries){
  const a=resolve(e.actorRef);
  if(privateActor(a)||e.side==='npc'){
   const label=unknown;
   delete e.actorRole;delete e.extraActivations;delete e.skill;
   names.set(e.actorRef,label);e.label=label;
  }
 }
 function walk(obj){
  if(!obj||typeof obj!=='object')return;
  if(names.has(obj.sourceActorRef))delete obj.sourceSkill;
  if(names.has(obj.actorRef)&&obj.gmOnly){delete obj.sourceLabel;delete obj.sourceId}
  for(const [key,ref] of [['actorLabel','actorRef'],['sourceLabel','sourceActorRef'],['claimedLabel','claimedBy'],['activeActorLabel','activeActorRef'],['label','actorRef']]){
   if(own(obj,key)&&names.has(obj[ref]))obj[key]=names.get(obj[ref]);
  }
  Object.values(obj).forEach(walk);
 }
 walk(copy);if(scene)keys31(copy,state31(scene));return copy
}
export function mountPresentation(root,a){
 if(!game.user?.isGM||!privateActor(a)||!a?.uuid||root.querySelector('[data-publish27]'))return;
 const host=root.querySelector('.window-header')??root.querySelector('[data-genesys-sheet-tabs]');if(!host)return;
 const b=document.createElement('button');b.type='button';b.dataset.publish27='';b.className='gv33-trigger';b.textContent='Player view'
 b.onclick=e=>{e.preventDefault();e.stopPropagation();editor33(a,identity33)}
 const close=host.querySelector('[data-action="close"]')
 if(close?.parentNode===host)host.insertBefore(b,close);else host.append(b)

}
const rendered=new Map();
function refresh(){
 for(const [root,entry] of rendered){
  if(!root.isConnected){rendered.delete(root);continue}
  paint(root,entry);
 }
 Hooks.callAll('genesysPresentationChanged');
}
function paint(root,{id}){
 const approved=local('message',id),name=approved.displayName;
 const img=root.querySelector?.('.gv31-portrait');
 if(img){
  const key=img.dataset.portraitKey;
  const ref=key&&state31()?.entries?.find(e=>e.side==='npc'&&e.portraitKey31===key)?.actorRef;
  const actor=ref&&byRef(ref);
  img.src=approved.portrait??(actor&&presentation(actor).portrait)??art31(actor);
 }
 for(const node of root.querySelectorAll('.gv31-name'))node.textContent=name;
 for(const node of root.querySelectorAll('.message-header .message-sender,.gv27-result > strong'))node.textContent=name;
}
export function register27(){
 register33();
 Hooks.on("renderChatMessageHTML",paint36);
 // Kept only for explicit removal of legacy v1 public records.
 game.settings.register(SID,KEY,{scope:'world',config:false,type:Object,default:{}});
 Hooks.on('renderChatMessageHTML',(msg,root)=>{
  if(restore32(msg,root)){
   if(msg.flags?.[SID]?.localCard32)globalThis.Hooks?.callAll?.('genesysPrivateRollRestored',msg,root);
   return;
  }
  const cmd=msg.getFlag?.(SID,'initiativeRequest'),reply=msg.getFlag?.(SID,'initiativeReply');
  if(cmd?.id&&cmd.name&&(!reply||reply.ok===true)&&msg.whisper?.length&&/^<p>Encounter command (requested|completed)\.<\/p>$/.test(msg.content)){
   root?.classList?.add('gv30-internal');
   return;
  }
  const flag=msg.getFlag?.(SID,'publicRollV1')??msg.getFlag?.(SID,'encounterRollV1');
  const old=root.querySelector?.('.gv27-result:not(:has(.gv30-outcome))');
  if(old&&flag?.version===1&&typeof flag.displayName==='string'&&typeof flag.kind==='string')old.outerHTML=card30(flag);
  if(flag?.version!==1||flag.displayName!==unknown||!msg.id||!root?.querySelectorAll)return;
  root.classList?.add('gv30-masked');
  for(const el of rendered.keys())if(!el.isConnected)rendered.delete(el);
  const entry={id:msg.id};rendered.set(root,entry);paint(root,entry);
 });
}
export function install27(){
 clearPlayerCache32();
 const api={version:2,read:key=>local('actor',key),readMessage:id=>local('message',id),refresh,
  connect(t){
   if(!t||['read','readMessage',...(game.user?.isGM?['publish','bindMessage']:[])].some(k=>typeof t[k]!=='function'))throw Error('Incomplete private delivery adapter');
   transport=t;refresh();
   return ()=>{if(transport===t){transport=null;refresh()}};
  }};
 if(game.user?.isGM){
  Object.assign(api,{publish,showPrivate,async clearLegacy(){
   if(!game.user?.isGM)throw Error('GM required');
   const old=game.settings.get(SID,KEY)??{};
   if(Object.keys(old).length)await game.settings.set(SID,KEY,{});
   if(Object.keys(game.settings.get(SID,KEY)??{}).length)throw Error('Legacy data still present');
  }});
  if(Object.keys(game.settings.get(SID,KEY)??{}).length)globalThis.ui?.notifications?.warn('Old global Reveal data exists. Review the 0.1.2028 migration guide.');
 }
 Object.defineProperty(game,'genesysPresentation',{value:Object.freeze(api),configurable:true});
}
