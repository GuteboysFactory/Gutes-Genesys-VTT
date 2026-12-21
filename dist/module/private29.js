// The transport supplies the authenticated session. It must not accept a user id from the body.
export function privateClient(transport){
 const fields=(v,keys)=>v&&Object.keys(v).sort().join(',')===keys
 function check(ok){if(!ok)throw Error('Protected attack unavailable')}
 function card(v){
  check(fields(v,'displayName,kind,outcome,version')&&v.version===1&&v.kind==='combat'&&v.displayName==='Player'&&['success','failure'].includes(v.outcome))
  return Object.freeze({...v})
 }
 const pending=new Map()
 async function read(){
  const v=await transport.read()
  check((fields(v,'cards,offer')||fields(v,'cards'))&&Array.isArray(v.cards))
  const out={cards:v.cards.map(card)}
  if(v.offer){
   const o=v.offer
   check(fields(o,'action,revision,target')&&o.action==='melee'&&Number.isSafeInteger(o.revision)&&typeof o.target==='string'&&/^[a-f0-9]{40}$/.test(o.target))
   out.offer=Object.freeze({...o})
  }
  return out
 }
 async function attack(o){
  const k=o.target+':'+o.revision
  if(!pending.has(k))pending.set(k,crypto.randomUUID())
  const commandId=pending.get(k)
  return card(await transport.attack({target:o.target,revision:o.revision,action:'melee',commandId}))
 }
 return Object.freeze({read,attack})
}
export async function mountPrivate29(root,api){
 if(!api||!root)return
 const slot=document.createElement('div')
 slot.className='gv-turnline'
 const host=root.querySelector('.gv-pop')??root
 host.querySelector('[data-private29]')?.remove()
 slot.dataset.private29='';host.append(slot)
 async function paint(){
  const view=await api.read()
  slot.replaceChildren()
  if(view.cards.length)slot.append('Player · Combat · '+view.cards.at(-1).outcome)
  if(view.offer){
   const b=document.createElement('button');b.type='button';b.textContent='Melee · Unknown figure'
   b.onclick=async()=>{
    if(b.disabled)return
    b.disabled=true
    try{await api.attack(view.offer);await paint()}
    catch{slot.textContent='Check protected turn status before retrying.'}
   }
   slot.append(b)
  }
  slot.hidden=!slot.childNodes.length
 }
 try{await paint()}catch{slot.textContent='Protected attack unavailable.'}
}

// Explicit local pilot. No code, credential or endpoint is stored in Foundry settings.
export async function connectPilot29(){
 if(location.origin!=='http://localhost:30000')throw Error('Local test requires http://localhost:30000')
 const {modal}=await import('./talents26.js')
 const code=await modal('Private NPC · Local test','<p>Isolated test. This does not change your world or protect existing world Actors.</p><label>Test code<input name="pilot" type="password" autocomplete="off" required pattern="[a-f0-9]{48}"></label>',null,el=>el.querySelector('input').value,'Connect')
 if(!code)return
 async function post(url,body={}){
  const res=await fetch('http://127.0.0.1:41729/'+url,{method:'POST',redirect:'error',cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',headers:{Authorization:'Bearer '+code,'Content-Type':'application/json'},body:JSON.stringify(body)})
  if(!res.ok)throw Error('Local test connection refused')
  return res.json()
 }
 const transport={read:()=>post('view'),attack:c=>post('attack',c)}
 await privateClient(transport).read()
 game.genesysConnectPrivateAttack(transport)
 const dialog=document.createElement('dialog');dialog.className='gv26'
 dialog.innerHTML='<h2>Private NPC · Test</h2><p>Fixed melee attack · Isolated database</p><main></main><footer><button type="button">Refresh</button><button type="button">Disconnect</button></footer>'
 const repaint=()=>mountPrivate29(dialog.querySelector('main'),game.genesysPrivateAttack)
 dialog.querySelector('button').onclick=repaint
 dialog.querySelector('button:last-child').onclick=()=>dialog.close()
 dialog.onclose=()=>{game.genesysConnectPrivateAttack(null);dialog.remove()}
 document.body.append(dialog);dialog.showModal();await repaint()
}
