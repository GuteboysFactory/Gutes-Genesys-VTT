import {openAdversaryLibrary,requireAdversaryGM} from './adversary-library.js';
import {createAdversaryFromTemplate} from './adversary-forge.js';
import {offerAdversaryPlacement} from './adversary-transfer.js';
import {validateAdversaryImage} from './adversary-art.js';
let pending=false;
export function acceptsForgeDrop(event, view=globalThis.canvas) {
 return Boolean(game.user?.isGM && game.users?.activeGM?.id===game.user.id && view?.ready && view.activeLayer===view.tokens && !event.shiftKey && Array.from(event.dataTransfer?.items??[]).some(i=>i.kind==='file'&&['image/png','image/jpeg','image/webp'].includes(i.type)));
}
export async function completeForgeDrop(template,file,scene,point) {
 const validateContext=()=>{requireAdversaryGM();if(canvas.scene?.id!==scene.id)throw Error('Scene changed. Drop the image again on the intended scene.');};
 validateContext();
 const actor=await createAdversaryFromTemplate(template,{file,validateContext});
 try{validateContext();return await offerAdversaryPlacement(actor,{scene,point,hidden:false});}
 catch(error){
  // Only our newly created Actor is eligible for cleanup, never a source or existing NPC.
  if(game.user?.isGM&&game.users?.activeGM?.id===game.user.id){try{await actor.delete();}catch{ui.notifications.warn(`${actor.name} remains in Actors; placement failed.`);}}
  else ui.notifications.warn(`${actor.name} remains in Actors. The controlling GM changed.`);
  throw error;
 }
}
export function openPortraitDrop({file,clientX,clientY}) {
  requireAdversaryGM();
  if(!canvas.ready || canvas.activeLayer!==canvas.tokens || !Number.isFinite(clientX)||!Number.isFinite(clientY))
    throw Error('Drop a portrait on the active token layer.');
  if(pending)throw Error('Finish the current Forge placement first.');
  validateAdversaryImage(file);
  const scene=canvas.scene,point=canvas.canvasCoordinatesFromClient({x:clientX,y:clientY});
  pending=true;
  // DOM preview avoids attaching arbitrary containers to Foundry render groups.
  const preview=document.createElement('img'),url=URL.createObjectURL(file);
  preview.src=url;preview.alt='Pending Forge token';Object.assign(preview.style,{position:'fixed',left:`${clientX-40}px`,top:`${clientY-40}px`,width:'80px',height:'80px',objectFit:'contain',pointerEvents:'none',zIndex:'100',opacity:'0.7'});document.body.append(preview);
  const cleanup=()=>{preview.remove();URL.revokeObjectURL(url);pending=false;};
  return openAdversaryLibrary({file,onSelect:(raw,image)=>completeForgeDrop(raw,image,scene,point),onClose:cleanup}).catch(e=>{cleanup();throw e;});

}
function delegated(){
  const tome=game.modules?.get('adventurers-tome');
  return !!(tome?.active && tome.api?.genesysAdversaries?.handlesCanvasDrop===true);
}
Hooks.on('renderActorDirectory',(app,html)=>{
  const root=html?.[0]??html??app.element;
  const header=root?.querySelector?.('.directory-header');
  if(!header||!game.user?.isGM||game.users?.activeGM?.id!==game.user.id||delegated()||header.querySelector('[data-gv-library]'))return;
  const button=document.createElement('button');
  button.type='button';button.dataset.gvLibrary='1';button.textContent='Adversary Library';
  button.onclick=()=>openAdversaryLibrary().catch(e=>ui.notifications.warn(e.message));
  header.append(button);
});
Hooks.once('ready',()=>{
  game.genesysAdversaries=Object.freeze({
    version:1,openLibrary:()=>openAdversaryLibrary(),openPortraitDrop,
    acceptsDrop:e=>e.target===(canvas.app?.canvas??canvas.app?.view)&&acceptsForgeDrop(e)
  });
  if(delegated())document.querySelectorAll("[data-gv-library]").forEach(button=>button.remove());
  const eligible=e=>!delegated()&&game.genesysAdversaries.acceptsDrop(e);
  document.addEventListener('dragover',event=>{
    if(eligible(event)){event.preventDefault();event.dataTransfer.dropEffect='copy';}
  },true);
  document.addEventListener('drop',async event=>{
    if(!eligible(event))return;
    event.preventDefault();event.stopImmediatePropagation();
    const files=Array.from(event.dataTransfer.files??[]);
    if(files.length!==1)return ui.notifications.warn('Drop one portrait at a time.');
    try{await openPortraitDrop({file:files[0],clientX:event.clientX,clientY:event.clientY});}
    catch(e){ui.notifications.warn(e.message);}
  },true);
});
