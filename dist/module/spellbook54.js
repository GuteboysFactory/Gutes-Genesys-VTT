// Original reusable recipes for the existing Genesys action engine, not new rules.
import {CORE_MAGIC_ACTIONS, getActorMagicState, prepareMagicAction} from './magic-action-service-v1790.js';
import {normalizeMagicEnergy} from './magic-mechanics-v2051.js';
const SID='genesys-vtt', FLAG='spells26';
const recipe=(id,name,skillId,actionId,effects={},description='')=>Object.freeze({id:'core-template:'+id,name,skillId,actionId,effects:Object.freeze(effects),description,source:'Core-based recipe'});
export const SPELL_LIBRARY=Object.freeze([
 recipe('arcane-bolt','Arcane Bolt','arcana','attack',{},'A focused magical strike.'),
 recipe('ember-burst','Ember Burst','arcana','attack',{fire:1,blast:1},'An explosive flare; quality spending is resolved by the GM.'),
 recipe('storm-lance','Storm Lance','arcana','attack',{lightning:1,range:1},'A lightning strike with extended reach.'),
 recipe('frost-bolt','Frost Bolt','arcana','attack',{ice:1},'A chilling strike with control potential.'),
 recipe('force-pulse','Force Pulse','arcana','attack',{impact:1},'A wave of force.'),
 recipe('iron-breaker','Iron Breaker','arcana','attack',{destructive:1},'A forceful strike against protection.'),
 recipe('arcane-ward','Arcane Ward','arcana','barrier',{},'Protect a nearby target.'),
 recipe('mirror-ward','Mirror Ward','arcana','barrier',{reflection:1},'A ward with reflective potential.'),
 recipe('spectral-tool','Spectral Tool','arcana','conjure',{},'Conjure a temporary simple object.'),
 recipe('unbind','Unbind','arcana','dispel',{},'Attempt to end a tracked magical effect.'),
 recipe('hex-of-misfortune','Hex of Misfortune','arcana','curse',{misfortune:1},'Hinder a target’s next checks.'),
 recipe('witchlight','Witchlight','arcana','utility',{},'Minor light or similar narrative magic.'),
 recipe('divine-strike','Divine Strike','divine','attack',{ 'holy-unholy':1},'A strike aligned with the caster’s faith; GM adjudicates opposition.'),
 recipe('lay-on-hands','Lay on Hands','divine','heal',{},'Restore wounds and strain.'),
 recipe('purifying-touch','Purifying Touch','divine','heal',{restoration:1},'Healing with a potential condition removal.'),
 recipe('mend-injury','Mend Injury','divine','heal',{'heal-critical':1},'Healing with a critical-injury option.'),
 recipe('protective-prayer','Protective Prayer','divine','barrier',{},'A prayer of protection.'),
 recipe('sacred-sanctuary','Sacred Sanctuary','divine','barrier',{sanctuary:1},'Protect against foes opposed to the caster’s faith.'),
 recipe('blessing','Blessing of Resolve','divine','augment',{},'Bolster an ally.'),
 recipe('vital-blessing','Vital Blessing','divine','augment',{'divine-health':1},'Temporarily strengthen an ally.'),
 recipe('banish-enchantment','Banish Enchantment','divine','dispel',{},'Attempt to end a magical effect.'),
 recipe('thorn-strike','Thorn Strike','primal','attack',{},'A direct natural strike.'),
 recipe('winter-grasp','Winter Grasp','primal','attack',{ice:1},'A chilling strike with control potential.'),
 recipe('gentling-wave','Gentling Wave','primal','attack',{'non-lethal':1},'A non-lethal magical strike.'),
 recipe('wild-vigor','Wild Vigor','primal','augment',{'primal-fury':1},'Amplify natural fighting capability.'),
 recipe('restoring-growth','Restoring Growth','primal','heal',{},'Restore a living target.'),
 recipe('call-familiar','Call Familiar','primal','conjure',{'summon-ally':1},'Summon an ally under GM adjudication.'),
 recipe('song-of-courage','Song of Courage','verse','augment',{},'Inspire an ally.'),
 recipe('quickstep','Quickstep','verse','augment',{haste:1},'A song that supports a second maneuver.'),
 recipe('soothing-verse','Soothing Verse','verse','heal',{},'Restore a target through magic.'),
 recipe('discordant-verse','Discordant Verse','verse','curse',{},'Weaken a target’s checks.'),
 recipe('rune-strike','Rune Strike','runes','attack',{},'Uses the currently selected eligible shard.'),
 recipe('rune-ward','Rune Ward','runes','barrier',{},'Uses a compatible shard; shard rules determine effects.'),
 recipe('rune-mending','Rune Mending','runes','heal',{},'Healing through a compatible shard.')
 ]);
