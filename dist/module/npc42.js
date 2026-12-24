import {attach44,clearReview} from './vault44.js';
const sections={talents:'Talents',abilities:'Abilities',gmInstructions:'GM instructions'};
const PROFILE='privateCharacterProfileV2';
const NPC='privateNpcV1';
function provider(capability=NPC){
 try{
  if(!game.user?.isGM)return;
  const mod=game.modules?.get('adventurers-tome');
  const g=mod?.active!==false&&mod?.api?.genesys;
  if(g?.hasCapability?.(capability)!==true)return;
  const p=g.privateNpc;
  if((capability===PROFILE||p?.version===1)&&typeof p?.read==='function'&&typeof p.subscribe==='function')return p;
 }catch{}
}
const bridge=()=>provider()??provider(PROFILE);
async function loadProfile(host,p,uuid,current,monster){
 if(!host||!validId(uuid)||!current()||provider(PROFILE)!==p)return;
 try{
  const result=await p.read({actorUuid:uuid},'characterProfile');
  if(!current()||provider(PROFILE)!==p||result?.status!=='ok'||result.actorUuid!==uuid||!Array.isArray(result.entries))return;
  const rows=result.entries.filter(e=>e?.fieldKey==='biography');
  if(rows.length!==1||!validId(rows[0].text)||!validId(rows[0].title))return;
  const {title,text}=rows[0];
  const heading=/^creature lore$/i.test(title.trim())?'Creature Lore':/^biography$/i.test(title.trim())?'Biography':monster?'Creature Lore':'Biography';
  const details=document.createElement('details');
  details.append(node('summary',heading),node('p',text));
  host.replaceChildren(details);
 }catch{/* The profile is optional. Never log Vault content. */}
}
const unavailable={status:'unavailable'};
const validId=s=>typeof s==='string'&&s.trim().length>0;
function valid(e){
 return e&&validId(e.assignmentId)&&validId(e.definitionId)&&validId(e.title)&&typeof e.text==='string'
 &&['gm-reference','manual-review'].includes(e.use)&&(e.rank===undefined||Number.isSafeInteger(e.rank)&&e.rank>=0)
 &&(e.enabled===undefined||typeof e.enabled==='boolean');
}
export async function read42(ref,section,uuid,p=provider()){
 if(!p||p!==provider()||!validId(uuid)||!Object.hasOwn(sections,section))return unavailable;
 const user=game.user;
 try{
  const result=await p.read(ref,section);
  if(user!==game.user||provider()!==p)return unavailable;
  if(result?.status==='not-found')return {status:'not-found'};
  if(result?.status!=='ok')return unavailable;
  if(result.actorUuid!==uuid||!Array.isArray(result.entries)||!result.entries.every(valid))return {status:'review'};
  return result;
 }catch{return unavailable}
}
function node(tag,text){
 const n=document.createElement(tag);n.textContent=text;return n;
}
function draw(host,results,p,uuid,current,root){
 const seen=new Set();
 for(const [,r] of results)for(const e of r.entries??[]){
  if(seen.has(e.assignmentId)){host.textContent='Review conflicting assignments in Tome.';return}
  seen.add(e.assignmentId);
 }
 if(results.every(([,r])=>r.status==='unavailable')){host.textContent='Vault unavailable';return}
 host.replaceChildren();
 for(const [key,r] of results){
  if(r.status==='ok'&&!r.entries.length)continue;
  const block=document.createElement('section');
  const label={review:'Review source IDs in Tome',unavailable:'Unavailable','not-found':'Not found'}[r.status];
  const rows=(r.entries??[]).filter(e=>key!=='gmInstructions'||!attach44(null,e,root,uuid,current));
  if(!label&&!rows.length)continue;
  block.append(node('b',sections[key]+' · '+(label??rows.length)));
  for(const e of rows){
   const d=document.createElement('details');
   d.append(node('summary',e.title+(key!=='gmInstructions'&&e.rank!=null?' · Rank '+e.rank:'')+(e.enabled===false?' · Disabled':'')+' · '+(e.use==='manual-review'?'Manual review':'GM reference')),
    node('p',e.text));
   // Optional Tome extension. No inferred URLs or IDs embedded in markup.
   if(e.canOpen===true&&typeof p.open==='function'){
    const button=node('button','Open in Tome');
    button.type='button';
    button.onclick=async()=>{
     if(!current()||!button.isConnected||button.disabled)return;
     button.disabled=true;
     try{
      const answer=await p.open({actorUuid:uuid,assignmentId:e.assignmentId});
      if(answer?.status==='unavailable'||answer?.status==='not-found')throw Error();
     }catch{if(current())ui.notifications.warn('Tome entry unavailable.')}
     finally{button.disabled=false}
    };
    d.append(button);
   }
   block.append(d);
  }
  host.append(block);
 }
}
// Only the current local GM view receives text. No Actor writes or shared render context.
export function mount42(sheet,root,equipment=false){
 const actor=sheet.actor,user=game.user;
 const id=()=>actor.isToken?actor.token?.baseActor?.uuid??game.actors?.get(actor.token?.actorId)?.uuid:actor.uuid;
 const uuid=id(),host=root.querySelector('[data-vault42]'),profile=root.querySelector('[data-profile48]');
 let refresh,epoch=0,subscription=0,stop,closed=false;
 const active=()=>!closed&&user===game.user&&user.isGM&&sheet.actor===actor&&uuid===id()&&root.isConnected&&equipment===!!sheet._edit42;
 root.dataset.live45=actor.uuid;
 if(!equipment&&user.isGM)void import('./npc-ability-ui-v2052.js').then(api=>{if(active())api.mountNpcAbilityPanel(actor,root,active);}).catch(e=>ui.notifications.warn('Creature abilities: '+e.message));
 const clear=()=>{clearReview(root);epoch++;if(equipment)host.hidden=true;profile?.replaceChildren();host.replaceChildren();root.querySelector('[data-attacks45]')?.replaceChildren()};
 const magic=root.querySelector('[data-magic45]');
 if(magic&&user.isGM)try{
  const skills=game.genesysMagic?.getActorState(actor)?.skills??[];
  for(const s of skills.filter(s=>s.canCast&&s.actions.includes('attack'))){
   const row=node('div',''),btn=node('button','Attack');row.className='row42 attack45';btn.type='button';
   row.append(node('b','Magic · '+(s.label||s.id)),btn);magic.append(row);
   btn.onclick=async()=>{
    if(!active())return;
    try{
     const lib=await import('./combat-service.js');
     const target=lib.resolveCombatTargetReference(root.querySelector('[data-combat-target]').value);
     if(!target||!active())throw Error('Select a target first.');
     game.genesysMagicComposer.open(actor,{target,preset:{skillId:s.id,actionId:'attack',effects:{}}});
    }catch(e){ui.notifications.warn(e.message)}
   };
  }
 }catch{}
 function load(){
  clear();
  const generation=epoch,p=bridge();
  if(!active()||!p||!uuid){host.textContent='Vault unavailable';return}
  if(equipment){
   if(provider()!==p)return;
   void read42({actorUuid:uuid},'gmInstructions',uuid,p).then(r=>{
    const current=()=>generation===epoch&&active()&&provider()===p;
    if(!current()||r.status!=='ok'||new Set(r.entries.map(e=>e.assignmentId)).size!==r.entries.length)return;
    let count=0;
    for(const entry of r.entries)if(attach44(null,entry,root,uuid,current))count++;
    host.hidden=!count;host.textContent='Private attacks · GM only';
   });return;
  }
  void loadProfile(profile,p,uuid,()=>generation===epoch&&active(),actor.type==='monster');
  if(provider()!==p)return;
  host.textContent='Reading Vault…';
  Promise.all(Object.keys(sections).map(async k=>[k,await read42({actorUuid:uuid},k,uuid,p)])).then(rows=>{
   if(generation!==epoch)return;
   if(!active()||bridge()!==p){clear();return}
   if(provider()!==p){host.replaceChildren();return}
   draw(host,rows,p,uuid,()=>generation===epoch&&active()&&provider()===p,root);
   if(!host.hasChildNodes()&&provider(PROFILE)!==p)host.textContent='No private entries.';
  });
 }
 function dispose(){
  clearTimeout(refresh);closed=true;subscription++;clear();
  try{stop?.()}catch{}
  stop=null;
 }
 function start(){
  sheet._paused42=false;
  const serial=++subscription;
  clear();
  try{stop?.()}catch{}
  stop=null;
  try{
   const p=bridge();
   if(active()&&p){
    stop=p.subscribe(()=>{
     if(serial!==subscription)return;
     clear();
     const revision=epoch;
     clearTimeout(refresh);
     refresh=setTimeout(()=>{
      if(serial!==subscription||revision!==epoch)return;
      if(active()&&bridge()===p)load();else host.textContent='Vault unavailable';
     },100);
    });
    if(typeof stop==='function'){load();return}
   }
  }catch{}
  subscription++;clear();host.textContent='Vault unavailable';
 }
 if(!equipment)root.querySelector('[data-refresh42]').onclick=start;
 const preview=sheet.element.querySelector('[data-publish27]');
 function pause(){sheet._paused42=true;subscription++;clear();try{stop?.()}catch{}stop=null;host.textContent='Paused · Refresh to resume'}
 preview?.addEventListener('click',pause,true);
 for(const key of ['target','range']){
  const el=root.querySelector('[data-combat-'+key+']');
  if(Array.from(el.options).some(o=>o.value===sheet['_npc42'+key]))el.value=sheet['_npc42'+key];
  el.onchange=ev=>{ev.stopPropagation();sheet['_npc42'+key]=el.value};
 }
 if(sheet._paused42)pause();else start();
 return ()=>{preview?.removeEventListener('click',pause,true);dispose()};
}
