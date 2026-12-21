import {actorKind} from '../domain/adversaries/actor-types.js';
const SID='genesys-vtt';
const palette={character:'#482c1d',npc:'#405a43',minion:'#854522',rival:'#762530',nemesis:'#20365c',monster:'#50335e'};
const kinds=new Map(Object.entries({pc:'character',pcs:'character','player characters':'character',npc:'npc',npcs:'npc',minion:'minion',minions:'minion',rival:'rival',rivals:'rival',nemesis:'nemesis',nemeses:'nemesis',monster:'monster',monsters:'monster'}));
export const folderKind=f=>f?.type==='Actor'?kinds.get(f.name.trim().toLowerCase()):undefined;
export function category45(a){
 if(a.system?.role==='pc')return 'character';
 return folderKind(a.folder)??actorKind(a);
}
const prefs=()=>game.settings.get(SID,'herald45')||{};
const color=v=>/^#[0-9a-f]{6}$/i.test(String(v))?String(v):null;
export function tone45(doc,options={}){
 const folder=doc.type==='Actor'?doc:doc.folder;
 const k=folder===doc?folderKind(doc):category45(doc);
 return color(options[doc.uuid])||color(options[folder?.uuid])||(folderKind(folder)&&color(folder.color))||palette[k];
}
Hooks.once('init',()=>game.settings.register(SID,'herald45',{scope:'client',config:false,type:Object,default:{}}));
function paint(el,doc){
 const shade=tone45(doc,prefs());if(!shade)return;
 el.classList.add('herald45');el.style.setProperty('--tone45',shade);
 if(el.dataset.tint45)return;
 el.dataset.tint45='1';
 el.addEventListener('contextmenu',async e=>{
  if(!game.user.isGM||!e.shiftKey)return;
  e.preventDefault();e.stopImmediatePropagation();
  const choice=await foundry.applications.api.DialogV2.wait({window:{title:'GM · Header colour'},content:'<label>Local override <input type="color" value="'+tone45(doc,prefs())+'"></label>',rejectClose:false,buttons:[{action:'reset',label:'Automatic',callback:()=>'-'},{action:'save',label:'Save',callback:(_,b,d)=>d.element.querySelector('input[type=color]').value}]});
  if(!choice||!game.user.isGM)return;
  const opts={...prefs()};if(choice==='-')delete opts[doc.uuid];else opts[doc.uuid]=color(choice);
  await game.settings.set(SID,'herald45',opts);
  el.style.setProperty('--tone45',tone45(doc,opts));ui.actors?.render();
  for(const a of game.actors)if(a===doc||a.folder?.id===doc.id)for(const app of Object.values(a.apps??{}))if(app.rendered)app.render();
 },true);
}
Hooks.on('renderActorDirectory',(_,html)=>{
 if(!game.user.isGM)return;
 for(const row of (html?.[0]??html)?.querySelectorAll?.('[data-folder-id]')??[]){
  const f=game.folders.get(row.dataset.folderId),head=row.querySelector(':scope > .folder-header,:scope > header');
  if(head&&folderKind(f))paint(head,f);
 }
});
export function sheet45(sheet){
 const head=sheet.element.querySelector('.window-header');
 if(head&&game.user.isGM)paint(head,sheet.actor);
}
export function stats45(root,group){
 const uuid=root.dataset.walletUuid;if(!uuid)return;
 const actor=globalThis.foundry?.utils?.fromUuidSync?.(uuid)??globalThis.fromUuidSync?.(uuid)??game.actors.get(root.dataset.walletId);
 if(!actor||actor.uuid!==root.dataset.walletUuid||actor.system.role!=='pc')return;
 const keys=['brawn','agility','intellect','cunning','willpower','presence'];
 for(const [i,n] of [...group.querySelectorAll('strong')].entries()){
  const key=keys[i],base=actor.system.characteristics[key];
  const shown=game.genesysCriticalLifecycle?.effectiveCharacteristic?.(actor,key,base)??base;
  n.textContent=shown;
  if(!game.user.isGM)continue;
  const el=document.createElement('input');el.className='stat45';el.type='number';el.min=1;el.max=6;el.value=shown;
  el.setAttribute('aria-label',key);el.title='Base '+base+' · Effective '+shown+' · Click to edit base';
  n.replaceChildren(el);
  el.onfocus=()=>{el.value=base;el.select()};
  el.onkeydown=e=>{if(['Enter','Escape'].includes(e.key)){e.preventDefault();e.stopPropagation();if(e.key==='Escape')el.value=base;el.blur()}};
  el.onchange=e=>e.stopPropagation();
  el.onblur=async()=>{
   const value=el.valueAsNumber;el.value=shown;
   if(value===base||!game.user.isGM)return;
   if(!Number.isInteger(value)||value<1||value>6||actor.system.characteristics[key]!==base)return ui.notifications.warn('Check the base value (1–6).');
   try{await actor.update({['system.characteristics.'+key]:value})}catch(e){ui.notifications.warn(e.message)}
  };
 }
}
