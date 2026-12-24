import {absorbTemporaryWounds} from './item-runtime-v2052.js';
import {magicStrainAmount} from './magic-effect-rules-v1810.js';
import {typeLabel,flexibleType} from '../domain/adversaries/actor-types.js';
import {isWinded} from '../domain/criticals/strain-restriction.js';
import { damageImmune } from '../domain/heroic/primary-effects.js';
import { minionSkillRank, normalizeActorRole, normalizeMinionGroup, routeDamageForActorRole, tracksStrainNormally } from "../domain/adversaries/index.js";
import { rerenderRenderedCharacterSheet } from "./live-sheet-state.js";
function n(value, fallback = 0) {
    const parsed = Number(value ?? fallback);
    return Number.isFinite(parsed) ? Math.max(0, Math.trunc(parsed)) : fallback;
}
export function actorAdversaryContext(actor) {
    const role = normalizeActorRole(actor?.system?.role ?? (actor?.hasPlayerOwner ? "pc" : "rival"));
    const minionGroup = normalizeMinionGroup({
        members: actor?.system?.minionGroup?.members ?? 1,
        memberWoundThreshold: actor?.system?.minionGroup?.memberWoundThreshold ?? 1,
        wounds: actor?.system?.wounds?.value ?? 0,
        casualties: actor?.system?.minionGroup?.casualties ?? 0,
        groupSkillIds: actor?.system?.minionGroup?.groupSkillIds ?? []
    });
    return {
        role, roleLabel:typeLabel(actor), flexibleRole:flexibleType(actor?.type)||(actor?.type==='character'&&role!=='pc'),
        rolePc: role === "pc",
        roleMinion: role === "minion",
        roleRival: role === "rival",
        roleNemesis: role === "nemesis",
        tracksStrain: tracksStrainNormally(role),
        strainConvertedToWounds: role === "minion" || role === "rival",
        minionGroup,
        minionGroupSkillRank: Math.max(0, minionGroup.remainingMembers - 1)
    };
}
export async function updateActorMinionGroupSkill(actor, skillId, enabled) {
    const current = Array.isArray(actor?.system?.minionGroup?.groupSkillIds)
        ? actor.system.minionGroup.groupSkillIds.map((id) => String(id))
        : [];
    const next = new Set(current);
    if (enabled)
        next.add(skillId);
    else
        next.delete(skillId);
    const values = [...next];
    await actor.update({ "system.minionGroup.groupSkillIds": values });
    return values;
}
export function actorEffectiveSkillRank(actor, skillId, storedRank = 0) {
    if (normalizeActorRole(actor?.system?.role) !== "minion")
        return n(storedRank);
    return minionSkillRank({
        members: actor?.system?.minionGroup?.members ?? 1,
        memberWoundThreshold: actor?.system?.minionGroup?.memberWoundThreshold ?? 1,
        wounds: actor?.system?.wounds?.value ?? 0,
        casualties: actor?.system?.minionGroup?.casualties ?? 0,
        groupSkillIds: actor?.system?.minionGroup?.groupSkillIds ?? []
    }, skillId);
}
/** Evaluate whether an Actor may voluntarily pay a strain cost without exceeding the relevant threshold. */
export function evaluateActorVoluntaryStrainCost(actor, amount = 0) {
    const cost = magicStrainAmount(actor,n(amount));
    const context = actorAdversaryContext(actor);
    const actorName = String(actor?.name ?? "Actor");
    if (cost <= 0) {
        return { allowed: true, cost, role: context.role, track: context.tracksStrain ? "strain" : "wounds", before: 0, after: 0, threshold: 0, convertedToWounds: false, reason: "" };
    }
    if (isWinded(actor)) {
        return {allowed:false,cost,role:context.role,track:context.tracksStrain?'strain':'wounds',reason:'Winded prevents voluntary strain costs until healed or suppressed.'};
    }
    if (context.roleMinion) {
        return {
            allowed: false,
            cost,
            role: context.role,
            track: "wounds",
            before: n(actor?.system?.wounds?.value),
            after: n(actor?.system?.wounds?.value) + cost,
            threshold: n(actor?.system?.wounds?.threshold),
            convertedToWounds: true,
            reason: "Minions cannot voluntarily suffer strain."
        };
    }
    if (context.tracksStrain) {
        const before = n(actor?.system?.strain?.value);
        const threshold = n(actor?.system?.strain?.threshold);
        const after = before + cost;
        if (threshold <= 0) {
            return { allowed: false, cost, role: context.role, track: "strain", before, after, threshold, convertedToWounds: false, reason: `${actorName} has no valid Strain Threshold.` };
        }
        if (after > threshold) {
            return {
                allowed: false,
                cost,
                role: context.role,
                track: "strain",
                before,
                after,
                threshold,
                convertedToWounds: false,
                reason: `${actorName} cannot voluntarily suffer ${cost} strain: ${before}/${threshold} would become ${after}/${threshold}, exceeding Strain Threshold.`
            };
        }
        return { allowed: true, cost, role: context.role, track: "strain", before, after, threshold, convertedToWounds: false, reason: "" };
    }
    const before = n(actor?.system?.wounds?.value);
    const threshold = n(actor?.system?.wounds?.threshold);
    const after = before + cost;
    if (threshold <= 0) {
        return { allowed: false, cost, role: context.role, track: "wounds", before, after, threshold, convertedToWounds: true, reason: `${actorName} has no valid Wound Threshold for routed strain costs.` };
    }
    if (after > threshold) {
        return {
            allowed: false,
            cost,
            role: context.role,
            track: "wounds",
            before,
            after,
            threshold,
            convertedToWounds: true,
            reason: `${actorName} cannot voluntarily pay ${cost} strain: this Rival routes strain to wounds and ${before}/${threshold} would become ${after}/${threshold}, exceeding Wound Threshold.`
        };
    }
    return { allowed: true, cost, role: context.role, track: "wounds", before, after, threshold, convertedToWounds: true, reason: "" };
}
export function assertActorCanVoluntarilySufferStrain(actor, amount = 0) {
    const evaluation = evaluateActorVoluntaryStrainCost(actor, amount);
    if (!evaluation.allowed)
        throw new Error(evaluation.reason || "Actor cannot voluntarily suffer this strain cost.");
    return evaluation;
}
/** Apply direct strain/wound effects outside combat with the same role-routing rules. */
export function prepareActorRoleDamage(actor, input) {
    const role = normalizeActorRole(actor?.system?.role);
    const immune = input.damage === true && damageImmune(actor?.system?.heroicAbility);
    const absorption=absorbTemporaryWounds(actor,immune?0:n(input.wounds));
    const routed = routeDamageForActorRole(role, absorption.remaining, immune ? 0 : magicStrainAmount(actor,n(input.strain)));
    const update = {...absorption.patch};
    if (role === "minion" && routed.wounds > 0) {
        const before = normalizeMinionGroup({
            members: actor?.system?.minionGroup?.members ?? 1,
            memberWoundThreshold: actor?.system?.minionGroup?.memberWoundThreshold ?? 1,
            wounds: actor?.system?.wounds?.value ?? 0,
            casualties: actor?.system?.minionGroup?.casualties ?? 0,
            groupSkillIds: actor?.system?.minionGroup?.groupSkillIds ?? []
        });
        const after = normalizeMinionGroup({
            ...before,
            wounds: before.wounds + routed.wounds
        });
        update["system.wounds.value"] = after.wounds;
        update["system.minionGroup.casualties"] = after.casualties;
    }
    else if (routed.wounds > 0) {
        update["system.wounds.value"] = n(actor?.system?.wounds?.value) + routed.wounds;
    }
    if (routed.strain > 0)
        update["system.strain.value"] = n(actor?.system?.strain?.value) + routed.strain;
    return { role, routed, update, temporaryWoundsAbsorbed:absorption.absorbed };
}
export async function applyActorRoleDamage(actor, input) {
    const { role, routed, update,temporaryWoundsAbsorbed } = prepareActorRoleDamage(actor, input);
    if (Object.keys(update).length)
        await actor.update(update);
    await rerenderRenderedCharacterSheet(actor);
    return { role, routed, update, temporaryWoundsAbsorbed };
}
//# sourceMappingURL=adversary-service.js.map