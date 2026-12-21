import {ready,equipped,dropped,broken,natural,armorDelta} from './equipment-state.js';
import {equipmentClick} from './initiative-service.js';
export function mountEquipment(root,a){
 const snap=game.genesysCombatRuntime?.actorCombatSnapshot(a);
 if(snap){
  const stats=root.querySelectorAll('.genesys-header-vitals strong');
  for(const [index,value,axis] of [[2,snap.soak],[3,snap.meleeDefense,'melee'],[4,snap.rangedDefense,'ranged']]){
   const el=stats[index];if(!el)continue;
   el.textContent=value;
   el.parentElement.title=axis?game.genesysPhysicalRules?.actorDefense(a,axis).sources.map(s=>s.label+' '+s.value).join(' · ')??'':'Stored '+a.system.soak+' · Armor adjustment '+armorDelta(a);
  }
 }
 for(const row of root.querySelectorAll('.genesys-item-row[data-item-id]')){
  if(row.closest('[data-genesys-tab-panel="actions"]'))continue;
  const i=a.items.get(row.dataset.itemId),name=row.querySelector('.genesys-item-name');
  if(!name||!i||!['weapon','armor','gear','implement'].includes(i.type))continue;
  if(natural(i)){if(!row.querySelector('[data-ready-item]'))name.insertAdjacentHTML('beforebegin','<span data-ready-item title="Natural">—</span>');continue;}
  if(i.type==='weapon'&&!ready(i,a))for(const b of row.querySelectorAll('[data-action="rollCombatWeapon"],[data-action="rollWeapon"]'))b.disabled=true;
  if(row.querySelector('[data-v1753-implement-equipped],[data-toggle-magic-implement]')||row.querySelector('[data-ready-item]'))continue;
  const wrap=document.createElement('span'),box=document.createElement('input');
  wrap.dataset.readyItem=i.id;wrap.style.cssText='display:flex;align-items:center;gap:5px;min-width:0';
  box.type='checkbox';box.checked=equipped(i)&&!dropped(i);
  box.style.cssText='width:16px;height:16px;flex:0 0 16px;margin:0;accent-color:#c69858';
  box.title='Equipped · '+(broken(i,a)?'Damaged · unavailable':dropped(i)?'Dropped · pick up':i.type==='weapon'?'In hand':'Equipped')+' · '+i.name;
  box.setAttribute('aria-label',box.title);box.disabled=!a.isOwner||broken(i,a)&&!box.checked;
  name.before(wrap);wrap.append(box);
  if(dropped(i))name.append(' · Dropped ↥')
  box.onclick=e=>e.stopPropagation();
  box.onchange=async e=>{
   e.stopPropagation();box.disabled=true;
   try{await equipmentClick(a,i)}catch(err){ui.notifications.warn(err.message)}
   finally{box.checked=equipped(i);box.disabled=!a.isOwner}
  };
 }
}
