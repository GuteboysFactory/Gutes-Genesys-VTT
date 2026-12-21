import {availableRecipes,mayUseSpellbook,previewSpell,recipeForActor,saveSpell,removeSpell,spellRows} from './spellbook54.js';
import {getSceneTurnActionEligibility} from './initiative-service.js';
let active=null;
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;");
export function closeBook54(){if(active?.open)active.close();}
export function openBook54(actor,openComposer,{target,check,library=false}={}){
 if(!mayUseSpellbook(actor)||!game?.genesysMagic)return null;
 closeBook54();
 const dialog=document.createElement('dialog');
 dialog.className='genesys-spellbook54';
 dialog.innerHTML=`<header><div><strong>Spellbook</strong><small>${esc(actor.name)}</small></div><button type="button" data-book-close aria-label="Close">×</button></header>
 <div class="spell54-book-toolbar"><button type="button" data-book-tab="personal">My Spells</button><button type="button" data-book-tab="library">Spell Library</button><button type="button" data-book-new class="primary">+ Custom Spell</button></div>
 <div class="spell54-book-filters"><input data-book-search placeholder="Search spells" aria-label="Search spells"><select data-book-skill aria-label="Magic skill"><option value="">All skills</option></select><select data-book-action aria-label="Magic action"><option value="">All actions</option></select></div>
 <div class="spell54-book-list" data-book-list></div><footer><button type="button" data-book-close>Close</button></footer>`;
 let tab=library?'library':'personal',visible=[],busy=false;
 const skill=dialog.querySelector('[data-book-skill]'),action=dialog.querySelector('[data-book-action]'),search=dialog.querySelector('[data-book-search]');
 const state=game.genesysMagic.getActorState(actor);
 skill.insertAdjacentHTML('beforeend',state.skills.map(s=>'<option value="'+esc(s.id)+'">'+esc(s.label)+'</option>').join(''));
 action.insertAdjacentHTML('beforeend',Object.values(game.genesysMagic.actionCatalog).map(x=>'<option value="'+esc(x.id)+'">'+esc(x.label)+'</option>').join(''));
 const render=()=>{
  dialog.querySelectorAll('[data-book-tab]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.bookTab===tab)));
  const rows=tab==='library'?availableRecipes(actor):spellRows(actor);
  const q=search.value.toLowerCase().trim();
  visible=rows.filter(s=>(!skill.value||s.skillId===skill.value)&&(!action.value||s.actionId===action.value)&&(!q||[s.name,s.description,s.actionId,s.skillId].join(' ').toLowerCase().includes(q)));
  const eligibility=getSceneTurnActionEligibility(actor,'action');
  dialog.querySelector('[data-book-list]').innerHTML=visible.length?visible.map((row,i)=>{
   const {prepared,error}=previewSpell(actor,row);
   const skillLabel=state.skills.find(s=>s.id===row.skillId)?.label??row.skillId;
   const tags=prepared?prepared.selected.map(x=>x.effect.label+(x.count>1?' ×'+x.count:'')).join(' · '):'';
   return `<article class="spell54-book-row"><div class="spell54-row-text"><strong>${esc(row.name)}</strong><small>${esc(skillLabel)} · ${esc(game.genesysMagic.actionCatalog[row.actionId]?.label??row.actionId)}${prepared?' · Difficulty '+prepared.totalDifficulty+' · '+prepared.magicCostStrain+' strain':''}</small>${row.description?'<p>'+esc(row.description)+'</p>':''}${tags?'<small>'+esc(tags)+'</small>':''}${error?'<p class="spell54-error">'+esc(error)+'</p>':''}</div><div class="spell54-row-buttons">${tab==='library'?'<button type="button" data-book-add="'+i+'">Add</button><button type="button" data-book-edit="'+i+'">Customize</button>':'<button type="button" data-book-cast="'+i+'" '+(!prepared||!eligibility.allowed?'disabled':'')+' title="'+esc(eligibility.reason||'Cast spell')+'">Cast</button><button type="button" data-book-edit="'+i+'">Edit</button><button type="button" data-book-remove="'+i+'" aria-label="Remove '+esc(row.name)+'">×</button>'}</div></article>`;
  }).join(''):'<p class="spell54-empty">'+(tab==='personal'?'No matching saved spells. Open Spell Library or create a Custom Spell.':'No compatible spells match these filters.')+'</p>';
 };
 dialog.addEventListener('input',e=>{if(e.target===search)render();});
 dialog.addEventListener('change',e=>{if(e.target===skill||e.target===action)render();});
 dialog.addEventListener('click',async e=>{
  const b=e.target.closest('button');if(!b||busy)return;
  if(b.hasAttribute('data-book-close')){dialog.close();return;}
  if(b.dataset.bookTab){tab=b.dataset.bookTab;render();return;}
  if(b.hasAttribute('data-book-new')){openComposer(actor,{target,check,quick:false});return;}
  const value=b.dataset.bookCast??b.dataset.bookEdit??b.dataset.bookAdd??b.dataset.bookRemove;
  if(value===undefined||!visible[Number(value)])return;
  const row=visible[Number(value)];
  busy=true;
  try{
   if(b.hasAttribute('data-book-remove')){if(!b.dataset.confirm){b.dataset.confirm='yes';b.textContent='Remove?';return;}await removeSpell(actor,row.id);render();}
   else if(b.hasAttribute('data-book-add')){
    const spec=recipeForActor(actor,row);if(!previewSpell(actor,spec).prepared){openComposer(actor,{target,check,preset:spec,quick:false});return;}
    await saveSpell(actor,spec);ui.notifications.info('Added '+row.name);tab='personal';render();
   }else if(b.hasAttribute('data-book-edit'))openComposer(actor,{target,check,preset:recipeForActor(actor,row),editId:tab==='personal'?row.id:undefined,quick:false});
   else openComposer(actor,{target,check,preset:recipeForActor(actor,row),quick:true});
  }catch(err){ui.notifications.warn(String(err.message??err));}
  finally{busy=false;}
 });
 dialog.addEventListener('close',()=>{if(active===dialog)active=null;dialog.remove();});
 document.body.append(dialog);render();dialog.showModal();active=dialog;return dialog;
}
