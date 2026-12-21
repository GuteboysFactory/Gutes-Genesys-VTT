import {controls48,plan48,modify48,validate48} from './skill48.js';
import {totals44,offer44,readSelection44,diceSelection44} from './narrative-dice-transfer-v1818.js';
import {readNarrativeDiceInbox,applyNarrativeDiceTransfers} from './narrative-dice-transfer-v1818.js';
import {field32} from './visibility32.js';
import {modal,esc,talent,linked,picks,rule,support} from './talents26.js';
import {applyPoolModifiers,upgradePositive,upgradeNegative,downgradePositive,downgradeNegative} from '../domain/pool/index.js';
const dice={boost:'#77c8f3',ability:'#57b657',proficiency:'#ffda58',setback:'#15141a',difficulty:'#945cc9',challenge:'#de4540'};
export function preview(base,mods,remove){
 const pool=applyPoolModifiers(base,mods).pool;
 pool.setback=Math.max(0,pool.setback-remove);return pool;
}
export async function review(a,id,opts,build,check=()=>{}){
 const first=build(a,id,opts),links=linked(a,id),side=a.system.role==='pc'?'player':'gm';
 const body='<p>'+esc(a.name)+' · '+esc(first.characteristicLabel)+' '+first.check.actor.characteristic+' · Rank '+first.check.actor.skillRank+'</p>'+
 '<div class="pool26">'+Object.entries(dice).map(([k,c])=>'<button type="button" data-die="'+k+'" title="'+k+' · Right +1 / Left −1"><i style="background:'+c+'"></i><strong></strong><small>'+k+'</small></button>').join('')+'</div><small>Right-click to add · Left-click to remove · Final pool shown</small>'+
 '<small>Shift + right-click to upgrade · Shift + left-click to downgrade</small><p data-shifts hidden></p>'+
 '<label><input type="checkbox" name="sp"> Spend 1 Story Point · '+side+'</label>'+
 controls48(a,id,opts.mode)+offer44(a)+field32()+
 (talent(a,'Forager')?'<label><input type="checkbox" name="forage"> Finding food, water or shelter</label>':'')+
 (['perception','vigilance'].includes(id)?'<label>Ally with Heightened Awareness<select name="aware"><option value="0">None</option><option value="1">Short</option><option value="2">Engaged</option></select></label><label><input type="checkbox" name="crowd">Locating an Unremarkable target in a crowd</label>':'')+
 '<p data-effects></p>'+links.map(i=>'<details><summary>'+esc(i.name)+(rule(i).ranked?' · Rank '+esc(i.system.rank||1):'')+'</summary>'+esc(rule(i).effect)+'<small>'+esc(support(i.system.sourceId))+'</small>'+'</details>').join('')+'<button type="button" data-reset>Reset</button>';
 let result,sp;
 const yes=await modal('Roll · '+first.skillLabel,body,el=>{
  const f=el.querySelector('form').elements,delta={},shifts=[];
  function update(){
   const p=build(a,id,{...opts,difficulty:Math.trunc(Math.max(0,Math.min(5,Number(opts.difficulty??2)))),skipKnack:true});
   const mods={add:{},remove:{}};
   for(const [k,n] of Object.entries(delta))mods[n>0?'add':'remove'][k]=Math.abs(n);
   if(+f.aware?.value)mods.add.boost=(mods.add.boost||0)+Number(f.aware.value);
   if(f.crowd?.checked)mods.add.setback=(mods.add.setback||0)+1;
   sp=f.sp.checked;if(sp)mods.upgradePositive=1;
   const knack=picks(talent(a,'Knack for It')).flat().includes(id),forage=f.forage?.checked;
   p.saved44=readSelection44(el);const waiting=diceSelection44(a,p.saved44).filter(t=>!t.attackOnly);
   const previewBase=applyNarrativeDiceTransfers(p.check.construction.pool,waiting).pool;
   p.inbox37=waiting.map(t=>[t.id,t.dieType,t.count]);
   let pool=preview(previewBase,mods,0);
   p.plan48=plan48(a,id,opts.mode,f);
   modify48(pool,p.plan48,p.modifierLabels);
   const reduce=label=>{const used=Math.min(2,pool.setback);pool.setback-=used;p.modifierLabels.push(label+' · −'+used+' Setback'+(!used?' (up to 2)':''))};
   if(knack)reduce('Knack for It');
   if(forage)reduce('Forager');
   if(+f.aware?.value)p.modifierLabels.push('Heightened Awareness · +'+f.aware.value+' Boost');
   if(f.crowd?.checked)p.modifierLabels.push('Unremarkable · +1 Setback');
   for(const op of shifts)pool=({upgradePositive,upgradeNegative,downgradePositive,downgradeNegative})[op](pool,1);
   const desc=el.querySelector('[data-shifts]');
   desc.hidden=!shifts.length;desc.textContent=shifts.map(op=>op.replace(/([A-Z])/,' $1')).join(' · ');
   for(const b of el.querySelectorAll('[data-die]'))b.querySelector('strong').textContent=pool[b.dataset.die];
   el.querySelector('[data-effects]').textContent=[p.appliedRuleLabel,...p.modifierLabels,...waiting.map(t=>'Transferred · '+t.count+' '+t.dieType)].filter(Boolean).join(' · ')||'No automatic modifiers';
   el.querySelector('[data-total44]').textContent=totals44(pool,[p.appliedRuleLabel,...p.modifierLabels,...['boost','setback'].filter(k=>delta[k]).map(k=>'Manual '+k+' '+delta[k])]);
   p.check.construction.pool=pool;
   p.check.construction.trace.afterRemovals={...pool};p.visibility32=f.visibility32?.value;result=p;
  }
  for(const b of el.querySelectorAll('[data-die]'))b.onclick=b.oncontextmenu=e=>{
   e.preventDefault();const k=b.dataset.die,n=+(b.querySelector('strong').textContent);
   const plus=e.type==='contextmenu';
   if(e.shiftKey){
    if(['boost','setback'].includes(k)||shifts.length>=24)return;
    const pos=['ability','proficiency'].includes(k);
    if(!plus&&!Number(el.querySelector('[data-die='+(pos?'proficiency':'challenge')+'] strong').textContent))return;
    shifts.push((plus?'upgrade':'downgrade')+(pos?'Positive':'Negative'));safe();return;
   }
   if(plus?n>=30:n===0)return;
   delta[k]=(delta[k]||0)+(plus?1:-1);safe()
  };
  const safe=()=>{try{update();el.querySelector('[role=alert]').textContent=''}catch(e){result=null;el.querySelector('[role=alert]').textContent=e.message}};
  el.oninput=safe;el.querySelector('[data-reset]').onclick=()=>{el.querySelector('form').reset();shifts.length=0;for(const k in delta)delete delta[k];safe()};update();
 },()=>{check();if(!result)throw Error('Review check.');validate48(a,result.plan48);return true},'Roll');
 if(!yes)return null;
 check();
 if(JSON.stringify(result.inbox37)!==JSON.stringify(diceSelection44(a,result.saved44).filter(t=>!t.attackOnly).map(t=>[t.id,t.dieType,t.count])))throw Error('Transferred dice changed. Reopen this check.');
 if(sp){
  const api=game.genesysStoryPoints;
  if(game.user.isGM)await api.spend(side,1,api.snapshot().revision);
  else if(side==='player')await (await import('./story-point-counter-v1833.js')).requestSpend(api.snapshot());
  else throw Error('GM required');
 }
 return result;
}
