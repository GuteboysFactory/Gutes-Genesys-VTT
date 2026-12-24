// Native, explicitly configured creature mechanics. No adventure IDs or name matching.
export const NPC_ABILITY_FLAG='npcAbilities2052';
const SID='genesys-vtt';
export const NPC_CONDITIONS=Object.freeze(['disoriented','immobilized','staggered','prone','fear']);
export const DAMAGE_TYPES=Object.freeze(['acid','fire','cold','electricity']);
export const RANGE_BANDS=Object.freeze(['engaged','short','medium','long','extreme']);
const flag=(a,k)=>a?.getFlag?.(SID,k)??a?.flags?.[SID]?.[k];
const integer=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
const idOk=s=>typeof s==='string'&&/^[a-zA-Z0-9._:-]{1,160}$/.test(s);
export function normalizeNpcAbility(row){
 if(!row||!idOk(row.id)||typeof row.label!=='string'||!row.label.trim()||row.label.length>120||row.enabled!==undefined&&typeof row.enabled!=='boolean')throw Error('Invalid creature ability identity.');
 const base={id:row.id,label:row.label.trim(),enabled:row.enabled!==false,kind:row.kind};
 switch(row.kind){
 case 'regeneration': {
  if(!integer(row.amount,1,100)||!Array.isArray(row.bypass)||row.bypass.some(t=>!DAMAGE_TYPES.includes(t)))throw Error('Choose a recovery amount and exact damage bypass types.');
  return {...base,amount:row.amount,bypass:[...new Set(row.bypass)]};
 }
 case 'dispersed-body':return base;
 case 'typed-trait':
  if(!DAMAGE_TYPES.includes(row.damageType)||!integer(row.resistance,0,100)||!integer(row.vulnerability,0,100)||typeof row.immune!=='boolean')throw Error('Choose a damage type, resistance and vulnerability.');
  return {...base,damageType:row.damageType,resistance:row.resistance,vulnerability:row.vulnerability,immune:row.immune};
 case 'condition-immunity':
  if(!NPC_CONDITIONS.includes(row.condition))throw Error('Choose a specific supported condition.');
  return {...base,condition:row.condition};
 case 'on-hit-resistance':
  if(!idOk(row.weaponId)||!idOk(row.skillId)||!integer(row.advantageCost,1,6)||!integer(row.difficulty,1,5)||!NPC_CONDITIONS.includes(row.condition)||!integer(row.turns,1,10)||!['turn','hit'].includes(row.frequency))throw Error('Choose an exact attack, Advantage cost, resistance skill, difficulty, condition and duration.');
  return {...base,weaponId:row.weaponId,advantageCost:row.advantageCost,skillId:row.skillId,difficulty:row.difficulty,condition:row.condition,turns:row.turns,frequency:row.frequency};
 case 'resistance-check':
  if(!idOk(row.skillId)||!integer(row.difficulty,1,5)||!NPC_CONDITIONS.includes(row.condition)||!integer(row.turns,1,10)||!RANGE_BANDS.includes(row.range)||!['encounter','turn','none'].includes(row.frequency))throw Error('Choose a skill, difficulty, condition, duration, range and usage for the resistance check.');
  return {...base,skillId:row.skillId,difficulty:row.difficulty,condition:row.condition,turns:row.turns,range:row.range,frequency:row.frequency};
 default:throw Error('Unsupported creature ability type.');
 }
}
export function normalizeNpcAbilities(rows){
 if(!Array.isArray(rows)||rows.length>100)throw Error('Invalid creature abilities.');
 const ids=new Set();return rows.map(raw=>{const row=normalizeNpcAbility(raw);if(ids.has(row.id))throw Error('Duplicate creature ability ID.');ids.add(row.id);return row;});
}
export function readNpcAbilities(actor){
 // The flag is the editable per-Actor configuration; typed embedded talents may also provide a rule.
 // Malformed individual rows never become executable. The editor validates all saved rows.
 const out=[],seen=new Set();
 const raw=flag(actor,NPC_ABILITY_FLAG);const rows=Array.isArray(raw)?raw:[];
 const add=row=>{try{const n=normalizeNpcAbility(row);if(!seen.has(n.id)){out.push(n);seen.add(n.id);}}catch{}};
 rows.forEach(add);
 for(const i of Array.from(actor?.items?.contents??actor?.items??[])){
  if(i.type!=='talent'||i.system?.enabled===false)continue;
  for(const r of i.system?.rules??[])if(r.type==='npc.ability'&&r.effect?.ability)add(r.effect.ability);
 }
 return out;
}
export function enabledNpcAbilities(actor,kind){return readNpcAbilities(actor).filter(r=>r.enabled&&(!kind||r.kind===kind));}
export function npcConditionImmune(actor,condition){return enabledNpcAbilities(actor,'condition-immunity').some(r=>r.condition===condition);}
// Already adjusted gross, before ordinary Soak / Pierce / Breach. Only an actually direct packet qualifies.
export function npcPacketGross(actor,gross,{direct=false,area=false}={}){
 const n=Math.max(0,Number(gross)||0);return direct&&!area&&enabledNpcAbilities(actor,'dispersed-body').length?Math.floor(n/2):n;
}
export function damageTypeFromProfile(profile={}){
 if(!profile)return 'untyped';
 if(DAMAGE_TYPES.includes(profile.damageType))return profile.damageType;
 if(profile.damageType==='mixed'||profile.damageType==='untyped')return 'untyped';
 if(profile.fire||profile.table==='heat')return 'fire';
 if(['cold','electricity'].includes(profile.table))return profile.table;
 return 'untyped';
}
export function configuredRegeneration(actor){return enabledNpcAbilities(actor,'regeneration').sort((a,b)=>b.amount-a.amount||a.id.localeCompare(b.id))[0]??null;}
export function npcRecoverySuppressionPatch(actor,type,actualWounds,scene=globalThis.canvas?.scene){
 const regen=configuredRegeneration(actor),encounterId=String(scene?.getFlag?.(SID,'ruleEncounterId')??'');
 if(!regen||!regen.bypass.includes(type)||!(actualWounds>0)||!encounterId)return {};
 return {[`flags.${SID}.npcRegenSuppression2052`]:{abilityId:regen.id,sceneId:scene.id,encounterId,type}};
}
export function regenerationDecision(actor,state,scene){
 const ability=configuredRegeneration(actor);if(!ability)return null;
 const encounterId=String(scene?.getFlag?.(SID,'ruleEncounterId')??'');
 const current=Number(actor.system?.wounds?.value),threshold=Number(actor.system?.wounds?.threshold);
 if(!encounterId||!integer(current,0,10000000)||!integer(threshold,1,10000000))return null;
 // A defeated/exceeded actor and a tracked incapacitated Nemesis are never revived by passive recovery.
 const entry=state?.entries?.find(e=>e.actorRef===actor.uuid);
 if(state.status!=='active'||state.activeActorRef!==actor.uuid||!entry||(entry.encounterStatus??'active')!=='active'||!['rival','nemesis'].includes(actor.system?.role)||current>threshold||actor.system.role==='nemesis'&&Number(actor.system.strain?.value)>Number(actor.system.strain?.threshold)||(actor.system.criticalInjuries??[]).some(i=>i.active!==false&&!i.healed&&(Number(i.total)>=151||String(i.name??'').toLowerCase()==='dead')))return null;
 const old=flag(actor,'npcRegeneration2052'),key=`${encounterId}:${scene.id}:${state.round}`;
 if(old?.key===key)return null;
 const suppression=flag(actor,'npcRegenSuppression2052');
 const blocked=suppression?.abilityId===ability.id&&suppression.sceneId===scene.id&&suppression.encounterId===encounterId&&ability.bypass.includes(suppression.type);
 return {key,blocked:Boolean(blocked),ability,before:current,after:blocked?current:Math.max(0,current-ability.amount)};
}

// Snapshot the explicit designated attack and usage scope into its normal narrative spend state.
export function npcRiderOptions(actor,weaponId,hit,scene=globalThis.canvas?.scene){
 if(!hit||!weaponId)return [];
 const turn=flag(scene,'initiativeState'),encounterId=String(flag(scene,'ruleEncounterId')??'');
 const scope=turn?.status==='active'&&encounterId?JSON.stringify([scene.id,encounterId,turn.round,turn.turnNumber,turn.activeActivationId]):null;
 return enabledNpcAbilities(actor,'on-hit-resistance').filter(r=>r.weaponId===weaponId).map(r=>({id:'npc-rider:'+r.id,effectId:'npc-rider',label:r.label,rank:1,advantageCost:r.advantageCost,triumphAllowed:false,manualEffect:false,ability:r,scope}));
}