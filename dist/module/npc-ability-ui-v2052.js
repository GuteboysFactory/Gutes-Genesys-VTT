import {normalizeCombatTags} from './item-mechanics-v2052.js';
import {emptyInitiativeState} from '../domain/initiative/index.js';
import {NPC_ABILITY_FLAG,NPC_CONDITIONS,DAMAGE_TYPES,RANGE_BANDS,normalizeNpcAbility,normalizeNpcAbilities,readNpcAbilities,enabledNpcAbilities} from './npc-ability-rules-v2052.js';
import {executeNpcResistanceAction} from './npc-ability-action-v2052.js';
import {modal,esc} from './talents26.js';
import {getActorSkillDefinitions} from './skills-service.js';
import {listCombatTargets,resolveCombatTargetReference} from './combat-service.js';
import {readSceneInitiativeState} from './initiative-service.js';
const SID='genesys-vtt';
const labels={'regeneration':'Regeneration','dispersed-body':'Dispersed Body','condition-immunity':'Condition Immunity','typed-trait':'Damage Trait','resistance-check':'Resistance Check','on-hit-resistance':'On-hit Resistance Check'};
const opt=(values,selected)=>values.map(v=>`<option value="${esc(v.id??v)}"${(v.id??v)===selected?' selected':''}>${esc(v.label??v)}</option>`).join('');
const field=(label,content)=>`<label>${label}${content}</label>`;
const sel=(name,values,selected)=>`<select name="${name}">${opt(values,selected)}</select>`;
const num=(name,value,min,max)=>`<input name="${name}" type="number" value="${Number(value)}" min="${min}" max="${max}" required>`;
const check=(name,checked)=>`<input type="checkbox" name="${name}"${checked?' checked':''}>`;
const options=Object.entries(labels).map(([id,label])=>({id,label}));
function description(r){
 if(r.kind==='regeneration')return `${r.amount} Wounds / round${r.bypass.length?' · blocked by '+r.bypass.join(', '):''}`;
 if(r.kind==='dispersed-body')return 'Half direct incoming gross damage before Soak; not area effects';
 if(r.kind==='condition-immunity')return `Immune to ${r.condition} from supported effects`;
 if(r.kind==='typed-trait')return `${r.damageType}: ${r.immune?'immune':`resist ${r.resistance}, vulnerability ${r.vulnerability}`}`;
 return `${r.kind==="on-hit-resistance"?r.advantageCost+" Advantage · ":""}${r.skillId} ${r.difficulty} · ${r.condition} ${r.turns} turn(s) · ${r.range??"designated attack"} · ${r.frequency}`;
}
function editable(actor){return normalizeNpcAbilities(actor.getFlag?.(SID,NPC_ABILITY_FLAG)??[]);}
async function editRow(actor,current,kind){
 const r=current??{id:'npc:'+crypto.randomUUID(),label:labels[kind],enabled:true,kind};
 let details='';
 if(kind==='regeneration')details=field('Wounds recovered',num('amount',r.amount??2,1,100))+`<fieldset><legend>Damage types that suppress recovery once before the next turn</legend>${DAMAGE_TYPES.map(t=>field(esc(t),check('bypass-'+t,r.bypass?.includes(t)))).join('')}</fieldset>`;
 if(kind==='dispersed-body')details='<p>Halves direct damage before normal Soak. Does not halve an actual area-effect or ongoing Burn packet. No additional Soak or Defense.</p>';
 if(kind==='condition-immunity')details=field('Condition',sel('condition',NPC_CONDITIONS,r.condition??'disoriented'))+'<p>Explicit condition only; does not erase existing Critical Injuries.</p>';
 if(kind==='typed-trait')details=field('Damage type',sel('damageType',DAMAGE_TYPES,r.damageType??'fire'))+field('Resistance',num('resistance',r.resistance??0,0,100))+field('Vulnerability',num('vulnerability',r.vulnerability??0,0,100))+field('Immune',check('immune',r.immune));
 if(kind==='on-hit-resistance')details=field('Designated attack',sel('weaponId',Array.from(actor.items?.contents??actor.items??[]).filter(i=>i.type==='weapon').map(i=>({id:i.id,label:i.name})),r.weaponId))+field('Advantage cost',num('advantageCost',r.advantageCost??2,1,6))+field('Target resistance skill',sel('skillId',getActorSkillDefinitions(actor),r.skillId??'resilience'))+field('Difficulty',num('difficulty',r.difficulty??2,1,5))+field('Condition on failure',sel('condition',NPC_CONDITIONS,r.condition??'immobilized'))+field('Target turns',num('turns',r.turns??1,1,10))+field('Per target usage',sel('frequency',[{id:'turn',label:'Once per attacking turn'},{id:'hit',label:'Once per hit'}],r.frequency??'turn'));
 if(kind==='resistance-check')details=field('Target resistance skill',sel('skillId',getActorSkillDefinitions(actor),r.skillId??'discipline'))+field('Difficulty',num('difficulty',r.difficulty??2,1,5))+field('Condition on failure',sel('condition',NPC_CONDITIONS,r.condition??'disoriented'))+field('Target turns',num('turns',r.turns??1,1,10))+field('Maximum range',sel('range',RANGE_BANDS,r.range??'short'))+field('Per target usage',sel('frequency',[{id:'encounter',label:'Once per encounter'},{id:'turn',label:'Once per attacking turn'},{id:'none',label:'No additional limit'}],r.frequency??'encounter'));
 return modal(labels[kind],field('Name',`<input name="label" value="${esc(r.label)}" required maxlength="120">`)+field('Enabled',check('enabled',r.enabled))+details,null,el=>{
  const val=k=>el.querySelector(`[name="${k}"]`)?.value,checked=k=>!!el.querySelector(`[name="${k}"]`)?.checked;
  return normalizeNpcAbility({id:r.id,label:val('label'),kind,enabled:checked('enabled'),amount:Number(val('amount')),weaponId:val('weaponId'),advantageCost:Number(val('advantageCost')),bypass:DAMAGE_TYPES.filter(t=>checked('bypass-'+t)),condition:val('condition'),damageType:val('damageType'),resistance:Number(val('resistance')),vulnerability:Number(val('vulnerability')),immune:checked('immune'),skillId:val('skillId'),difficulty:Number(val('difficulty')),turns:Number(val('turns')),range:val('range'),frequency:val('frequency')});
 },'Save');
}
async function editCombatTags(actor){
 const tags=actor.getFlag?.(SID,'targetTags2052')??[];
 const result=await modal('Combat tags - '+actor.name,'<p>Explicit tags for conditional attacks and equipment, e.g. giant, undead. Use only combat data, not secret story information.</p>'+field('Tags',`<input name="tags" value="${esc(tags.join(', '))}">`),null,el=>normalizeCombatTags(el.querySelector('[name=tags]').value.split(',').map(s=>s.trim()).filter(Boolean)),'Save');
 if(!result||!game.user?.isGM)return;
 if(JSON.stringify(actor.getFlag?.(SID,'targetTags2052')??[])!==JSON.stringify(tags))throw Error('Combat tags changed; reopen the editor.');
 await actor.setFlag(SID,'targetTags2052',result);await actor.sheet?.render?.({force:true});
}
export async function manageNpcAbilities(actor){
 if(!game.user?.isGM)return;
 const rows=editable(actor),visible=readNpcAbilities(actor),optionsHtml=visible.map((r,i)=>`<option value="edit:${i}">${esc(r.label)}${r.enabled?'':' (disabled)'}</option>`).join('');
 const selection=await modal('Creature abilities · '+actor.name,`<p>Configure mechanical abilities directly on this Actor. Narrative notes remain in Tome.</p><select size="${Math.min(10,visible.length+options.length+1)}">${optionsHtml}${options.map(k=>`<option value="new:${k.id}">+ ${esc(k.label)}</option>`).join('')}<option value="tags">Combat tags</option></select>`,null,el=>el.querySelector('select').value,'Continue');
 if(!selection)return;if(selection==='tags')return editCombatTags(actor);
 const [mode,value]=selection.split(':');const existing=mode==='edit'?visible[Number(value)]:null;
 const edited=await editRow(actor,existing,existing?.kind??value);if(!edited)return;
 if(!game.user?.isGM)return;
 // Never overwrite a simultaneous change in another editor/import.
 if(JSON.stringify(editable(actor))!==JSON.stringify(rows))throw Error('Creature abilities changed; reopen the editor.');
 const next=existing&&rows.some(r=>r.id===existing.id)?rows.map(r=>r.id===existing.id?edited:r):[...rows,edited];
 await actor.setFlag(SID,NPC_ABILITY_FLAG,normalizeNpcAbilities(next));
 await actor.sheet?.render?.({force:true});
}
export async function openNpcAbilityAction(actor,abilityId,target=null){
 const ability=enabledNpcAbilities(actor,'resistance-check').find(r=>r.id===abilityId);if(!ability)throw Error('Creature ability unavailable.');
 const scene=globalThis.canvas?.scene,state=scene?readSceneInitiativeState(scene):emptyInitiativeState();
 const allowed=new Set(state.entries.filter(e=>(e.encounterStatus??'active')==='active').map(e=>e.actorRef));
 const list=listCombatTargets(actor).filter(row=>state.status!=='active'||allowed.has(row.actorUuid));
 if(!list.length)throw Error('No eligible targets.');
 // The GM declares the farthest selected target's range; coordinates do not imply Genesys range bands.
 const chosen=await modal(ability.label+' · '+actor.name,`<p>One Action. Each chosen target makes its resistance check. Select multiple with Ctrl / Cmd.</p><p>${esc(description(ability))}</p>${field('Targets',`<select name="targets" multiple required size="${Math.min(8,list.length+1)}">${list.map(r=>`<option value="${esc(r.id)}"${r.actorUuid===target?.uuid?' selected':''}>${esc(r.name)}</option>`).join('')}</select>`)}${field('Farthest target range',sel('range',RANGE_BANDS.slice(0,RANGE_BANDS.indexOf(ability.range)+1),ability.range))}`,null,el=>({targets:Array.from(el.querySelector('[name=targets]').selectedOptions).map(o=>resolveCombatTargetReference(o.value)),range:el.querySelector('[name=range]').value}),'Resolve');
 if(!chosen)return;
 const result=await executeNpcResistanceAction(actor,ability.id,chosen.targets,chosen.range);
 const applied=result.outcomes.filter(r=>r.applied).length,pending=result.outcomes.filter(r=>r.pending).length,immune=result.outcomes.filter(r=>r.immune).length;
 const message=`${ability.label}: ${applied} condition(s) applied, ${immune} immune, ${pending} pending.`;
 if(pending)ui.notifications.warn(message+' Check the roll and apply any unresolved outcome manually. Do not repeat the Action.');else ui.notifications.info(message);
 return result;
}
export function mountNpcAbilityPanel(actor,root,active){
 if(!game.user?.isGM)return;
 const anchor=root.querySelector('[data-vault42]');if(!anchor)return;
 root.querySelector('[data-creature-abilities2052]')?.remove();
 const section=document.createElement('section');section.dataset.creatureAbilities2052='';section.className='section42';
 const rows=readNpcAbilities(actor),head=document.createElement('div'),label=document.createElement('b'),manage=document.createElement('button');
 head.className='row42';label.textContent='Creature abilities'+(rows.length?` · ${rows.length}`:'');manage.textContent='Manage';manage.type='button';head.append(label,manage);section.append(head);
 manage.onclick=async()=>{if(!active())return;try{await manageNpcAbilities(actor)}catch(e){ui.notifications.warn(e.message)}};
 for(const row of rows){const line=document.createElement('div'),name=document.createElement('b'),desc=document.createElement('small');line.className='row42';name.textContent=row.label+(row.enabled?'':' · Disabled');desc.textContent=description(row);line.append(name,desc);
  if(row.enabled&&row.kind==='resistance-check'){const use=document.createElement('button');use.type='button';use.textContent='Use';line.append(use);use.onclick=async()=>{if(!active())return;try{await openNpcAbilityAction(actor,row.id)}catch(e){ui.notifications.warn(e.message)}};}
  section.append(line);
 }
 anchor.before(section);
}
