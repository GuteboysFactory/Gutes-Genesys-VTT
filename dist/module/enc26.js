import {localLabel} from './privacy27.js';
import {modal,esc} from './talents26.js';
export function bars(a,gm,threshold){
 const s=a?.system;if(!s||!gm&&s.role!=='pc')return '';
 function bar(x,start,label,max=x?.threshold){
  if(!max)return '';
  const left=Math.max(0,Math.min(1,1-x.value/max));
  return '<span title="'+label+'"><i style="width:'+100*left+'%;background:color-mix(in srgb,'+start+' '+100*left+'%,#ed3636)"></i></span>'
 }
 return '<div class="bars26">'+(['rival','minion'].includes(s.role)?'':bar(s.strain,'#349cff','Strain'))+bar(s.wounds,'#39cb69','Health',threshold)+'</div>'
}
export async function actionMenu(a,target,state,resolve,check){
 const {customActions}=await import('./character-sheet-actions-tab.js');
 const actions=customActions(a).filter(x=>['heroic','skill-check'].includes(x.binding));
 const magic=game.genesysMagic?.getActorState?.(a)?.canCastAny;
 const spells=magic?a.getFlag?.('genesys-vtt','spells26')??[]:[];
 const saved=new Set(a.getFlag?.('genesys-vtt','favorites28')??[]);
 const rows=[],shortcuts=new Map();
 function add(id,key,label,run){
  const pin=saved.has(key);
  if(run&&!pin)return;
  if(run)shortcuts.set(id,run);
  rows.push([id,(pin?'★ ':'')+label,pin]);
 }
 if(a!==target){
  add('attack','','Weapon attack');
  const {ready}=await import('./equipment-state.js');
  for(const w of Array.from(a.items?.contents??a.items??[]))if(w.type==='weapon'&&ready(w,a))
   add('w'+w.id,'weapon:'+w.id,w.name,async()=> (await import('./apps/attack-window.js')).openAttackWindow(a,target,state,resolve,check,w.id));
 }
 actions.forEach((x,i)=>add('a'+i,'action:'+x.id,x.name+' · '+(x.skillId||x.binding)));
 spells.forEach((x,i)=>add('s'+i,'spell:'+x.name,x.name));
 if(magic)add('magic','','Compose spell');
 if(game.user?.isGM&&a.system?.role!=='pc'){
  const {enabledNpcAbilities}=await import('./npc-ability-rules-v2052.js');
  for(const ability of enabledNpcAbilities(a,'resistance-check')){
   const id='npc-ability:'+ability.id;
   rows.push([id,ability.label,false]);
   shortcuts.set(id,async()=> (await import('./npc-ability-ui-v2052.js')).openNpcAbilityAction(a,ability.id,target));
  }
 }
 const ability=a.system?.heroicAbility;
 if(ability?.primaryEffectId)add('hero','hero:'+ability.primaryEffectId,ability.primaryEffectLabel||'Heroic Ability',()=>game.genesysHeroicLive.requestActivation(a));
 if([...saved].some(k=>k.startsWith('talent:'))){
  const api=await import('./talent-action-service.js');
  for(const t of api.listActorActiveTalentActions(a))if(t.available){
   const key='talent:'+t.sourceId+':'+t.ruleId;
   add(key,key,t.label||t.name||t.sourceId,()=>api.executeActorActiveTalent(a,t.sourceId,t.ruleId));
  }
 }
 const general=async name=>{
  if(name==='Custom Check'){
   await a.sheet.render({force:true,tab:'actions'});
   a.sheet.element.querySelector('[data-genesys-tab="actions"]')?.click();
   a.sheet.element.querySelector('[data-tools28]')?.click();return;
  }
  const ok=await modal(name,'<p>Spend one maneuver? '+(name==='Assist'?'The GM resolves assistance.':'')+'</p>',null,()=>true,'Spend maneuver');
  if(ok){check();return (await import('./initiative-service.js')).useSceneTurnManeuver(a,canvas.scene)}
 };
 for(const name of ['Assist','Maneuver','Custom Check'])add('g'+name,'general:'+name,name,()=>general(name));
 for(const x of customActions(a)){
  const name={assist:'Assist',maneuver:'Maneuver','custom-check':'Custom Check'}[x.binding];
  if(name)add('g'+x.id,'action:'+x.id,x.name,()=>general(name));
 }
 rows.sort((a,b)=>Number(b[2])-Number(a[2]));
 if(!rows.length)throw Error('No action available.');
 const selected=rows.length===1&&rows[0][0]==='attack'?'attack':await modal('Choose Action · '+a.name,'<p>Target · '+esc(localLabel(target))+'</p><select size="'+Math.min(rows.length+1,9)+'" required>'+rows.map(([id,n])=>'<option value="'+id+'">'+esc(n)+'</option>').join('')+'</select>',null,el=>el.querySelector('select').value,'Continue');
 if(!selected)return;
 check();
 if(shortcuts.has(selected))return shortcuts.get(selected)();
 if(selected==='attack')return (await import('./apps/attack-window.js')).openAttackWindow(a,target,state,resolve,check);
 if(selected==='magic')return game.genesysMagicComposer.book(a,{target,check});
 if(selected.startsWith('s')){
  const preset=spells[+selected.slice(1)];
  return game.genesysMagicComposer.open(a,{target,check,preset})
 }
 const action=actions[+selected.slice(1)];
 if(action.binding==='heroic'){
  if(!action.heroicId||a.system.heroicAbility?.primaryEffectId!==action.heroicId)throw Error('Heroic ability changed.');
  return game.genesysHeroicLive.requestActivation(a)
 }
 const api=await import('./check-ui.js'),{review}=await import('./review26.js');
 const choice=await api.promptActorCheckCharacteristicChoice(a,action.skillId,{tags:['skill-check']});
 const p=await review(a,action.skillId,{mode:'standard',difficulty:action.difficulty,characteristicOverrideId:choice?.characteristicId,appliedRuleLabel:choice?.talentLabel},api.prepareActorSkillEngineCheck,check);
 if(!p)return;
 check();p.skillLabel=action.name+' · '+p.skillLabel+' → '+localLabel(target);
 return api.rollPreparedActorCheckToChat(p,a.name,a.id,a)
}
