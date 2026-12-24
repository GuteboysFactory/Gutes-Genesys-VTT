import {commitSituationalUses} from './item-runtime-v2052.js';
import {npcPacketGross} from './npc-ability-rules-v2052.js';
import {prepareSummon,spawnConjuredCreature,retireRemovedSummons,retireConjuredCreature} from './magic-summon-v2052.js';
import {planMagicTargets,allocateMagicTargets,validateSpellRange,validateHealingTarget,hasMagicEffect,activeHealingChoices} from './magic-target-plan-v2052.js';
import {validateAttackRange} from '../domain/magic/range49.js';
import {withMagicCast,spendMagicAction} from './magic49-cast.js';
import {getMagicBarrierDamageReduction,getMagicBarrierReaction,magicStrainAmount} from './magic-effect-rules-v1810.js';
import {immune47} from './rules47.js';
import {privateActor} from './privacy27.js';
import {recordDivine} from './talents26.js';
import { postRollChat } from "./tome-roll.js";
import { damageImmune } from '../domain/heroic/primary-effects.js';
import { heroicWeaponDamageBonus } from '../domain/heroic/combat-effects.js';
import { normalizeMinionGroup } from "../domain/adversaries/index.js";
import { actorCombatSnapshot, listCombatTargets, resolveCombatTargetReference,resolveCombatReactionWindow,commitPendingCombatResolutionToActor } from "./combat-service.js";
import {createPendingCombatResolution,applyReactionToPendingCombat,finalizePendingCombatResolution,setPendingGrossDamage} from '../domain/combat/index.js';
import {createCombatNarrativeSpendState} from './narrative-spend-service.js';
import {magicAttackProfile,magicTargetPool,typedDamageAdjustment,adjustTypedGross} from './magic-mechanics-v2051.js';
import {regular32} from './access32.js';
import { actorAdversaryContext, applyActorRoleDamage } from "./adversary-service.js";
import { rollNarrativeWithPresentation } from "./dice-renderer-bridge.js";
import { resultToChatHtml } from "./dice-ui.js";
import { rerenderRenderedCharacterSheet } from "./live-sheet-state.js";

const SYSTEM_ID = "genesys-vtt";
const VERSION = "0.0.1800";
const EFFECT_FLAG = "activeMagicEffectsV1800";
const TARGET_ACTIONS = Object.freeze(new Set(["attack", "augment", "barrier", "curse", "heal", "dispel"]));

function text(value) {
  return String(value ?? "").trim();
}

function n(value, fallback = 0) {
  const parsed = Number(value ?? fallback);
  return Number.isFinite(parsed) ? Math.max(0, Math.trunc(parsed)) : fallback;
}

