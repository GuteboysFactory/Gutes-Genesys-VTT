const sid='genesys-vtt'
export function field32(){
 if(!globalThis.game?.user?.isGM)return ''
 return '<label class="gv32-visibility">Roll visibility<select name="visibility32"><option value="public">Public</option><option value="details">Hide Details</option><option value="secret">Secret · GM only</option></select></label>'
}
export function mode32(v){
 return globalThis.game?.user?.isGM&&['details','secret'].includes(v)?v:'public'
}
// The shared message contains only a random lookup key. Private markup stays on the rolling GM tab.
const cache=new Map()
function prefix(){return 'gv32:'+game.world?.id+':'+game.user.id+':'}
function remember(id,card){
 const key=prefix()+id
 cache.set(key,card)
 if(cache.size>100)cache.delete(cache.keys().next().value)
 try{
  const k=prefix()+'list',list=JSON.parse(sessionStorage.getItem(k)||'[]')
  const old=list.indexOf(key)
  if(old>=0)list.splice(old,1)
  while(list.length>=100)sessionStorage.removeItem(list.shift())
  sessionStorage.setItem(key,JSON.stringify(card))
  sessionStorage.setItem(k,JSON.stringify([...list,key]))
 }catch{}
}
export function keep32(data,full,mode,alias,resolve,sharedPublic=false){
 if(!globalThis.game?.user?.isGM||typeof full!=='string'||!game.user.id)return data
 const id=globalThis.crypto?.randomUUID?.()??globalThis.foundry?.utils?.randomID?.(32)
 if(!id)return data
 remember(id,{full,mode,alias,resolve,sharedPublic})
 return {...data,flags:{...data.flags,[sid]:{...data.flags?.[sid],localCard32:id}}}
}
export function restore32(msg,root){
 if(!globalThis.game?.user?.isGM||!game.user.id)return false
 const id=msg.getFlag?.(sid,'localCard32')
 if(typeof id!=='string'||!/^[a-zA-Z0-9-]{24,48}$/.test(id))return false
 const author=msg.author?.id??msg.author
 if(author&&author!==game.user.id)return false
 let card=cache.get(prefix()+id)
 if(!card)try{card=JSON.parse(sessionStorage.getItem(prefix()+id))}catch{}
 const host=root?.querySelector?.('.message-content')
 if(!card?.full||!host)return false
 // Keep the exact published card for both roles; the local resolve state
 // and full GM history remain available without replacing Tome stage nodes.
 if(card.sharedPublic&&card.mode==='public')return true
 const tmp=document.createElement('template')
 tmp.innerHTML=card.full
 for(const el of tmp.content.querySelectorAll('*')){
  if(!['SECTION','DIV','P','B','HEADER','STRONG','SMALL','SPAN','I','BR','EM','IMG','HR','DETAILS','SUMMARY'].includes(el.tagName)){el.remove();continue}
  for(const att of [...el.attributes]){
   if(['class','title','alt','aria-label','data-die-type','data-die-index','data-face-index'].includes(att.name))continue
   if(el.tagName==='IMG'&&att.name==='src'&&!/^\s*(javascript|data):/i.test(att.value))continue
   el.removeAttribute(att.name)
  }
 }
 const note=document.createElement('small');note.className='gv32-note'
 note.textContent=({public:'Public',details:'Players · Result only',secret:'Secret · GM only',protected:'Protected result'})[card.mode]||'GM'
 // Tome may have run before us. Its completion callback holds the original
 // preview and pending nodes, so update their contents without replacing them.
 const slot=host.querySelector('[data-at-dice-stage]')
 const outcome=tmp.content.querySelector('.gv-outcome')
 if(slot&&outcome)outcome.dataset.atDiceStage=slot.dataset.atDiceStage
 const pending=host.querySelector('.at-dice-result-pending')
 if(pending&&slot&&outcome&&pending.parentElement===slot){
  pending.replaceChildren(...outcome.childNodes)
  outcome.replaceChildren(...slot.childNodes)
  host.replaceChildren(note,tmp.content)
 }else if(pending){
  pending.replaceChildren(note,tmp.content)
 }else{
  // If Tome runs next, the copied stage key lets it gate just the outcome.
  host.replaceChildren(note,tmp.content)
 }
 const sender=root.querySelector('.message-sender')
 if(sender&&card.alias)sender.textContent=card.alias
 return true
}
export function secret32(content,alias,resolve){
 if(!game.user?.isGM||!game.user.id)return null
 return foundry.documents.ChatMessage.create(keep32({speaker:{alias:'Gamemaster'},whisper:[game.user.id],rolls:[],content:'<p>Private roll · GM session</p>'},content,'secret',alias,resolve))
}

export function clearPlayerCache32(){
 if(game.user?.isGM)return
 cache.clear()
 try{for(const key of Object.keys(sessionStorage))if(key.startsWith('gv32:')||key.startsWith('gv43:'))sessionStorage.removeItem(key)}catch{}
}

// GM-only spending state follows the private card. Never send it in ChatMessage flags.
export function privateState34(m,side,next){
 if(!globalThis.game?.user?.isGM||!game.user.id||(m.author?.id??m.author)!==game.user.id)return
 const id=m.flags?.[sid]?.localCard32
 if(typeof id!=='string'||!/^[a-zA-Z0-9-]{24,48}$/.test(id))return
 const key=prefix()+id
 let card=cache.get(key)
 if(!card)try{card=JSON.parse(sessionStorage.getItem(key))}catch{}
 if(!card?.resolve||card.bound&&card.bound!==m.id)return
 if(!card.bound){card.bound=m.id;remember(id,card)}
 if(side&&next){
  card.resolve[side]=structuredClone(next)
  remember(id,card)
 }
 return card.resolve
}
