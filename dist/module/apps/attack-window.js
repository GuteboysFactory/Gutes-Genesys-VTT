import {listAttackAmmunition} from '../item-mechanics-v2052.js';
import {encounterVault} from '../vault44.js';
import {protectedActor50} from '../protected50.js';
import {totals44,offer44,readSelection44,diceSelection44} from '../narrative-dice-transfer-v1818.js';
import {field32} from '../visibility32.js';
import {level32} from '../access32.js';
import {rank as rank26} from '../talents26.js';
import {ready} from '../equipment-state.js';
import {prepareActorCombatAttack,rollActorCombatAttackToChat} from '../combat-service.js';
import {escapeHtml as esc,formatPool} from '../dice-ui.js';
import {actorCheckCharacteristicRuleChoices} from '../check-ui.js';
import {prepareActorSkillCheck} from '../skill-ui.js';
import {applyNarrativeDiceTransfers,readNarrativeDiceInbox} from '../narrative-dice-transfer-v1818.js';
import {frenzyRanks} from '../attack-cost.js';
import {prepareAssistedCheck} from '../../domain/checks/index.js';

export const unarmed={type:'weapon',name:'Unarmed',system:{skillId:'brawl',attackMode:'melee',damageCharacteristic:'brawn',damage:0,critical:5,range:'engaged',equipped:true,qualities:[{id:'knockdown',rank:1}]}};
const fields={boost:'Boost',setback:'Setback',ability:'Ability',difficulty:'Difficulty',proficiency:'Proficiency',challenge:'Challenge',upgradePositive:'Upgrade ability',upgradeNegative:'Upgrade difficulty',downgradePositive:'Downgrade ability',downgradeNegative:'Downgrade difficulty'};
const kinds=['proficiency','ability','boost','challenge','difficulty','setback'];
const option=(id,label)=>'<option value="'+esc(id)+'">'+esc(label)+'</option>';
const portrait=a=>a.img?'<img alt="" src="'+esc(a.img)+'">':'';
const gem=k=>'<i class="gv-gem '+k+'" title="'+fields[k]+'" aria-label="'+fields[k]+'"></i>';
function step(k){
 return '<div class="ga-step">'+(kinds.includes(k)?gem(k):'')+'<span>'+fields[k]+'</span><button type="button" data-step="-1" aria-label="Remove '+fields[k]+'">−</button><input type="number" aria-label="'+fields[k]+'" name="'+k+'" min="0" max="10" value="0"><button type="button" data-step="1" aria-label="Add '+fields[k]+'">+</button></div>';
}
const visiblePool=(p,a,target,saved44)=>applyNarrativeDiceTransfers(p.preparedWeaponAttack.check.construction.pool,diceSelection44(a,saved44).filter(t=>!t.attackOnly||!t.against||t.against===target.uuid)).pool;
const variants=item=>item.getFlag?.('genesys-vtt','conditionalQualities')??[];
const choices=(actor,item)=>actorCheckCharacteristicRuleChoices(actor,item.system.skillId,{tags:['combat','weapon-attack']});
const talentKey=r=>r.talentId+'|'+r.ruleId;
function talents(actor,item){
 const rows=choices(actor,item),max=frenzyRanks(actor,item),forced=rows.find(r=>!r.optional);
 if(!rows.length&&!max)return '';
 return '<h4>Available Talents</h4>'+(rows.length?'<label title="Use a different characteristic for this attack check. Damage still uses the weapon’s damage characteristic.">Characteristic<select name="rule">'+
 (forced?'':option('','Standard'))+(forced?[forced]:rows).map(r=>option(talentKey(r),r.talentLabel+' · '+r.characteristicId+' '+r.characteristicValue)).join('')+'</select></label>':'')+
 (max?'<label title="Upgrade the attack once per rank used. Pay only when rolling.">Frenzied Attack<select name="frenzy">'+option(0,'Off')+Array.from({length:max},(_,i)=>option(i+1,'+'+(i+1)+' upgrade · '+(i+1)+(actor.system.role==='rival'?' Wounds':' Strain'))).join('')+'</select></label>':'');
}
function ammoField(actor,item,target){
 const rows=item?listAttackAmmunition(actor,item,target):[];
 return rows.length?'<label>Special ammunition<select name="ammo">'+option('','None')+rows.map(r=>option(r.id,r.name+' ('+r.quantity+')')).join('')+'</select></label>':'';
}
function variantField(item){
 const list=[...new Set(variants(item).map(q=>q.variant))];
 return list.length?'<label>Variant<select name="variant">'+list.map(v=>option(v,v)).join('')+'</select></label>':'';
}
export function configure(actor,item,helper,v,side){
 const options={rollModifiers:[],rollNotes:[],sourceVariant:v.variant,ammoId:v.ammo||undefined};
 const notes=options.rollNotes,mods=options.rollModifiers;
 const melee=item.system.attackMode==='melee'||/^(brawl|melee)/.test(item.system.skillId);
 if(melee&&rank26(actor,'Duelist')&&['one','many'].includes(v.duel26)){
  mods.push({id:'Duelist',pool:{add:v.duel26==='one'?{boost:1}:{setback:1}}});notes.push('Duelist')
 }
 if(!melee&&v.engaged26){
  if(!rank26(actor,'Precise Archery'))mods.push({id:'engaged-ally',pool:{upgradeNegative:1}});
  else notes.push('Precise Archery · engaged ally')
 }
 if(v.back26&&[1,2].includes(+v.back26))mods.push({id:'back-to-back',pool:{add:{boost:+v.back26}}});
 Object.assign(options,{undead26:!!v.undead26,improvised26:!!v.improvised26,poison26:!!v.poison26});
 const rule=choices(actor,item).find(r=>talentKey(r)===v.rule);
 if(v.rule&&!rule)throw Error('Talent changed. Reopen attack.');
 if(rule){
  Object.assign(options,{characteristicOverrideId:rule.characteristicId,appliedRuleLabel:rule.talentLabel,sourceId:rule.talentId,ruleId:rule.ruleId});
  notes.push(rule.talentLabel+' · '+rule.characteristicId);
 }
 if(helper){
  const ratings=(a,override)=>{const s=prepareActorSkillCheck(a,item.system.skillId,0,undefined,override);return {characteristic:s.characteristicValue,skillRank:s.skillRank}};
  const own=ratings(actor,rule?.characteristicId),other=ratings(helper);
  options.helpChoice=other.characteristic>own.characteristic&&other.skillRank>own.skillRank;
  const assisted=prepareAssistedCheck({actor:own,assistant:other,assistanceChoice:v.helpMode,difficulty:0});
  const skilled=assisted.assistanceMode==='skilled';
  mods.push({id:'encounter-assistance',priority:100,...(skilled?{characteristicOverride:assisted.effective.characteristic,skillRankOverride:assisted.effective.skillRank}:{pool:{add:{boost:1}}})});
  notes.push(helper.name+' · '+(skilled?'Skilled assistance ('+assisted.effective.characteristic+' / '+assisted.effective.skillRank+')':'Assistance +1 Boost'));
 }
 const pool={add:{}};
 for(const k of Object.keys(fields)){
  const value=Number(v[k]??0);
  if(!Number.isInteger(value)||value<0||value>10)throw Error('Use whole numbers from 0 to 10.');
  if(!value)continue;
  (kinds.includes(k)?pool.add:pool)[k]=value;
  notes.push(fields[k]+' +'+value);
 }
 const frenzy=Number(v.frenzy??0);
 if(!Number.isInteger(frenzy)||frenzy<0||frenzy>frenzyRanks(actor,item))throw Error('Talent cost is no longer available.');
 if(frenzy)notes.push('Frenzied Attack ×'+frenzy+' · '+frenzy+(actor.system.role==='rival'?' Wounds':' Strain'));
 if(v.story){
  const points=game.genesysStoryPoints?.snapshot?.();
  if(!points?.[side]||points.checkPending||points.heroicPending)throw Error('Story Point unavailable.');
  notes.push('Story Point · '+side+' pool');
 }
 if(v.story||frenzy){
  options.attackCost={story:v.story?side:null,frenzy,itemId:item===unarmed?null:item.id};
  pool.upgradePositive=(pool.upgradePositive??0)+frenzy+(v.story?1:0);
 }
 mods.push({id:'encounter-narrative',pool});
 return options;
}