function esc(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function randomId(prefix = "magic-effect") {
  const id = foundry?.utils?.randomID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
  return `${prefix}:${id}`;
}

function actorIdentity(actor) {
  return String(actor?.uuid ?? (actor?.id ? `Actor.${actor.id}` : actor?.name ?? ""));
}

function mayUpdate(actor) {
  return Boolean(game?.user?.isGM || actor?.isOwner);
}

export function actionNeedsMagicTarget(actionId) {
  return TARGET_ACTIONS.has(text(actionId));
}

export function listMagicTargets(caster) {
  const rows = listCombatTargets(caster).map((entry) => ({ ...entry }));
  return [
    { id: "self", name: `${caster?.name ?? "Caster"} [Self]`, kind: "self", actorId: caster?.id ?? "", actorUuid: caster?.uuid ?? null },
    ...rows
  ];
}

export function resolveMagicTarget(caster, reference) {
  const ref = text(reference);
  if (!ref) return null;
  if (ref === "self") return caster;
  return resolveCombatTargetReference(ref);
}

// Used by both the Composer preview and actual casting. Recompute from the live target.
export function prepareTargetedMagicAction(caster,input={}){
 const base=game?.genesysMagic;
 if(!base?.prepare)throw Error('Magic Action service is not ready.');
 const prepared=base.prepare(caster,input);
 const target=actionNeedsMagicTarget(prepared.action.id)?resolveMagicTarget(caster,input.targetRef):null;
 if(protectedActor50(caster)||protectedActor50(target))throw Error('Protected NPC magic requires private resource integration.');
 if(prepared.action.id!=='attack'||!target)return {prepared,target};
 const mods=magicTargetPool(prepared.pool,actorCombatSnapshot(target),{prone:(target.system?.conditions??[]).some(c=>c.active!==false&&c.conditionId==='prone')});
 return {prepared:{...prepared,pool:Object.freeze(mods.pool),targetModifiers:mods},target};
}

export function getActiveMagicEffects(actor) {
  const raw = actor?.getFlag?.(SYSTEM_ID, EFFECT_FLAG) ?? actor?.flags?.[SYSTEM_ID]?.[EFFECT_FLAG] ?? [];
  return Array.isArray(raw) ? raw.filter((entry) => entry?.active !== false).map((entry) => ({ ...entry })) : [];
}

async function writeActiveMagicEffects(actor, effects) {
  if (!mayUpdate(actor)) return false;
  await retireRemovedSummons(actor,getActiveMagicEffects(actor),effects);
  await actor.setFlag(SYSTEM_ID, EFFECT_FLAG, effects);
  await rerenderRenderedCharacterSheet(actor);
  return true;
}

export async function removeActiveMagicEffect(actor, effectId) {
  const id = text(effectId);
  const current = getActiveMagicEffects(actor);
  const next = current.filter((entry) => entry.id !== id);
  if (next.length === current.length) return { removed: null, applied: false };
  const removed = current.find((entry) => entry.id === id) ?? null;
  const applied = await writeActiveMagicEffects(actor, next);
  return { removed, applied };
}

async function addPersistentEffect(caster, target, prepared, result, options = {}) {
  const selected = prepared.selected.map((entry) => ({ id: entry.effect.id, label: entry.effect.label, count: entry.count }));
  const record = {
    id: randomId(`magic:${prepared.action.id}`),
    active: true,
    sourceType: "magic-action",
    sourceVersion: VERSION,
    actionId: prepared.action.id,
    actionLabel: prepared.action.label,
    skillId: prepared.skill.id,
    skillLabel: prepared.skill.label,
    casterRef: actorIdentity(caster),
    casterId: String(caster?.id ?? ""),
    casterName: String(caster?.name ?? "Caster"),
    targetRef: actorIdentity(target),
    targetId: String(target?.id ?? ""),
    targetName: String(target?.name ?? "Target"),
    success: n(result?.net?.success),
    advantage: n(result?.net?.advantage),
    knowledgeRank: n(prepared.knowledgeRank),
    effects: selected,
    concentration: Boolean(prepared.concentration),
    duration: {
      type: options.durationType ?? (prepared.concentration ? "through-end-next-turn" : "manual"),
      remaining: options.remaining ?? (prepared.concentration ? 1 : null),
      sustainMode: prepared.concentration ? "concentrate-maneuver" : "none"
    },
    createdAt: Date.now(),
    notes: text(options.notes)
  };
  if(record.concentration) Object.assign(record.duration,game.genesysMagicEffects?.durationSeedForCast?.(caster)??{});
  const nonStacking=["augment","barrier","curse"].includes(record.actionId);
  const current = getActiveMagicEffects(target).filter(e=>!nonStacking||e.actionId!==record.actionId);
  if(options.summonPlan){
    try{record.summon=await spawnConjuredCreature(caster,record,options.summonPlan);}
    catch(error){record.summonPending=true;record.notes+=' Token placement did not finish. Check the scene and resolve manually without rolling again. '+String(error.message??error);}
  }
  let applied;
  try{applied=await writeActiveMagicEffects(target,[...current,record]);}
  catch(error){if(record.summon&&!getActiveMagicEffects(target).some(e=>e.id===record.id))await retireConjuredCreature(caster,record);throw error;}
  if(record.summon&&!applied)await retireConjuredCreature(caster,record);
  return { record, applied };
}

function attackAdjustment(target,profile,input){
 const situational=input.damageAdjustment??0,immune=input.damageImmune??false;
 if((situational!==0||immune)&&!game.user?.isGM)throw Error('Only the GM may adjudicate situational damage adjustments.');
 return typedDamageAdjustment(target,profile.damageType,{situational,immune});
}

async function resolveAttack(caster,target,prepared,result,input){
 const profile=prepared.attackProfile??magicAttackProfile(prepared.selected,prepared.knowledgeRank);
 const snapshot=actorCombatSnapshot(target);
 const adjustment=attackAdjustment(target,profile,input);
 const sunburst=prepared.implement?.contentId==='sunburst-rune'&&prepared.skill.id==='runes'?10:0;
 const name=text(input.spellName).slice(0,96)||'Magic Attack';
 // Construct a transient attack profile, not an embedded Item. Reuse normal combat hit,
 // reactions, Soak, minion routing, critical scheduling and Advantage/Triumph spend state.
 const combat={preparedWeaponAttack:{weaponName:name,weapon:{name,damage:n(prepared.attackBaseDamage),critical:profile.critical,skillId:prepared.skill.id,qualities:profile.qualities,range:'short'}},
  damageCharacteristicValue:0,heroicDamageBonus:heroicWeaponDamageBonus(caster?.system?.heroicAbility),
  target:{...snapshot,soak:Math.max(0,snapshot.soak-sunburst)},attackMode:'ranged',targetRange:input.targetRange||'short',
  profile47:{table:'core',fire:profile.damageTypes.includes('fire'),damageType:profile.damageType},attackerDisplay:{name:caster.name,img:caster.img},card39:true};
 let pending=createPendingCombatResolution(combat,result);
 const grossDamage=pending.grossDamage;
 const immune=adjustment.immune||damageImmune(target?.system?.heroicAbility)||combat.profile47.fire&&immune47(target);
 if(pending.hit){
  pending=setPendingGrossDamage(pending,immune?0:npcPacketGross(target,adjustTypedGross(grossDamage,adjustment),{direct:true,area:false}));
  // Barrier is already a normal reaction provider. Apply its one mandatory reduction here
  // and let the existing window skip its used ID, including standalone/QA environments.
  const barrierReaction=getMagicBarrierReaction(target);
  if(!immune&&mayUpdate(target))pending=await resolveCombatReactionWindow(combat,pending,target,'pre-soak');
  if(!immune&&barrierReaction)pending=applyReactionToPendingCombat(pending,barrierReaction);
  if(!immune&&mayUpdate(target))pending=await resolveCombatReactionWindow(combat,pending,target,'pre-commit');
 }
 let resolution=finalizePendingCombatResolution(pending);
 const barrier=immune?0:getMagicBarrierDamageReduction(target);
 const track=resolution.damageTrack==='strain'&&actorAdversaryContext(target).tracksStrain?'strain':'wounds';
 const before=n(target.system?.[track]?.value);
 let damageAfterSoak=resolution.damageAfterSoak;const soak=resolution.effectiveSoak;
 let summary=pending.hit?`${target.name}: ${profile.damageType} damage ${grossDamage}${immune?' (immune)':pending.originalDamage!==grossDamage?' adjusted to '+pending.originalDamage:''}; Soak ${soak}; Barrier ${barrier}; ${damageAfterSoak} ${track} damage.`:'Attack missed; no damage applied.';
 if(!mayUpdate(target))return {kind:'attack',applied:false,pending:pending.hit,grossDamage,damageBeforeSoak:resolution.damageBeforeSoak,soak,barrier,damageAfterSoak,track,damageType:profile.damageType,summary};
 const committed=pending.hit?await commitPendingCombatResolutionToActor(target,combat,pending,caster.uuid):{applied:false};
 resolution=finalizePendingCombatResolution(pending);damageAfterSoak=resolution.damageAfterSoak;
 if(resolution.temporaryWoundsAbsorbed)summary=summary.replace(/; \d+ (wounds|strain) damage\.$/,'; temporary Wounds absorbed '+resolution.temporaryWoundsAbsorbed+'; '+damageAfterSoak+' '+track+' damage.');
 const narrative=createCombatNarrativeSpendState(caster,target,combat,resolution,committed.automaticCritical);
 // Keep area/Auto-fire/Poison/fictional secondary effects manual; native targeted spends use the existing resolver.
 narrative.card39=true;narrative.threshold39=!!combat.threshold39;
 narrative.protected50=privateActor(caster)||privateActor(target);
 narrative.hitProfile.damageType=profile.damageType;
 return {kind:'attack',applied:committed.applied,actual27:Math.max(0,n(target.system?.[track]?.value)-before),grossDamage,damageBeforeSoak:resolution.damageBeforeSoak,soak,barrier,damageAfterSoak,track,damageType:profile.damageType,damageAdjustment:adjustment,temporaryWoundsAbsorbed:resolution.temporaryWoundsAbsorbed??0,narrative,summary};
}

async function resolveHeal(target, prepared, result, input={}) {
  validateHealingTarget(target,prepared,input);
  if (!result?.succeeded) return { kind: "heal", applied: false, summary: "Heal failed; no recovery applied." };
  const woundsRecovered = n(result?.net?.success) + n(prepared?.implementMods?.healWoundsBonus);
  const strainRecovered = n(result?.net?.advantage);
  if (!mayUpdate(target)) {
    return {
      kind: "heal",
      applied: false,
      pending: true,
      woundsRecovered,
      strainRecovered,
      summary: `${target.name}: recover ${woundsRecovered} wounds${strainRecovered ? ` and ${strainRecovered} strain` : ""}; GM application required.`
    };
  }

  const role = actorAdversaryContext(target);
  const currentWounds = n(target?.system?.wounds?.value);
  const nextWounds = Math.max(0, currentWounds - woundsRecovered);
  const update = { "system.wounds.value": nextWounds };
  let actualStrain = 0;
  if (role.tracksStrain && strainRecovered > 0) {
    const currentStrain = n(target?.system?.strain?.value);
    const nextStrain = Math.max(0, currentStrain - strainRecovered);
    update["system.strain.value"] = nextStrain;
    actualStrain = currentStrain - nextStrain;
  }
  if (role.roleMinion) {
    const group = normalizeMinionGroup({
      members: target?.system?.minionGroup?.members ?? 1,
      memberWoundThreshold: target?.system?.minionGroup?.memberWoundThreshold ?? 1,
      wounds: nextWounds,
      casualties: target?.system?.minionGroup?.casualties ?? 0,
      groupSkillIds: target?.system?.minionGroup?.groupSkillIds ?? []
    });
    update["system.minionGroup.casualties"] = group.casualties;
  }
  const choices=activeHealingChoices(target);
  const condition=hasMagicEffect(prepared,'restoration')&&choices.conditions.find(c=>c.id===input.conditionId);
  const critical=hasMagicEffect(prepared,'heal-critical')&&choices.criticals.find(c=>c.id===input.criticalId);
  if(condition?.flag==='burn47')update['flags.genesys-vtt.burn47']={...target.getFlag(SYSTEM_ID,'burn47'),remaining:0};
  if(condition&&!condition.flag||critical)update['system.conditions']=(target.system.conditions??[]).filter(c=>c.id!==condition?.id&&(!critical||c.sourceId!==`critical:${critical.id}`));
  if(critical)update['system.criticalInjuries']=(target.system.criticalInjuries??[]).filter(c=>c.id!==critical.id);
  await target.update(update);
  await rerenderRenderedCharacterSheet(target);
  const actualWounds = currentWounds - nextWounds;
  return {
    kind: "heal",
    applied: true,
    woundsRecovered: actualWounds,
    strainRecovered: actualStrain,
    summary: `${target.name}: recovered ${actualWounds} wounds${actualStrain ? ` and ${actualStrain} strain` : ""}.${condition?` Removed ${condition.conditionId}.`:""}${critical?` Healed ${critical.name??"Critical Injury"}.`:""}`, conditionRemoved:condition?.id, criticalRemoved:critical?.id
  };
}

async function resolveDispel(target, effectId, result) {
  if (!result?.succeeded) return { kind: "dispel", applied: false, summary: "Dispel failed; the magical effect remains." };
  const active = getActiveMagicEffects(target);
  if (!active.length) return { kind: "dispel", applied: false, summary: `${target.name} has no tracked active magic effect to dispel.` };
  const selected = active.find((entry) => entry.id === text(effectId));
  if(!selected)return {kind:"dispel",applied:false,summary:"Selected effect is no longer active; no other effect was removed."};
  const removal = await removeActiveMagicEffect(target, selected.id);
  return {
    kind: "dispel",
    applied: removal.applied,
    pending: !removal.applied,
    removedEffect: selected,
    summary: removal.applied
      ? `${target.name}: removed ${selected.actionLabel ?? selected.actionId ?? "magic effect"}.`
      : `${target.name}: ${selected.actionLabel ?? selected.actionId ?? "magic effect"} is ready to remove; GM application required.`
  };
}

async function resolvePersistent(caster, target, prepared, result) {
  if (!result?.succeeded) return { kind: prepared.action.id, applied: false, summary: `${prepared.action.label} failed; no effect created.` };
  const added = await addPersistentEffect(caster, target, prepared, result);
  const suffix = prepared.concentration ? " It lasts through the end of the caster's next turn and is marked for Concentrate sustain." : "";
  return {
    kind: prepared.action.id,
    applied: added.applied,
    pending: !added.applied,
    effect: added.record,
    summary: added.applied
      ? `${target.name}: ${prepared.action.label} effect created.${suffix}`
      : `${target.name}: ${prepared.action.label} succeeded; GM application required.${suffix}`
  };
}

async function resolveConjure(caster, prepared, result,input={}) {
  if (!result?.succeeded) return { kind: "conjure", applied: false, summary: "Conjure failed; nothing is created." };
  let summonPlan=null,placementError="";
  try{summonPlan=prepareSummon(caster,prepared,input);}catch(error){placementError=String(error.message??error);}
  const added = await addPersistentEffect(caster, caster, prepared, result, {
    durationType: "through-end-next-turn",
    remaining: 1,
    summonPlan,
    notes: "GM selects the conjuration and adjudicates its turn/commands. Item conjurations and additional summons remain manual."+(placementError?" Token placement unavailable: "+placementError:"")
  });
  return {
    kind: "conjure",
    applied: added.applied,
    effect: added.record,
    pending:!added.record.summon,
    summary: added.applied
      ? (added.record.summon?"Creature summoned beside the caster. GM directs its placement and turn; the token expires with the spell.":(added.record.summonPending||placementError?"Conjuration succeeded; token placement is pending. Check the scene before placing it manually; do not roll again.":"Conjuration succeeded; GM chooses the conjured result."))
      : "Conjuration succeeded; GM follow-up is required."
  };
}

import {protectedActor50} from './protected50.js';
export async function resolveMagicAction(caster, prepared, result, input = {}) {
  const actionId = prepared.action.id;
  const target = actionNeedsMagicTarget(actionId) ? resolveMagicTarget(caster, input.targetRef) : null;
  if(protectedActor50(caster)||protectedActor50(target))throw Error('Protected NPC magic requires private resource integration.');
  if (actionNeedsMagicTarget(actionId) && !target) throw new Error(`${prepared.action.label} requires a valid target.`);
  if (actionId === "attack") return resolveAttack(caster, target, prepared, result,input);
  if (actionId === "heal") return resolveHeal(target, prepared, result,input);
  if (actionId === "dispel") return resolveDispel(target, input.effectId, result);
  if (["augment", "barrier", "curse"].includes(actionId)) return resolvePersistent(caster, target, prepared, result);
  if (actionId === "conjure") return resolveConjure(caster, prepared, result,input);
  return { kind: actionId, applied: false, summary: `${prepared.action.label} resolved narratively; no direct Actor mutation is required.` };
}

function effectList(prepared) {
  if (!prepared.selected.length) return "None";
  return prepared.selected.map((entry) => `${esc(entry.effect.label)}${entry.count > 1 ? ` ×${entry.count}` : ""}`).join(" · ");
}

async function postCastChat(caster, target, prepared, result, resolution,visibility32,spellName) {
  const name=String(spellName??'').trim().slice(0,96);
  const safeName=(!privateActor(caster)||regular32(caster))?name:'';
  const content=resultToChatHtml(result,{actor:caster,title:name||prepared.action.label+' · '+prepared.skill.label,
    item:prepared.implement,subtitle:target?'→ '+target.name:'',
    poolInfo:'Difficulty '+prepared.totalDifficulty,
    damage:resolution.kind==='attack'&&resolution.grossDamage!=null?{before:resolution.damageBeforeSoak,soak:resolution.soak,total:resolution.damageAfterSoak,track:resolution.track}:null,
    breakdown:resolution.kind==="attack"?'Attack base '+prepared.attackBaseDamage+' + '+result.net.success+' successes<p>'+esc(resolution.summary)+'</p>':"",
    notice:resolution.pending?'GM application required':resolution.kind==='attack'&&resolution.applied?resolution.actual27+' '+(resolution.track==='strain'?'Strain':'Wounds')+' applied':null,
    effects:(prepared.manualNotes??[]).map(note=>"<p>"+esc(note)+"</p>").join("")+'<p>'+effectList(prepared)+'</p><p>Magic cost · '+(prepared.paidMagicCostStrain??prepared.magicCostStrain)+' strain</p><p>'+esc(resolution.summary)+'</p>'});
  await postRollChat({ content, speaker: { alias: caster.name } }, result, false, {actor:caster,target,title:safeName||prepared.action.label,kind:"magic",visibility32,pending37:resolution.pending,before31:resolution.damageBeforeSoak,soak31:resolution.soak,total37:resolution.damageAfterSoak,temporaryWoundsAbsorbed:resolution.temporaryWoundsAbsorbed,applied27:resolution.applied,track27:resolution.track,damage27:resolution.actual27,mode:prepared.action.id==='attack'?'ranged':undefined,dealt:resolution.damageAfterSoak>0,combat:resolution.narrative,damageType:resolution.damageType});
}

export async function castMagicAction(caster, input = {}) {
 return withMagicCast(caster,async()=>{
  const targeted=prepareTargetedMagicAction(caster,input);
  const target=targeted.target,prepared={...targeted.prepared,paidMagicCostStrain:magicStrainAmount(caster,targeted.prepared.magicCostStrain)};
  if(protectedActor50(caster)||protectedActor50(target))throw Error('Protected NPC magic requires private resource integration.');
  if (actionNeedsMagicTarget(prepared.action.id) && !target) throw new Error(`${prepared.action.label} requires a target before rolling.`);
  validateSpellRange(prepared,input.targetRange);
  if(input.summonTemplateId)prepareSummon(caster,prepared,input);
  const plan=actionNeedsMagicTarget(prepared.action.id)?planMagicTargets(caster,prepared,input,resolveMagicTarget):[];
  for(const row of plan){
   if(prepared.action.id==='heal')validateHealingTarget(row.target,prepared,row);
   if(prepared.action.id==='dispel'&&!getActiveMagicEffects(row.target).some(effect=>effect.id===text(row.effectId)))throw Error('Choose an active effect to dispel for each selected target.');
  }
  if(prepared.action.id==='attack')attackAdjustment(target,prepared.attackProfile??magicAttackProfile(prepared.selected,prepared.knowledgeRank),input);
  if (prepared.action.id === "dispel" && !getActiveMagicEffects(target).some(effect=>effect.id===text(input.effectId))) throw new Error("Choose an active effect to dispel; the selection may have changed.");

  const heroicUi=await import('./heroic-primary-ui.js');
  const magicPool20={...prepared.pool};if(game.desk20?.fearDelta(caster,canvas.scene))magicPool20.setback=(magicPool20.setback||0)+1;
  const heroicPool=await heroicUi.preparePrimaryPool(caster,magicPool20);
  await spendMagicAction(caster,prepared.magicCostStrain);
  await commitSituationalUses(caster,prepared.situational);
  await recordDivine(caster,prepared.skill.id);
  let { result } = await rollNarrativeWithPresentation(heroicPool, {
    sourceType: "magic-action",
    sourceId: prepared.action.id,
    sourceLabel: `${prepared.action.label} (${prepared.skill.label})`,
    actorName: caster.name,
    actorId: caster.id, protected27:input.visibility32==='details'||input.visibility32==='secret'||privateActor(caster)||privateActor(target),
    speakerAlias: caster.name,
    metadata: {
      settingId: prepared.settingId,
      skillId: prepared.skill.id,
      actionId: prepared.action.id,
      difficulty: prepared.totalDifficulty,
      implementId: prepared.implement?.id ?? "",
      targetRef: text(input.targetRef),
      effectId: text(input.effectId),
      effects: prepared.selected.map((entry) => ({ id: entry.effect.id, count: entry.count }))
    }
  });

  try{
    result=await heroicUi.applyPrimaryResult(caster,prepared.skill.id,result);
    if(game.genesysRunes?.applyRuneFate)result=await game.genesysRunes.applyRuneFate(caster,result);
    await game.genesysCriticalLifecycle?.consumeNextCheck?.(caster);
  }finally{
    // A check was rolled, so the cost is owed even if a later hook fails.
    await applyActorRoleDamage(caster,{strain:prepared.magicCostStrain});
  }
  const allocation=plan.length>1?allocateMagicTargets(plan,result):null;
  let resolution;
  if(allocation){
    const outcomes=[];
    for(const row of allocation.rows){
      try{outcomes.push({target:row.target,resolution:await resolveMagicAction(caster,prepared,allocation.result,{...input,...row})});}
      catch(error){outcomes.push({target:row.target,resolution:{applied:false,pending:true,summary:`${row.target.name}: ${error.message}`}});}
    }
    resolution={kind:prepared.action.id,applied:outcomes.some(o=>o.resolution.applied),pending:outcomes.some(o=>o.resolution.pending),outcomes,
      summary:outcomes.map(o=>o.resolution.summary).join(' | ')+(allocation.spent?` | ${allocation.spent} Advantage spent on extra targets.`:'')+(allocation.omitted?` | ${allocation.omitted} optional target(s) not affected.`:'')};
  }else resolution=await resolveMagicAction(caster, prepared, result, input);
  await postCastChat(caster, target, prepared, result, resolution,input.visibility32,input.spellName);
  return { prepared, result, target, resolution };
 });
}

Hooks.once("ready", () => {
  const api = Object.freeze({
    version: "0.1.2052-work.1",
    actionNeedsTarget: actionNeedsMagicTarget,
    listTargets: listMagicTargets,
    resolveTarget: resolveMagicTarget,
    getActiveEffects: getActiveMagicEffects,
    prepareTargeted:prepareTargetedMagicAction,
    removeEffect: removeActiveMagicEffect,
    resolve: resolveMagicAction,
    cast: castMagicAction
  });
  Object.defineProperty(game, "genesysMagicResolution", { configurable: true, value: api });
  console.log(`${SYSTEM_ID} | ${VERSION} Magic Effects & Target Resolution service ready`);
});