const clean=(v,n)=>String(v??'').trim().slice(0,n);
export function mayUseSpellbook(actor){return !!actor&&(!!globalThis.game?.user?.isGM||actor.isOwner===true);}
export function spellRows(actor){
 if(!mayUseSpellbook(actor))return [];
 const rows=actor.getFlag?.(SID,FLAG);
 return (Array.isArray(rows)?rows:[]).filter(x=>x&&typeof x==='object').map((x,i)=>({...x,id:typeof x.id==='string'&&x.id?x.id:'legacy:'+i}));
}
export function availableRecipes(actor){
 if(!mayUseSpellbook(actor))return [];
 const state=getActorMagicState(actor);
 return SPELL_LIBRARY.filter(r=>state.skills.some(s=>s.id===r.skillId&&s.canCast&&s.actions.includes(r.actionId)));
}
export function spellSpec(row){
 const def=CORE_MAGIC_ACTIONS[row?.actionId];
 if(!def||typeof row.skillId!=='string')throw Error('Unknown spell action or skill.');
 const effects={};
 for(const [id,count] of Object.entries(normalizeMagicEnergy(row))){
  if(count===0)continue;
  const e=def.effects.find(x=>x.id===id&&(!x.skillIds.length||x.skillIds.includes(row.skillId)));
  if(!e||!Number.isInteger(count)||count<1||count>(e.repeatable?e.maxCount:1))throw Error('Invalid spell effect: '+id);
  effects[id]=count;
 }
 return {skillId:row.skillId,actionId:row.actionId,implementId:clean(row.implementId,128),firstEffectId:clean(row.firstEffectId,80),effects};
}
export function recipeForActor(actor,row){
 const spec=spellSpec(row);
 if(row.implementId===undefined&&spec.skillId==='runes')spec.implementId=getActorMagicState(actor).implements.find(i=>i.tags?.includes('runebound-shard'))?.id??'';
 return {...row,...spec};
}
export function previewSpell(actor,row){
 try{return {prepared:prepareMagicAction(actor,recipeForActor(actor,row)),error:''};}catch(e){return {prepared:null,error:String(e.message??e)};}
}
const writes=new Set();
async function mutate(actor,fn){
 if(!mayUseSpellbook(actor))throw Error('Caster ownership required.');
 const key=actor.uuid??actor.id;
 if(writes.has(key))throw Error('A spellbook change is already being saved.');
 writes.add(key);
 try{const rows=spellRows(actor);const next=fn(rows);await actor.setFlag(SID,FLAG,next);return next;}finally{writes.delete(key);}
}
export async function saveSpell(actor,row,{editId}={}){
 return mutate(actor,rows=>{
  const name=clean(row.name,96);if(!name)throw Error('Enter a spell name.');
  if(editId&&!rows.some(x=>x.id===editId))throw Error('Spell changed. Reopen Spellbook.');
  if(rows.some(x=>clean(x.name,96).toLowerCase()===name.toLowerCase()&&x.id!==editId))throw Error('That name is already in your Spellbook.');
  const spec=spellSpec(row);prepareMagicAction(actor,spec);
  const id=editId??crypto.randomUUID();
  const saved={id,name,description:clean(row.description,600),...spec,source:clean(row.source||'Custom',80)};
  return editId?rows.map(x=>x.id===editId?saved:x):[...rows,saved];
 });
}
export async function removeSpell(actor,id){return mutate(actor,rows=>{if(!rows.some(x=>x.id===id))throw Error('Spell no longer exists.');return rows.filter(x=>x.id!==id);});}
