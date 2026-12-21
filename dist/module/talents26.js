import {gate48,reference48} from './expanded48.js';
import {catalog} from './talent-map26.js';
export const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
export function modal(title,body,init,read,ok='Confirm'){
 return new Promise((resolve,reject)=>{
 const el=document.createElement('dialog');el.className='gv26';
 el.innerHTML='<form><h2>'+esc(title)+'</h2>'+body+'<p role="alert"></p><footer><button type="button" data-cancel>Cancel</button><button type="submit">'+esc(ok)+'</button></footer></form>';
 document.body.append(el);
 el.onclose=()=>{el.remove();resolve(null)};
 el.querySelector('[data-cancel]').onclick=()=>el.close();
 el.querySelector('form').onsubmit=e=>{e.preventDefault();try{const result=read(el);resolve(result);el.close()}catch(err){el.querySelector('[role=alert]').textContent=err.message}};
 try{init?.(el);el.showModal()}catch(err){el.remove();reject(err)}
 });
}
export const picks=i=>i?.flags?.['genesys-vtt']?.choices26??[];
export const talents=a=>Array.from(a?.items?.contents??a?.items??[]).filter(i=>i.type==='talent'&&i.system?.enabled!==false&&catalog[i.system.sourceId]);
export const rule=i=>catalog[i?.system?.sourceId];
export const talent=(a,n)=>talents(a).find(i=>rule(i).name===n);
export const rank=(a,n)=>{const i=talent(a,n);return i?Number(i.system.rank)||1:0};
export const linked=(a,id)=>talents(a).filter(i=>rule(i).skills.includes(id)||rule(i).career.includes(id)||rule(i).choice.startsWith("skill")&&picks(i).flat().includes(id));
export const stats=['brawn','agility','intellect','cunning','willpower','presence'];
export function eligible(id,r,skills,ratings,prior){
 const def=catalog[id],kind=def.choice,used=prior.flat();
 const options=kind.startsWith('stat')?stats.filter(k=>def.name!=='Dedication'||Number(ratings?.[k]??2)<5).map(id=>({id,label:id})):skills.filter(x=>def.name!=='Knack for It'||!['combat','magic'].includes(x.category));
 return {count:kind.endsWith('2')||def.name==='Knack for It'&&r>1?2:1,options:options.filter(x=>!used.includes(x.id))};
}
export function spellKey(action,effects){return [action,...Object.entries(effects).filter(([,n])=>+n>0).sort().map(([k,n])=>k+'×'+n)].join(' · ')}
export async function selectRanks(id,total,skills,ratings,prior=[],supplied=[]){
 const def=catalog[id];if(!def?.choice)return [];
 const out=prior.slice(0,total);
 for(let r=out.length+1;r<=total;r++){
  const title=def.name+' · Rank '+r,info='<p>'+esc(def.effect)+'</p>';
  let value=supplied?.[r-1];
  if(def.choice==='companion'){
   if(!value)value=await modal(title,info+'<label>GM-approved companion<input required maxlength="90" placeholder="Name or description" value="'+esc(out.at(-1)?.[0]??'')+'"></label><p>Maximum silhouette · '+(r-1)+'</p>',null,el=>{const n=el.querySelector('input').value.trim();if(!n)throw Error('Enter the companion name.');return [n]});
   if(value&&(!Array.isArray(value)||!String(value[0]??'').trim()))throw Error('Choose a companion.');
  }else if(def.choice==='spell'){
   const {CORE_MAGIC_ACTIONS}=await import('./magic-action-service-v1790.js');
   const actions=Object.values(CORE_MAGIC_ACTIONS).filter(x=>x.effects.length);
   if(!value)value=await modal(title,info+'<select>'+actions.map(a=>'<option value="'+esc(a.id)+'">'+esc(a.label)+'</option>').join('')+'</select><section></section>',el=>{
    const s=el.querySelector('select');s.onchange=()=>el.querySelector('section').innerHTML=CORE_MAGIC_ACTIONS[s.value].effects.map(e=>'<label>'+esc(e.label)+' <input type="number" min="0" max="'+(e.repeatable?e.maxCount:1)+'" value="0" name="'+esc(e.id)+'"></label>').join('');s.onchange()
   },el=>{const key=spellKey(el.querySelector('select').value,Object.fromEntries(new FormData(el.querySelector('form'))));if(!key.includes('×'))throw Error('Choose at least one effect.');return [key]});
   if(value){const [a,...fx]=String(value[0]).split(' · ');const effects=actions.find(y=>y.id===a)?.effects??[];
    const restricted=fx.map(x=>effects.find(e=>e.id===x.split('×')[0])?.skillIds).filter(x=>x?.length);
    if(restricted.length&&!restricted[0].some(id=>restricted.every(ids=>ids.includes(id))))throw Error('No magic skill can combine those effects.');
    if(!fx.length||!fx.every(x=>{const [k,n]=x.split('×');return actions.find(y=>y.id===a)?.effects.some(e=>e.id===k&&Number.isInteger(+n)&&+n>0&&+n<=(e.repeatable?e.maxCount:1))}))throw Error('Invalid spell combination.')}
  }else{
   const {count,options}=eligible(id,r,skills,ratings,out);
   if(options.length<count)throw Error('Not enough eligible choices for '+title);
   if(!value)value=await modal(title,info+'<h3>Select '+count+'</h3><section>'+options.map(x=>'<label><input type="checkbox" value="'+esc(x.id)+'">'+esc(x.label??x.id)+'</label>').join('')+'</section>',null,el=>{const v=[...el.querySelectorAll(':checked')].map(e=>e.value);if(v.length!==count)throw Error('Select exactly '+count);return v});
   if(value&&(!Array.isArray(value)||value.length!==count||new Set(value).size!==count||value.some(k=>!options.some(x=>x.id===k))))throw Error('Invalid choices for '+title);
  }
  if(!value)return null;out.push(value);
 }
 return out;
}
export function derive(s,a){
 if(!a||s.role!=='pc')return;
 const base=a._source?.system??s;
 const grants=new Set(talents(a).flatMap(i=>rule(i).career));
 for(const row of s.skills??[])if(grants.has(row.id))row.career=true;
 for(const [key,name,m] of [['wounds','Toughened',2],['strain','Grit',1]])s[key].threshold=base[key].threshold+m*rank(a,name);
 for(const k of picks(talent(a,'Dedication')).flat())if(stats.includes(k))s.characteristics[k]=Math.min(5,base.characteristics[k]+1);
 if(shifted(a)){
  for(const k of ['brawn','agility'])s.characteristics[k]=Math.min(5,s.characteristics[k]+1);
  for(const k of ['intellect','willpower'])s.characteristics[k]=Math.max(1,s.characteristics[k]-1)
 }
 s.soak=base.soak+rank(a,'Enduring')+s.characteristics.brawn-base.characteristics.brawn;
 for(const k of ['melee','ranged'])s.defense[k]=Math.min(4,base.defense[k]+rank(a,'Defensive'));
}
export function guardWrites(a,change){
 const b=a._source?.system,s=a.system,c=change.system;
 if(!b||!c||s?.role!=='pc'||!talents(a).length)return;
 for(const row of c.skills??[])if(talents(a).some(i=>rule(i).career.includes(row.id)))row.career=b.skills.find(x=>x.id===row.id)?.career??false;
 for(const path of ['soak','wounds.threshold','strain.threshold','defense.melee','defense.ranged',...stats.map(k=>'characteristics.'+k)]){
  const [k,v]=path.split('.'),key=v||k,patch=v?c[k]:c,live=(v?s[k]:s)[key],raw=(v?b[k]:b)[key];
  if(patch?.[key]!=null&&live!==raw)patch[key]=Math.max(0,Number(patch[key])-live+raw)
 }
}
export function bindTalents(root,a,skills){
 for(const row of root.querySelectorAll('[data-skill-id]')){
  const id=row.dataset.skillId,links=linked(a,id),b=row.querySelector('[data-action=rollSkill]');
  if(links.length&&b){b.title=links.map(i=>i.name+' · '+rule(i).effect).join('\n');b.classList.add('linked26')}
  if(links.some(i=>rule(i).career.includes(id))){const box=row.querySelector('[data-skill-career]');if(box)box.disabled=true}
 }
 for(const card of root.querySelectorAll('.genesys-talent-card[data-item-id]')){
  const i=a.items.get(card.dataset.itemId),def=rule(i);if(!def?.choice)continue;
  const span=document.createElement('small');span.textContent=def.choice==='companion'?picks(i).at(-1)?.[0]??'':picks(i).flat().join(' · ');span.className="choices28";card.append(span);
  if(picks(i).length<(i.system.rank||1)&&a.isOwner){
   const b=document.createElement('button');b.type='button';b.textContent='Complete choices · 0 XP';b.className='complete28';card.append(b);
   b.onclick=async()=>{try{const v=await selectRanks(i.system.sourceId,i.system.rank||1,skills,a.system.characteristics,picks(i));if(v)await i.setFlag('genesys-vtt','choices26',v)}catch(err){ui.notifications.warn(err.message)}};
  }
 }
}

