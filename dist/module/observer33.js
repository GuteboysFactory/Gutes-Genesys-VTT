const sid='genesys-vtt', key='knownProfile33'
const fields=[
 ['occupation','Occupation','What do they do?',70],
 ['home','Home','Town or region',70],
 ['met','First met','Where did the party meet them?',90],
 ['appearance','First impression','Describe what the party noticed.',420],
 ['ties','Connections','People or groups the party knows about.',420],
 ['learned','What you know','Add discoveries the group has made.',1200],
 ['promises','Promises & requests','What did they ask or offer?',650]
]
export function known33(a){
 const source=a?.getFlag?.(sid,key)??a?.flags?.[sid]?.[key]
 const out={}
 for(const [k,,,limit] of fields){
  const v=source?.[k]
  if(typeof v==='string'&&v.trim())out[k]=v.trim().slice(0,limit)
 }
 return out
}
function el(tag,cls,text){
 const e=document.createElement(tag);e.className=cls
 if(text)e.textContent=text
 return e
}
function window33(title,edit=false){
 const d=el('dialog','gv33'+(edit?' gv33-edit':''))
 d.setAttribute('aria-label',title)
 const h=el('header','gv33-top'),x=el('button','gv33-close','×')
 x.type='button';x.setAttribute('aria-label','Close');x.onclick=()=>d.close()
 h.append(el('span','gv33-diamond','◆'),el('span','gv33-label',title),el('i','gv33-line'),x)
 d.append(h)
 d.addEventListener('close',()=>d.remove())
 d.onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();d.close()}}
 h.onpointerdown=e=>{
  if(e.target===x||e.button!==0)return
  const r=d.getBoundingClientRect(),dx=e.clientX-r.left,dy=e.clientY-r.top
  h.setPointerCapture(e.pointerId)
  h.onpointermove=m=>{
   d.style.margin='0';d.style.inset='auto'
   d.style.left=Math.max(0,Math.min(innerWidth-d.offsetWidth,m.clientX-dx))+'px'
   d.style.top=Math.max(0,Math.min(innerHeight-d.offsetHeight,m.clientY-dy))+'px'
  }
  h.onlostpointercapture=()=>h.onpointermove=null
 }
 return d
}
function draw(d,{name,portrait,known}){
 const body=el('div','gv33-body'),hero=el('div','gv33-hero'),pic=el('div','gv33-frame'),img=el('img','')
 img.src=portrait;img.alt=name;img.draggable=false;pic.append(img)
 const bio=el('div','gv33-bio')
 bio.append(el('h2','',name))
 const rows=el('dl','')
 for(const [k,label] of fields.slice(0,3))if(known[k])rows.append(el('dt','',label),el('dd','',known[k]))
 if(rows.childElementCount)bio.append(rows)
 hero.append(pic,bio);body.append(hero)
 for(const [k,label] of fields.slice(3)){
  if(!known[k])continue
  const block=el('section','gv33-section'),heading=el('h3','',label)
  heading.append(el('i','gv33-line'))
  block.append(heading,el('p','',known[k]));body.append(block)
 }
 const prev=d.querySelector('.gv33-body')
 if(prev)prev.replaceWith(body);else d.append(body)
}
let current
export function close33(){current?.d.close();current=null}
export function observer33(a,identity,level){
 const data=()=>({...identity(a),known:known33(a)})
 if(current?.a===a&&current.d.open){draw(current.d,data());return}
 close33()
 const d=window33('Known character')
 current={a,d,refresh:()=>{if(level(a)!=='read')close33();else draw(d,data())}}
 d.addEventListener('close',()=>{if(current?.d===d)current=null})
 draw(d,data());document.body.append(d);d.show()
}
export function register33(){
 const refresh=a=>{if(current&&(current.a===a||current.a.uuid===a?.uuid))current.refresh()}
 Hooks.on('updateActor',refresh)
 Hooks.on('updateToken',t=>refresh(t.actor))
 Hooks.on('deleteActor',a=>{if(current?.a===a)close33()})
 Hooks.on('genesysPresentationChanged',()=>current?.refresh())
}
export function editor33(a,identity){
 if(!game.user?.isGM||a.system?.role==='pc')return
 const d=window33('Player view · '+a.name,true)
 const form=el('form','gv33-form'),saved=known33(a)
 form.append(el('p','gv33-help','Only checked fields appear on the Observer sheet. Share party knowledge only. Unchecked text is discarded on save.'))
 const values=()=>Object.fromEntries(fields.flatMap(([k])=>{
  const v=form.elements.namedItem(k).value.trim()
  return form.elements.namedItem('show_'+k).checked&&v?[[k,v]]:[]
 }))
 for(const [k,label,placeholder,limit] of fields){
  const row=el('div','gv33-row'),l=el('label',''),c=el('input',''),f=el(limit>100?'textarea':'input','')
  c.type='checkbox';c.name='show_'+k;c.checked=!!saved[k];c.setAttribute('aria-label','Share '+label)
  f.name=k;f.maxLength=limit;f.placeholder=placeholder;f.value=saved[k]||'';f.setAttribute('aria-label',label)
  l.append(c,document.createTextNode(label));row.append(l,f);form.append(row)
 }
 const foot=el('footer',''),preview=el('button','','Preview'),save=el('button','','Share changes')
 preview.type='button';save.type='submit'
 preview.onclick=()=>{
  const view=window33('Player preview')
  draw(view,{...identity(a),known:values()});document.body.append(view);view.showModal()
 }
 foot.append(preview,save);form.append(foot)
 form.onsubmit=async e=>{
  e.preventDefault()
  if(!game.user?.isGM||save.disabled)return
  if(JSON.stringify(saved)!==JSON.stringify(known33(a)))return ui.notifications.warn('This profile changed. Reopen Player view.')
  const next=values()
  // Remove unchecked fields explicitly. Foundry merges nested objects by default.
  const path='flags.'+sid+'.'+key+'.',patch={}
  for(const [k] of fields){
   if(next[k])patch[path+k]=next[k]
   else if(saved[k])patch[path+'-='+k]=null
  }
  save.disabled=true
  try{
   if(Object.keys(patch).length)await a.update(patch)
   d.close()
  }catch{ui.notifications.error('Could not update player view.');save.disabled=false}
 }
 d.append(form);document.body.append(d);d.showModal()
}
