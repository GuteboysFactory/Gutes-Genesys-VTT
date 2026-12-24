import {normalizeMinionGroup} from '../domain/adversaries/index.js';
import {validateAttackRange} from '../domain/magic/range49.js';
import {protectedActor50} from './protected50.js';
const BANDS=['engaged','short','medium','long','extreme'];
const BASE={heal:0,augment:0,barrier:0,curse:1,dispel:1,conjure:0};
export const hasMagicEffect=(p,id)=>!!p?.selected?.some(e=>e.effect.id===id&&Number(e.count)>0);
export function spellRange(prepared){
 const action=prepared.action.id, ext=Number(prepared.selected?.find(e=>e.effect.id==='range')?.count??0);
 return BANDS[Math.min(4,(action==='attack'?1:BASE[action]??0)+ext)];
}
export function validateSpellRange(prepared,range){
 if(!range)return;
 if(prepared.action.id==='attack')return validateAttackRange(prepared,range);
 if(!(prepared.action.id in BASE))return;
 if(!BANDS.includes(range)||BANDS.indexOf(range)>BANDS.indexOf(spellRange(prepared)))throw Error('Spell cannot reach '+range+' range; select Range effects.');
}
export function validateEffectCombination(prepared){
 if(prepared.action.id==='curse'&&hasMagicEffect(prepared,'additional-target')&&['despair','paralyzed'].some(id=>hasMagicEffect(prepared,id)))throw Error('Despair and Paralyzed cannot be combined with Additional Target.');
}
// Primary first, then GM/player-selected ordered additional targets. One is included by the effect;
// each subsequent selected target spends one Advantage from the same successful check.
export function planMagicTargets(caster,prepared,input,resolve){
 validateEffectCombination(prepared);
 validateSpellRange(prepared,input.targetRange);
 const extras=input.extraTargets??[];
 if(!Array.isArray(extras)||extras.length>100)throw Error('Invalid additional targets.');
 if(extras.length&&!hasMagicEffect(prepared,'additional-target'))throw Error('Select Additional Target before choosing more targets.');
 const rows=[{targetRef:input.targetRef,effectId:input.effectId,conditionId:input.conditionId,criticalId:input.criticalId},...extras];
 const used=new Set();
 return rows.map(row=>{
  const target=resolve(caster,row.targetRef),key=target?.uuid??target?.id;
  if(!key)throw Error('Choose a valid spell target.');
  if(used.has(key))throw Error('A spell cannot affect the same target twice.');used.add(key);
  if(protectedActor50(target))throw Error('Protected NPC magic requires private resource integration.');
  return {...row,target};
 });
}
export function allocateMagicTargets(plan,result){
 const success=!!result?.succeeded;
 const advantage=Math.max(0,Number(result?.net?.advantage)||0);
 const included=success?Math.min(plan.length,2+advantage):Math.min(1,plan.length);
 const spent=success?Math.max(0,included-2):0;
 return {rows:plan.slice(0,included),spent,omitted:plan.length-included,result:{...result,net:{...result.net,advantage:Math.max(0,advantage-spent)}}};
}
export function activeHealingChoices(target){
 const conditions=(target?.system?.conditions??[]).filter(c=>c.active!==false&&!String(c.sourceId??'').startsWith('critical:'));
 const burn=target?.getFlag?.('genesys-vtt','burn47');
 if(burn?.remaining>0)conditions.push({id:'burn47:'+String(burn.source??''),conditionId:'Burn',flag:'burn47'});
 return {conditions,
 criticals:(target?.system?.criticalInjuries??[]).filter(c=>c.active!==false&&!c.healed&&Number(c.total??0)<151)};
}
export function healingTargetStatus(target){
 const state=globalThis.game?.genesysVtt?.initiative?.sceneState?.(globalThis.canvas?.scene);
 const entry=state?.entries?.find(e=>e.actorRef===(target.uuid??target.id));
 const dead=entry?.encounterStatus==='dead'||(target.system?.criticalInjuries??[]).some(c=>c.active!==false&&!c.healed&&(Number(c.total)>=151||String(c.name??'').toLowerCase()==='dead'));
 const s=target.system??{},strainTracks=['pc','nemesis'].includes(s.role??(target.hasPlayerOwner?'pc':'rival'));
 const group=s.role==='minion'?normalizeMinionGroup({...s.minionGroup,wounds:s.wounds?.value}):null;
 const incapacitated=group?group.defeated:Number(s.wounds?.value)>Number(s.wounds?.threshold)||(strainTracks&&Number(s.strain?.value)>Number(s.strain?.threshold));
 return {dead,incapacitated};
}
export function validateHealingTarget(target,prepared,row){
 const status=healingTargetStatus(target);
 if(status.dead)throw Error('Dead targets require GM-managed Resurrection, not ordinary Heal.');
 if(status.incapacitated&&!hasMagicEffect(prepared,'revive-incapacitated'))throw Error('An incapacitated target requires Revive Incapacitated.');
 const choices=activeHealingChoices(target);
 if(row.conditionId&&(!hasMagicEffect(prepared,'restoration')||!choices.conditions.some(c=>c.id===row.conditionId)))throw Error('Choose an active non-critical condition for Restoration.');
 if(row.criticalId&&(!hasMagicEffect(prepared,'heal-critical')||!choices.criticals.some(c=>c.id===row.criticalId)))throw Error('Choose an active healable Critical Injury.');
}