export function shifted(a){return !!talent(a,'Shapeshifter')&&Number(a?.flags?.['genesys-vtt']?.formUntil26??0)>Number(globalThis.game?.time?.worldTime??0)}
export function shapeChange(a,c){
 if(a?.system?.role!=='pc'||!talent(a,'Shapeshifter')||!c.system)return;
 const s=c.system;
 if(s.strain?.value==null&&s.wounds?.value==null)return;
 const collapse=(s.strain?.value??a.system.strain.value)>a.system.strain.threshold;
 const injury=(s.wounds?.value??a.system.wounds.value)>a.system.wounds.threshold;
 if(!collapse&&!(injury&&shifted(a)))return;
 if(!shifted(a)&&talent(a,'Shapeshifter (Improved)'))return;
 const transform=!shifted(a)&&!injury;
 if(transform)(s.strain??={}).value=0;
 ((c.flags??={})['genesys-vtt']??={}).formUntil26=transform?(game.time.worldTime+28800):0;
}
export function magicPenalty(a,id){
 if(talent(a,'Battle Casting')||id==='divine'&&talent(a,'Templar (Improved)'))return 0;
 return Array.from(a?.items?.contents??a?.items??[]).some(i=>i.system?.equipped&&(i.type==='armor'&&i.system.soak>=2||i.system.tags?.includes('shield')||/\bshield\b/i.test(i.name)))?1:0
}
export function divineKey(a,id){
 if(id!=='divine'||!talent(a,'Templar'))return '';
 const scene=globalThis.canvas?.scene;if(!scene)return '';
 const social=scene.getFlag?.('genesys-vtt','social20');
 const key=game.genesysVtt?.initiative?.sceneState?.(scene)?.status==='active'?scene.getFlag('genesys-vtt','ruleEncounterId'):social?.active&&social.phase==='live'?social.id:null;
 if(!key)return '';
 const ref=scene.id+':'+key;
 if(a.getFlag('genesys-vtt','divine26')===ref)throw Error('Templar · Divine already used this encounter.');
 return ref
}
export async function recordDivine(a,id){
 const key=divineKey(a,id);if(key)await a.setFlag('genesys-vtt','divine26',key)
}
export async function fire26(state,e){
 if(!game.user.isGM||!e||!(['rule','spend'].includes(e.type)&&e.side==='gm'||e.type==='check'&&e.spentGM26))return;
 for(const a of game.actors.contents)if(a.system.role==='pc'&&a.hasPlayerOwner&&talent(a,'Zealous Fire')&&a.system.strain.value>0&&a.getFlag('genesys-vtt','fire26')!==e.id)
 await a.update({'system.strain.value':Math.max(0,a.system.strain.value-2),'flags.genesys-vtt.fire26':e.id});
}
export function gate(id,ids){
 if(reference48(id))return gate48(id,ids);
 const def=catalog[id],names=ids.map(x=>catalog[x]?.name);
 if(def?.requires&&!names.includes(def.requires))return 'Requires '+def.requires;
 if(def?.excludes&&names.includes(def.excludes))return 'Incompatible with '+def.excludes;
 return ''
}
export function support(id){
 if(reference48(id))return 'Manual resolution · tier, XP and rank tracked';
 const def=catalog[id];if(!def)return '';
 const parts=[];
 const guidance={
 'Proper Upbringing':'Skill rolls and Social Encounter · choose Strain for Boost in polite company',
 'Master':'Standard and assisted skill rolls · 2 Strain, once per tracked round, minimum Easy',
 'Natural':'Public skill rolls · optional reroll once per active session',
 'Inventor':'Mechanics and Alchemy · choose when crafting or modifying items',
 'Forager':'Skill rolls · select foraging to remove up to 2 Setback. Apply time manually',
 'Heightened Awareness':'Perception and Vigilance · ally selects range in the roll window',
 'Unremarkable':'Perception and Vigilance · select the crowd option when applicable',
 'Flash of Insight':'Knowledge skill rolls · 2 additional Boost on Triumph',
 'Potent Concoctions':'Alchemy skill rolls · extra dice on Triumph or Despair',
 'Tavern Brawler':'Brawl checks · automatic Boost'
 };
 if(Object.hasOwn(guidance,def.name))return guidance[def.name];
 if(def.choice)parts.push('Selection required at purchase');
 if(def.career.length)parts.push('Career · '+def.career.join(', '));
 if(def.activation==='passive'&&!def.career.length)parts.push(
  ['Swift','Field Commander (Improved)','Inspiring Rhetoric (Improved)'].includes(def.name)?'Rules reference · GM context':
  ['Grit','Toughened','Defensive','Enduring','Dedication','Knack for It','Durable','Zealous Fire','Signature Spell','Signature Spell (Improved)'].includes(def.name)?'Automatic in supported checks or character sheet':'Context-dependent · see rule');
 return parts.join(' · ')
}
