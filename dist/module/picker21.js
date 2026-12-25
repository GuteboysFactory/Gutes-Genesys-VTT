const S='genesys-vtt';
const escape=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
export async function participants(actors,{title='Add participants',header='',single=false,request=false,initial=null}={}){
 const rows=[...new Map(actors.map(a=>[a.uuid,a])).values()].sort((a,b)=>a.name.localeCompare(b.name));
 if(!rows.length)throw Error('No eligible characters.');
 const id='pick'+foundry.utils.randomID(),selected=new Set(),routes=new Map();
 const pc=a=>a.system.role==='pc',users=()=>Array.from(game.users.contents??game.users).filter(u=>!u.isGM);
 const owners=a=>users().filter(u=>pc(a)&&a.testUserPermission?.(u,'OWNER'));
 const assigned=(a,u)=>a.uuid===u.character?.uuid||a.id===u.character?.id;
 const scene=canvas.scene,tokens=()=>canvas.tokens?.placeables??[];
 const inScene=a=>tokens().some(t=>t.actor?.uuid===a.uuid&&(game.user.isGM||t.visible));
 const last=()=>game.user.getFlag?.(S,'lastRequest21')??[];
 function online(){
  const ids=[];
  for(const u of users().filter(u=>u.active)){
   const eligible=rows.filter(a=>owners(a).includes(u));
   const a=eligible.find(a=>assigned(a,u)&&inScene(a))??eligible.find(a=>assigned(a,u))??(!u.character&&eligible.length===1?eligible[0]:null);
   if(a&&!ids.includes(a.uuid)){ids.push(a.uuid);routes.set(a.uuid,u.id)}
  }return ids;
 }
 function add(ids){for(const a of rows)if(ids.includes(a.uuid)){if(single)selected.clear();selected.add(a.uuid)}}
 add(initial??(request?online():single&&rows.length===1?[rows[0].uuid]:[]));
 const tools=single?'':[['online','Online Players'],['scene','Scene'],['enc','Encounter'],['tokens','Selected'],['pc','All PCs'],['all','Select All'],...(request?[['last','Last Selection']]:[]),['clear','Clear']].map(([k,v])=>'<button type="button" data-pick="'+k+'">'+v+'</button>').join('');
 const content='<section id="'+id+'" class="gr-window pick21">'+header+'<input type="search" autofocus placeholder="Search character, player or role…" aria-label="Search participants"><div class="tools21">'+tools+'</div><strong></strong><div class="unassigned21"></div><div class="chosen21"></div><div class="rows21"></div></section>';
 let root,input,list,shown=[];
 function paint(){
  if(!root)return;
  const q=input.value.trim().toLowerCase(),picked=[],available=[];shown=[];
  rows.forEach((a,i)=>{
   const people=owners(a).sort((a,b)=>Number(b.active)-Number(a.active));
   const info=[a.system.role,inScene(a)?'Scene':'',...people.map(u=>(u.active?'Online ':'Offline ')+(u.name??u.id))].filter(Boolean).join(' · ');
   const name=a.token?.name||a.name;
   const body='<img alt="" src="'+escape(a.img||'icons/svg/mystery-man.svg')+'"><span>'+escape(name)+'<small>'+escape(info)+'</small></span>';
   if(selected.has(a.uuid)){
    const live=people.filter(u=>u.active);
    const route=live.find(u=>u.id===routes.get(a.uuid))??live.find(u=>assigned(a,u))??live[0];
    if(route)routes.set(a.uuid,route.id);else routes.delete(a.uuid);
    const control=request&&live.length>1?'<select aria-label="Recipient" data-route="'+i+'">'+live.map(u=>'<option value="'+escape(u.id)+'" '+(u===route?'selected':'')+'>'+escape(u.name)+'</option>').join('')+'</select>':'';
    picked.push('<div>'+body+control+'<button type="button" data-remove="'+i+'" title="Remove '+escape(name)+'">×</button></div>');
   }else if((name+' '+a.name+' '+info).toLowerCase().includes(q)){
    shown.push(a.uuid);available.push('<label><input type="'+(single?'radio':'checkbox')+'" data-add="'+i+'">'+body+'</label>');
   }
  });
  root.querySelector('.unassigned21').innerHTML=request?users().filter(u=>u.active&&!u.character&&!Array.from(selected).some(id=>routes.get(id)===u.id)).map(u=>{
   const options=rows.map((a,i)=>!selected.has(a.uuid)&&owners(a).includes(u)?'<option value="'+i+'">'+escape(a.name)+'</option>':'').join('');
   return options?'<label>'+escape(u.name)+'<select data-user="'+escape(u.id)+'"><option value="">Choose owned PC…</option>'+options+'</select></label>':'';
  }).join(''):'';
  root.querySelector('strong').textContent='Participants · '+selected.size;
  root.querySelector('.chosen21').innerHTML=picked.join('');
  list.innerHTML=available.join('')||'<small>No more matches</small>';
 }
 function mount(){
  const el=document.getElementById(id);if(!el||root===el)return;
  root=el;input=root.querySelector('input[type=search]');list=root.querySelector('.rows21');
  input.oninput=paint;
  root.onchange=e=>{
   const d=e.target.dataset;
   if(d.user&&e.target.value!==''){const a=rows[e.target.value];routes.set(a.uuid,d.user);add([a.uuid]);paint()}
   if(d.add!=null){add([rows[d.add].uuid]);paint()}
   if(d.route!=null)routes.set(rows[d.route].uuid,e.target.value);
  };
  root.onclick=e=>{
   const d=e.target.closest('button')?.dataset;if(!d)return;
   if(d.remove!=null)selected.delete(rows[d.remove].uuid);
   if(d.pick){
    const s=scene?.getFlag(S,'social20'),combat=game.genesysVtt.initiative.sceneState(scene);
    const refs=[...(s?.active?s.ids:[]),...(combat.status==='active'?combat.entries.map(e=>e.actorRef):[])];
    if(d.pick==='last'||d.pick==='clear'||d.pick==='online'){selected.clear();routes.clear()}
    if(d.pick==='last')for(const v of last())routes.set(v.uuid,v.user);
    const ids=d.pick==='online'?online():d.pick==='all'?shown:d.pick==='last'?last().map(v=>v.uuid):rows.filter(a=>({
     scene:inScene(a),enc:refs.includes(a.uuid),tokens:canvas.tokens.controlled.some(t=>t.actor?.uuid===a.uuid),pc:pc(a)
    })[d.pick]).map(a=>a.uuid);
    add(ids);
   }paint();
  };
  paint();input.focus();
 }
 const observer=new MutationObserver(mount);observer.observe(document.body,{childList:true,subtree:true});
 const hooks=['userConnected','updateUser'].map(k=>[k,Hooks.on(k,paint)]);
 try{
  const result=await foundry.applications.api.DialogV2.wait({window:{title},position:{width:520},content,modal:request,rejectClose:false,buttons:[
   {action:'cancel',label:'Cancel',callback:()=>({cancelled:true})},
   {action:'confirm',label:request?'Continue':single?'Join':'Add selected',callback:()=>{
    if(scene!==canvas.scene||!selected.size){ui.notifications.warn('Check scene and participants.');return null}
    return {who:[...selected],kind:root.querySelector('[name=kind]')?.value,routes};
   }}]});
  return result&&Array.isArray(result.who)&&result.who.length?result:null;
 }finally{observer.disconnect();for(const [k,h] of hooks)Hooks.off?.(k,h)}
}
