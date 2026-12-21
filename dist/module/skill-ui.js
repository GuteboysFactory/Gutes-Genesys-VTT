import { postRollChat } from "./tome-roll.js";
import { prepareSkillCheck } from "../domain/skills/index.js";
import { formatPool, resultToChatHtml } from "./dice-ui.js";
import { poolTraceToHtml } from "./pool-ui.js";
import { buildSynchronizedSkillStates, getActorSkillDefinitions } from "./skills-service.js";
import { minionSkillRank, normalizeMinionGroup } from "../domain/adversaries/index.js";
import { rollNarrativeWithPresentation } from "./dice-renderer-bridge.js";
import { applyMagicAbilityEffectsToPrepared } from "./magic-effect-rules-v1810.js";
import {protectedActor50} from './protected50.js';
let transientCharacteristicOverride = null;
function capitalize(value) {
    return value.length ? `${value[0].toUpperCase()}${value.slice(1)}` : value;
}
function actorRef(actor) {
    return String(actor?.uuid ?? actor?.id ?? actor?.name ?? "");
}
function getTransientCharacteristicOverride(actor, skillId) {
    const state = transientCharacteristicOverride;
    if (!state || state.skillId !== skillId)
        return undefined;
    const ref = actorRef(actor);
    if (state.actorRef && ref && state.actorRef !== ref)
        return undefined;
    return state.characteristicId;
}
export async function withActorCheckCharacteristicOverride(actor, skillId, characteristicId, callback) {
    if (!actor || !characteristicId)
        return callback();
    const previous = transientCharacteristicOverride;
    transientCharacteristicOverride = {
        actorRef: actorRef(actor),
        skillId,
        characteristicId: String(characteristicId)
    };
    try {
        return await callback();
    }
    finally {
        transientCharacteristicOverride = previous;
    }
}
export function findSkillState(actor, skillId) {
    return buildSynchronizedSkillStates(actor).find((entry) => entry?.id === skillId);
}
export function buildSkillSheetRows(actor) {
    const states = buildSynchronizedSkillStates(actor);
    const indexById = new Map(states.map((state, index) => [state.id, index]));
    const definitions = getActorSkillDefinitions(actor);
    const groups = { general: [], combat: [], knowledge: [], magic: [] };
    for (const definition of definitions) {
        const index = indexById.get(definition.id);
        if (typeof index !== "number")
            continue;
        const state = states[index];
        const characteristicId = state.characteristicOverride || definition.characteristic;
        const isMinion = actor?.system?.role === "minion";
        const minionState = isMinion ? normalizeMinionGroup({
            members: actor?.system?.minionGroup?.members ?? 1,
            memberWoundThreshold: actor?.system?.minionGroup?.memberWoundThreshold ?? 1,
            wounds: actor?.system?.wounds?.value ?? 0,
            casualties: actor?.system?.minionGroup?.casualties ?? 0,
            groupSkillIds: actor?.system?.minionGroup?.groupSkillIds ?? []
        }) : null;
        const groupSkill = Boolean(minionState?.groupSkillIds.includes(definition.id));
        const rank = isMinion && minionState
            ? minionSkillRank(minionState, definition.id)
            : Number(state.rank ?? 0);
        groups[definition.category].push({
            ...definition,
            index,
            rank,
            career: Boolean(state.career),
            characteristicId,
            characteristicLabel: capitalize(characteristicId),
            sourceId: state.sourceId || definition.provenance.sourceId,
            isMinion,
            groupSkill,
            minionMembers: minionState?.remainingMembers ?? 0
        });
    }
    return groups;
}
export function prepareActorSkillCheck(actor, skillId, difficulty = 2, rankOverride, characteristicOverrideId) {
    if(protectedActor50(actor))throw Error('Protected NPC skill checks require an approved private runtime. Use the GM reference.');
    const definition = getActorSkillDefinitions(actor).find((entry) => entry.id === skillId);
    if (!definition)
        throw new Error(`Unknown active skill '${skillId}' for actor profile.`);
    const state = findSkillState(actor, skillId);
    if (!state)
        throw new Error(`Actor '${actor?.name ?? "Unknown"}' has no persistent state for skill '${skillId}'.`);
    const isMinion = actor?.system?.role === "minion";
    let effectiveRank = rankOverride === undefined ? Number(state.rank ?? 0) : Number(rankOverride ?? 0);
    if (isMinion) {
        const group = normalizeMinionGroup({
            members: actor?.system?.minionGroup?.members ?? 1,
            memberWoundThreshold: actor?.system?.minionGroup?.memberWoundThreshold ?? 1,
            wounds: actor?.system?.wounds?.value ?? 0,
            casualties: actor?.system?.minionGroup?.casualties ?? 0,
            groupSkillIds: actor?.system?.minionGroup?.groupSkillIds ?? []
        });
        effectiveRank = minionSkillRank(group, skillId);
    }
    const transientOverride = getTransientCharacteristicOverride(actor, skillId);
    const effectiveCharacteristicOverride = characteristicOverrideId || transientOverride || state.characteristicOverride || undefined;
    const effectiveState = {
        ...state,
        rank: effectiveRank,
        ...(effectiveCharacteristicOverride ? { characteristicOverride: effectiveCharacteristicOverride } : {})
    };
    const prepared = prepareSkillCheck({
        definition,
        state: effectiveState,
        characteristics: Object.fromEntries(Object.entries(actor.system.characteristics).map(([id,value])=>[id,globalThis.game?.genesysCriticalLifecycle?.effectiveCharacteristic?.(actor,id,value)??value])),
        difficulty
    });
    return applyMagicAbilityEffectsToPrepared(prepared, actor);
}
export async function rollPreparedSkillCheckToChat(prepared, speakerAlias, actorId = "") {
    const { result } = await rollNarrativeWithPresentation(prepared.construction.pool, {
        sourceType: "skill-check",
        sourceId: prepared.skillId,
        sourceLabel: prepared.skillLabel,
        speakerAlias,
        actorName: speakerAlias,
        actorId,
        metadata: { difficulty: prepared.difficulty, characteristicId: prepared.characteristicId }
    });
    const content=resultToChatHtml(result,{actorId,alias:speakerAlias,title:prepared.skillLabel,
        subtitle:`${capitalize(prepared.characteristicId)} ${prepared.characteristicValue} · Rank ${prepared.skillRank}`,
        trace:prepared.construction.trace,poolInfo:'Difficulty '+Number(prepared.difficulty??0)});
    const data = { content };
    if (speakerAlias)
        data.speaker = { alias: speakerAlias };
    await postRollChat(data, result, false, {actorId,title:prepared.skillLabel});
    return { prepared, result };
}
//# sourceMappingURL=skill-ui.js.map