export async function openAttackWindow(actor,target,state,resolve,check,preferred){
 const protectedAttacker=protectedActor50(actor);
 if(protectedActor50(target))throw Error('Protected target: use GM reference until private resource integration is available.');
 const weapons=protectedAttacker?[]:Array.from(actor.items.contents??actor.items).filter(i=>i.type==='weapon'&&ready(i,actor));
 if(preferred){
  const idx=weapons.findIndex(w=>w.id===preferred);
  if(idx<0)throw Error('Weapon no longer equipped.');
  weapons.unshift(...weapons.splice(idx,1));
 }
 const id='ga-'+foundry.utils.randomID();

 const vault=await encounterVault(actor,target,()=>{
  for(const node of [document.getElementById?.(id),document.getElementById?.(id+'-review')]){
   if(node)node.textContent='Vault changed. Close and reopen Attack.';
  }
 });
 try{
 const extra=[...(vault?.rows??[])];
 if(protectedAttacker&&!extra.length)throw Error('Protected NPC: approved runtime not available. Use the Tome GM reference.');
 const first=weapons[0]??unarmed;
 const selected=weapons[0]?.id??extra[0]?.[0]??'';
 const privateKey=k=>typeof k==='string'&&k.startsWith('vault:');
 const active=state.entries.find(e=>e.actorRef===state.activeActorRef);
 const side=active.side==='pc'?'player':'gm';
 const helpers=state.entries.filter(e=>e.side===active.side&&e.actorRef!==active.actorRef&&!e.pendingRoll&&e.encounterStatus==='active')
  .map(e=>[e.actorRef,resolve(e.actorRef)]).filter(([,a])=>a&&(game.user.isGM||a.isOwner||a.testUserPermission?.(game.user,'OBSERVER')));
 const points=game.genesysStoryPoints?.snapshot?.();
 const storyAllowed=points?.[side]>0&&!points.checkPending&&!points.heroicPending&&(game.user.isGM||side==='player');
 const itemFor=key=>key?actor.items.get(key):unarmed;
 function build(v,authorized){
  if(privateKey(v.attack)&&(!vault?.current()||!vault.rows.has(v.attack)))throw Error('Reopen Attack to refresh Vault.');
  if(privateKey(v.attack)&&!authorized)return {private:true,key:v.attack,values:v,options:{}};
  const item=authorized??itemFor(v.attack);
  if(item?.type!=='weapon'||!authorized&&v.attack&&!ready(item,actor))throw Error('Attack is no longer available.');
  const helper=v.helper?helpers.find(([ref])=>ref===v.helper)?.[1]:null;
  if(protectedAttacker&&(helper||v.rule||Number(v.frenzy??0)))throw Error('Protected NPC assistance and talent effects require a reviewed private profile. Use manual narrative modifiers.');
  if(protectedActor50(helper))throw Error('Protected NPC cannot provide automatic assistance against neutral stats.');
  if(v.helper&&(!helper||resolve(v.helper)!==helper))throw Error('Helper unavailable.');
  const options=configure(actor,item,helper,v,side);
  const prepared=prepareActorCombatAttack(actor,item,target,v.range,options);
  const pool=visiblePool(prepared,actor,target,v.saved44);
  const key=JSON.stringify(pool);
  options.saved44=v.saved44;options.input37={...v,expected:key};options.verifyPool=(current,a)=>{check();if(JSON.stringify(visiblePool(current,a,target,v.saved44))!==key)throw Error('Dice changed. Review the attack again.')};
  return {item,range:v.range,options,prepared,pool,key};
 }
 const vaultSummary=plan=>totals44(plan?.pool,plan&&!plan.private?[level32(target)==='full'?'Defense '+plan.prepared.defense:'',...plan.options.rollNotes]:[]);
 function preview(plan){
  if(plan.private)return '<p>Protected attack: the active GM authorizes and prepares the private profile when Roll attack is pressed.</p>';
  const {prepared:p,pool,options}=plan;
  const check=p.preparedWeaponAttack.check;
  const rows=[p.checkContext.skillLabel+' · '+p.checkContext.characteristicId+' '+check.effective.characteristic+' · Rank '+check.effective.skillRank,
   'Base · '+formatPool(check.construction.trace.base),
   ...(level32(target)==='full'?['Defense '+p.defense+' · Adversary '+p.adversaryRank]:[]),...options.rollNotes,...(p.itemModifierLabels??[])];
  if(readNarrativeDiceInbox(actor).length)rows.push('Includes pending narrative dice');
  return '<div class="ga-tray"><b>Dice Pool</b><div aria-label="'+esc(formatPool(pool))+'">'+kinds.map(k=>gem(k).repeat(pool[k]||0)).join('')+'</div></div><details><summary>Pool details</summary>'+rows.map(r=>'<p>'+esc(r)+'</p>').join('')+'<p>'+esc(formatPool(pool))+'</p></details>';
 }
 let initial,problem;
 try{initial=build({attack:selected,range:'engaged',variant:variants(first)[0]?.variant,rule:choices(actor,first).filter(r=>!r.optional).map(talentKey)[0]})}
 catch(error){problem=error.message}
 const content=`<section class="gv-attack" id="${id}">
 <div class="ga-title">${portrait(actor)}<b>${esc(actor.name)} → ${esc(target.name)}</b>${portrait(target)}</div>
 <div class="ga-grid"><label>Attack<select name="attack">${weapons.map(w=>option(w.id,w.name)).join('')}${extra.map(([key,e])=>option(key,e.title)).join('')}${protectedAttacker?'':option('','Unarmed')}</select></label>
 <label>Range<select name="range">${['engaged','short','medium','long','extreme'].map(r=>option(r,r[0].toUpperCase()+r.slice(1))).join('')}</select></label></div>
 <div data-variant>${variantField(first)}</div><div data-ammunition>${protectedAttacker?"":ammoField(actor,first,target)}</div>
 <details><summary>Combat circumstances</summary>
 ${rank26(actor,'Duelist')?'<label>Duelist · engaged opponents<select name="duel26"><option value="">Unknown / 2</option><option value="one">1</option><option value="many">3+</option></select></label>':''}
 <label>Back-to-Back · eligible sources<select name="back26"><option>0</option><option>1</option><option>2</option></select></label>
 <label><input type="checkbox" name="engaged26">Target engaged with ally (ranged)</label>
 ${[['Wraithbane','undead26','Undead target'],['Tavern Brawler','improvised26','Improvised weapon'],['Venom Soaked Blade','poison26','Poisoned weapon']].filter(([n])=>rank26(actor,n)).map(([n,k,l])=>'<label><input type="checkbox" name="'+k+'">'+n+' · '+l+'</label>').join('')}</details>
 <h4>Narrative Modifiers</h4><div class="ga-grid">${step('boost')}${step('setback')}</div>
 <label>Assistance<select name="helper">${option('','None')}${helpers.map(([ref,a])=>option(ref,a.name)).join('')}</select></label>
 <label hidden data-help>Prefer if both improve<select name="helpMode">${option('characteristic','Characteristic')}${option('skill','Skill rank')}</select></label>
 <details><summary>Advanced Modifiers</summary><div class="ga-grid">${Object.keys(fields).slice(2).map(step).join('')}</div></details>
 <div data-talents>${privateKey(selected)?'':talents(actor,first)}</div>
 <label class="ga-story"><input name="story" type="checkbox" ${storyAllowed?'':'disabled'}>Use Story Point <small>${side==='player'?'Players':'GM'} · ${points?.[side]??0}</small></label>
 ${offer44(actor,target.uuid,vaultSummary(initial))}${field32()}<div data-preview aria-live="polite">${initial?preview(initial):esc(problem)}</div></section>`;
 const abort=new AbortController();
 let shown=initial?.key;
 const find=root=>root.querySelector('[data-preview]');
 function read(root){
  const v=Object.fromEntries([...root.querySelectorAll('input,select')].filter(e=>e.name).map(e=>[e.name,e.type==='checkbox'?e.checked:e.value]));
  v.saved44=readSelection44(root);return build(v);
 }
 function change(e){
  const root=e.target.closest?.('.gv-attack');
  if(root?.id!==id)return;
  if(e.type==='click'){
   const button=e.target.closest('[data-step]');
   if(!button)return;
   e.preventDefault();
   const input=button.parentElement.querySelector('input');
   input.value=Math.min(10,Math.max(0,Number(input.value)+Number(button.dataset.step)));
  }
  const output=find(root),opened=output.querySelector('details')?.open;
  try{
   if(e.target.name==='attack'){
    const item=itemFor(e.target.value);
    root.querySelector('[data-variant]').innerHTML=item?variantField(item):'';
    root.querySelector('[data-ammunition]').innerHTML=protectedAttacker?'':ammoField(actor,item,target);
    root.querySelector('[data-talents]').innerHTML=item?talents(actor,item):'';
   }
   const plan=read(root);
   root.querySelector('[data-help]').hidden=!plan.options.helpChoice;
   root.querySelector("[data-total44]").textContent=vaultSummary(plan);shown=plan.key;output.innerHTML=preview(plan);
   if(opened&&!plan.private)output.querySelector('details').open=true;
  }catch(error){root.querySelector("[data-total44]").textContent=vaultSummary();shown=null;output.textContent=error.message}
  const submit=root.closest('form')?.querySelector('[data-action="roll"]');
  if(submit){submit.disabled=!shown;submit.textContent='Roll attack'}
 }
 for(const type of ['click','input','change'])document.addEventListener(type,change,{signal:abort.signal});
 let answer;
 try{
  answer=await foundry.applications.api.DialogV2.wait({
   window:{title:'Attack'},position:{width:554},content,rejectClose:false,
   buttons:[{action:'roll',label:'Roll attack',callback:(_event,_button,dialog)=>{
    check();
    const plan=read(dialog.element.querySelector('.gv-attack'));
    if(!shown||shown!==plan.key)throw Error('Dice changed. Review the attack again.');
    plan.options.visibility32=dialog.element.querySelector('[name=visibility32]')?.value;
    return plan;
   }},{action:'cancel',label:'Cancel',callback:()=>null}]
  });
 }finally{abort.abort()}
 if(answer?.private){
  check();
  const v=answer.values;
  return await vault.run(v.attack,v.range,answer.options.visibility32,item=>{
   check();
   const plan=build(v,item);
   delete plan.options.input37;
   return {options:plan.options};
  });
 }
 if(!answer?.item)return;
 check();
 return rollActorCombatAttackToChat(actor,answer.item,target,answer.range,answer.options);
 }finally{vault?.close()}
}
