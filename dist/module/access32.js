import {isGenesysActor} from '../domain/adversaries/actor-types.js';
import {observer33,close33} from './observer33.js'
import {art31,eligible31} from './encounter31.js'
export function level32(a){
 const user=globalThis.game?.user
 if(!a||a.system?.role==='pc'||user?.isGM||a.isOwner||a.testUserPermission?.(user,'OWNER'))return 'full'
 if(a.testUserPermission?.(user,'OBSERVER'))return 'read'
 if(a.testUserPermission?.(user,'LIMITED'))return 'portrait'
 return 'none'
}
export function regular32(a){
 return isGenesysActor(a)&&eligible31(a)&&a.system?.role!=='pc'
}
// A player view receives two display values, never an Actor or its embedded documents.
let playerWindow
export function playerSheet32({name,portrait}){
 playerWindow?.close()
 const dialog=document.createElement('dialog')
 playerWindow=dialog
 dialog.className='gv32-view'
 dialog.setAttribute('aria-label',name)
 const head=document.createElement('header'),close=document.createElement('button'),img=document.createElement('img'),title=document.createElement('strong')
 title.textContent=name
 img.src=portrait;img.alt=name;img.draggable=false
 close.type='button';close.textContent='×';close.title='Close';close.setAttribute('aria-label','Close');close.onclick=()=>dialog.close()
 head.append(title,close);dialog.append(head,img);document.body.append(dialog)
 dialog.onclose=()=>{if(playerWindow===dialog)playerWindow=null;dialog.remove()}
 dialog.onkeydown=e=>{if(e.key==='Escape')dialog.close()}
 head.onpointerdown=e=>{
  if(e.target===close||e.button!==0)return
  const r=dialog.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top
  head.setPointerCapture(e.pointerId)
  head.onpointermove=ev=>{
   dialog.style.margin='0';dialog.style.inset='auto'
   dialog.style.left=Math.max(0,Math.min(innerWidth-r.width,ev.clientX-x))+'px'
   dialog.style.top=Math.max(0,Math.min(innerHeight-r.height,ev.clientY-y))+'px'
  }
  head.onlostpointercapture=()=>head.onpointermove=null
 }
 dialog.show();close.focus()
}
export function identity33(a){
 const grant=globalThis.game?.genesysPresentation?.read?.(a.uuid)
 const name=grant?.displayName&&grant.displayName!=='Unknown figure'?grant.displayName:eligible31(a)?a.name:'Unknown figure'
 return {name,portrait:grant?.portrait||art31(a)}
}
export function showPortrait32(a){
 close33();return playerSheet32(identity33(a))
}
export async function sheet32(sheet,a,render,args){
 const level=level32(a)
 if(level==='full')return render(...args)
 if(sheet.rendered)await sheet.close({animate:false})
 if(args[0]===true||args[0]?.force||!args.length){
  if(level==='read'){playerWindow?.close();observer33(a,identity33,level32)}
  else if(level==='portrait')showPortrait32(a)
 }
 return sheet
}
export function guard32(root,a){
 if(!root||root.dataset.gvGuard32)return
 root.dataset.gvGuard32='1'
 function guard(e){
  if(level32(a)==='full')return
  const el=e.target
  if(el.closest?.('.window-header [data-action="close"],.window-header [data-action="minimize"]'))return
  if(level32(a)==='read'&&e.type==='click'&&el.closest?.('[data-genesys-tab],summary,[data-tab]'))return
  if(e.type==='keydown'&&!['Enter',' '].includes(e.key))return
  e.preventDefault();e.stopImmediatePropagation()
 }
 for(const type of ['click','dblclick','contextmenu','drop','dragstart','submit','change','keydown'])root.addEventListener(type,guard,true)
}
