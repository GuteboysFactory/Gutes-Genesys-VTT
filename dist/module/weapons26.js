import {modal,esc} from './talents26.js';
import {parseQualityText} from '../domain/items/qualities.js';
export function equip(res,plan={}){
 const items=[];
 for(const row of res.items){
  if(row.definition?.itemType!=='weapon'){items.push(row);continue}
  for(let i=0;i<row.quantity;i++){
   const slot=row.id+'-'+i,definition=plan[slot]??row.definition;
   items.push({slot,id:definition.id,definition,quantity:1})
  }
 }
 for(const [slot,definition] of Object.entries(plan))if(slot.startsWith('extra26-'))items.push({slot,id:definition.id,definition,quantity:1});
 return {...res,items};
}
export function armory(draft){
 return '<div class="genesys-creator-gear-group"><h3>Weapons · Final loadout</h3>'+ (draft?.startingGearResolution?.items??[]).filter(x=>x.slot).map(x=>'<p>'+esc(x.definition.label)+' <button type="button" data-weapon26="'+esc(x.slot)+'">Replace</button>'+(draft.weapons26?.[x.slot]?'<button type="button" data-clear26="'+esc(x.slot)+'">'+(x.slot.startsWith('extra26-')?'Remove':'Restore')+'</button>':'')+'</p>').join('')+'<button type="button" data-weapon26="">＋ Library / Custom weapon</button></div>'
}
export async function chooseWeapon(settingId,skills){
 const rows=(game.genesysEquipment?.listDefinitions?.(settingId)??[]).filter(x=>x.itemType==='weapon');
 const select=(name,values)=>'<label>'+name+'<select name="'+name+'">'+values.map(x=>'<option>'+esc(x)+'</option>').join('')+'</select></label>';
 const body='<input type="search" placeholder="Search weapons"><select name="item" size="6">'+rows.map((x,j)=>'<option value="'+j+'">'+esc(x.label)+' · '+esc(x.system.skillId)+' · '+esc(x.system.damage)+'</option>').join('')+'</select><label><input type="checkbox" name="custom">Custom weapon</label><section hidden><label>Name<input name="label" placeholder="Weapon name"></label>'+select('skillId',skills.filter(x=>x.category==='combat').map(x=>x.id))+select('range',['engaged','short','medium','long','extreme'])+select('damageCharacteristic',['auto','none','brawn','agility','intellect','willpower','cunning','presence'])+['damage','critical','encumbrance','hardPoints','price','rarity'].map(k=>'<label>'+k+'<input type="number" min="0" name="'+k+'" value="0"></label>').join('')+'<label>Qualities<input name="qualities" placeholder="Vicious 2, Pierce 1"></label></section>';
 return modal('Weapon Library',body,el=>{
  const f=el.querySelector('form').elements,s=el.querySelector('[type=search]'),list=el.querySelector('[name=item]');
  s.oninput=()=>{list.selectedIndex=-1;for(const opt of list.options)opt.hidden=!opt.text.toLowerCase().includes(s.value.toLowerCase())};
  f.custom.onchange=()=>{el.querySelector('section').hidden=!f.custom.checked;list.disabled=s.disabled=f.custom.checked}
 },el=>{
  const {item,custom,label,qualities,...system}=Object.fromEntries(new FormData(el.querySelector('form')));
  if(!custom){if(!rows[item])throw Error('Choose a weapon.');return rows[item]}
  if(!label.trim()||!system.skillId)throw Error('Choose a name and combat skill.');
  const q=parseQualityText(qualities);if(q.unknown.length)throw Error('Unknown qualities: '+q.unknown.join(', '));
  for(const k of ['damage','critical','encumbrance','hardPoints','price','rarity'])system[k]=Number(system[k]);
  return {id:'custom-'+foundry.utils.randomID(),sourceType:'custom',settingId,label:label.trim(),itemType:'weapon',system:{...system,qualities:q.qualities,equipped:false,attackMode:'auto'}}
 },'Use weapon')
}
