import { addDice, removeDice } from "../domain/pool/index.js";

const SYSTEM_ID = "genesys-vtt";
const EFFECT_FLAG = "activeMagicEffectsV1800";

function n(value, fallback = 0) {
  const parsed = Number(value ?? fallback);
  return Number.isFinite(parsed) ? Math.max(0, Math.trunc(parsed)) : fallback;
}

export function getActorMagicEffects(actor) {
  const raw = actor?.getFlag?.(SYSTEM_ID, EFFECT_FLAG) ?? actor?.flags?.[SYSTEM_ID]?.[EFFECT_FLAG] ?? [];
  return Array.isArray(raw) ? raw.filter((entry) => entry?.active !== false).map((entry) => ({ ...entry })) : [];
}

export function getMagicAbilityDelta(actor) {
  const effects = getActorMagicEffects(actor);
  const augmented = effects.some((effect) => effect.actionId === "augment");
  const cursed = effects.some((effect) => effect.actionId === "curse");
  return (augmented ? 1 : 0) - (cursed ? 1 : 0);
}

export function applyMagicAbilityDeltaToPool(inputPool, delta) {
  let pool = { ...inputPool };
  const amount = Math.trunc(Number(delta ?? 0));
  if (amount > 0) return addDice(pool, { ability: Math.min(1, amount) });
  if (amount < 0 && n(pool.ability) > 0) pool = removeDice(pool, { ability: 1 });
  return pool;
}

export function applyMagicAbilityEffectsToPrepared(prepared, actor) {
  const delta = getMagicAbilityDelta(actor);
  if (!delta || !prepared?.construction?.pool) return prepared;
  const pool = applyMagicAbilityDeltaToPool(prepared.construction.pool, delta);
  const trace = prepared.construction.trace
    ? { ...prepared.construction.trace, afterRemovals: { ...pool } }
    : prepared.construction.trace;
  return {
    ...prepared,
    construction: { ...prepared.construction, pool, ...(trace ? { trace } : {}) },
    magicEffectModifiers: {
      ...(prepared.magicEffectModifiers ?? {}),
      abilityDelta: delta
    }
  };
}

export function hasSelectedEffect(effect, id) {
  return Array.isArray(effect?.effects) && effect.effects.some((entry) => String(entry?.id ?? "") === id && n(entry?.count, 1) > 0);
}

export function getMagicRuleEffects(actor){
 const effects=getActorMagicEffects(actor);
 const find=(action,id)=>effects.find(e=>e.actionId===action&&hasSelectedEffect(e,id));
 return {paralyzed:!!find('curse','paralyzed'),haste:!!find('augment','haste'),swift:!!find('augment','swift'),enervate:!!find('curse','enervate')};
}
export function magicStrainAmount(actor,amount){return Number(amount)>0?Number(amount)+(getMagicRuleEffects(actor).enervate?1:0):0;}
export function getMagicBarrierState(actor) {
  const barrier = getActorMagicEffects(actor).find((entry) => entry.actionId === "barrier") ?? null;
  if (!barrier) return { reduction: 0, sources: [] };
  const successes = n(barrier.success);
  if (successes <= 0) return { reduction: 0, sources: [] };
  const empowered = hasSelectedEffect(barrier, "empowered");
  const amount = empowered ? successes : 1 + Math.floor(Math.max(0, successes - 1) / 2);
  return {
    reduction: amount,
    sources: amount > 0 ? [{ id: barrier.id, casterName: barrier.casterName ?? "Caster", amount, empowered }] : []
  };
}

export function getMagicBarrierDamageReduction(actor) {
  return getMagicBarrierState(actor).reduction;
}

// Barrier grants a defense provider, not a second copy of armor or another Barrier.
export function getMagicBarrierDefense(actor) {
  return Math.min(4,Math.max(0,...getActorMagicEffects(actor)
    .filter(e=>e.actionId==='barrier'&&n(e.success)>0&&hasSelectedEffect(e,'add-defense'))
    .map(e=>n(e.knowledgeRank))));
}

export function getMagicBarrierReaction(actor) {
  const state = getMagicBarrierState(actor);
  if (state.reduction <= 0) return null;
  return {
    id: `magic-barrier:${state.sources.map((entry) => entry.id).join("|")}`,
    label: "Magic Barrier",
    sourceId: "magic-action:barrier",
    description: `Reduce post-soak damage by ${state.reduction}.`,
    timing: "pre-commit",
    optional: false,
    predicate: { all: [] },
    cost: {},
    effect: { type: "reduce-post-soak-damage", amount: state.reduction },
    usage: { limit: 1, period: "hit" }
  };
}

export function summarizeMagicEffect(effect) {
  const action = String(effect?.actionId ?? "magic");
  if (action === "augment") return "+1 Ability die to skill checks"+(hasSelectedEffect(effect,"haste")?"; second maneuver free":"");
  if (action === "curse") return "-1 Ability die from skill checks"+(hasSelectedEffect(effect,"paralyzed")?"; Staggered":"")+(hasSelectedEffect(effect,"enervate")?"; Enervate (+1 Strain per supported event; GM for other sources)":"");
  if (action === "barrier") {
    const successes = n(effect?.success);
    const empowered = hasSelectedEffect(effect, "empowered");
    const reduction = successes > 0 ? (empowered ? successes : 1 + Math.floor(Math.max(0, successes - 1) / 2)) : 0;
    return `reduce hit damage by ${reduction}`;
  }
  if (action === "conjure") return effect.summon?"Summoned creature · GM directs turn and commands":"conjuration pending GM follow-up";
  return String(effect?.actionLabel ?? action);
}

export const MAGIC_EFFECT_FLAG = EFFECT_FLAG;
