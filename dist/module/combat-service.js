import {absorbTemporaryWounds,absorbPendingWounds,temporaryWoundSummary} from './item-runtime-v2052.js';
import {itemCheckModifiers,selectedAmmunition,applyItemAttackBonuses,applyAmmunitionBonus,withItemUseLock,spendAttackAmmunition} from './item-mechanics-v2052.js';
import {damageTypeFromProfile,npcRecoverySuppressionPatch} from './npc-ability-rules-v2052.js';
import {directDamageAdjustment} from './magic-mechanics-v2051.js';
import {setPendingGrossDamage} from '../domain/combat/index.js';
import {profile47,immune47,attack47} from './rules47.js';
import {grant50,rememberStrike50,reservedSword50} from './artifact50.js';
import {protectedStats50,protectedActor50} from './protected50.js';
import {record45,begin45,pilot45} from './receipt45.js';
import {isGenesysActor} from '../domain/adversaries/actor-types.js';
import {label27,presentation,privateActor,localLabel} from './privacy27.js';
import {shifted} from './talents26.js';
import {rank as rank26} from './talents26.js';
import {armorDelta,ready} from './equipment-state.js';
import { postRollChat } from "./tome-roll.js";
import { resolveAttackMode } from '../domain/combat/index.js';
import {isWinded} from '../domain/criticals/strain-restriction.js';
import { damageImmune, incomingDifficulty, signatureWeaponData } from '../domain/heroic/primary-effects.js';
import { heroicWeaponDamageBonus, heroicSoakBonus } from "../domain/heroic/combat-effects.js";
import { rollNarrativePool } from "../domain/dice/index.js";
import { applyReactionToPendingCombat, buildCombatCommitPlan, createPendingCombatResolution, finalizePendingCombatResolution, prepareCombatWeaponAttack, resolveDamageCharacteristic } from "../domain/combat/index.js";
import { getEligibleReactions } from "../domain/reactions/index.js";
import { normalizeWeaponRuleData } from "../domain/items/index.js";
import { formatPool, resultToChatHtml } from "./dice-ui.js";
import { poolTraceToHtml } from "./pool-ui.js";
import { prepareActorSkillCheck } from "./skill-ui.js";
import { buildActorReactionTags, collectActorReactions, promptReactionChoice } from "./reaction-service.js";
import { getActorConditionCheckModifiers } from "./condition-service.js";
import { inflictCriticalInjury, promptCriticalSecondaryResolution } from "./critical-service.js";
import { getRenderedActorResourceDebug, getRenderedActorFieldValue, rerenderRenderedCharacterSheet } from "./live-sheet-state.js";
import { consumeAttackAction, consumeSceneEncounterAction } from "./initiative-service.js";
import { normalizeActorRole, normalizeMinionGroup, suffersAutomaticThresholdCritical } from "../domain/adversaries/index.js";
import { createCombatNarrativeSpendState } from "./narrative-spend-service.js";
import { consumeNarrativeDiceForActor } from "./narrative-dice-transfer-v1818.js";
import {getMagicBarrierDefense} from './magic-effect-rules-v1810.js';
import { currentTargetTokens, worldTargetAllowed, sceneTargetAllowed } from './target-visibility-v2052.js';

const scheduledSecondaryPrompts = new Set();
export function scheduleCriticalSecondaryPrompt(actor, criticalId) {
    const key = `${actor?.id ?? "actor"}:${criticalId}`;
    if (scheduledSecondaryPrompts.has(key))
        return;
    scheduledSecondaryPrompts.add(key);
    globalThis.setTimeout(() => {
        void promptCriticalSecondaryResolution(actor, criticalId)
            .catch((error) => {
            console.error("genesys-vtt | Critical secondary resolution prompt failed", { actor: actor?.name, criticalId, error });
            ui?.notifications?.warn?.(`Critical secondary effect pending on ${actor?.name ?? "target"}. Use Resolve Effect on the Critical Injury.`);
        })
            .finally(() => scheduledSecondaryPrompts.delete(key));
    }, 0);
}
function escapeHtml(value) {
    return String(value ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");
}
function capitalize(value) {
    const text = String(value ?? "");
    return text.length ? `${text[0].toUpperCase()}${text.slice(1)}` : text;
}
function n(value) {
    const x = Number(value ?? 0);
    return Number.isFinite(x) ? Math.max(0, Math.trunc(x)) : 0;
}
export async function flushRenderedDocumentSheet(document) {
    const sheet = document?.sheet;
    if (!sheet?.rendered || typeof sheet.submit !== "function")
        return false;
    await sheet.submit();
    return true;
}
function isSyntheticTokenActor(actor) {
    const uuid = String(actor?.uuid ?? "");
    return Boolean(actor?.isToken) || (uuid.startsWith("Scene.") && uuid.includes(".Token."));
}
function reacquireActor(actor) {
    if (isSyntheticTokenActor(actor))
        return actor;
    const id = actor?.id;
    return id ? (game?.actors?.get?.(id) ?? actor) : actor;
}
function reacquireEmbeddedItem(actor, item) {
    const id = item?.id;
    return id ? (actor?.items?.get?.(id) ?? item) : item;
}
function liveNumber(actor, path, fallback) {
    const visible = getRenderedActorFieldValue(actor, path);
    return n(visible === undefined ? fallback : visible);
}
export function actorCombatSnapshot(actor) {
    const role = normalizeActorRole(actor?.system?.role ?? (actor?.hasPlayerOwner ? "pc" : "rival"));
    const woundsValue = liveNumber(actor, "system.wounds.value", actor?.system?.wounds?.value);
    const minionGroup = role === "minion" ? {
        members: liveNumber(actor, "system.minionGroup.members", actor?.system?.minionGroup?.members ?? 1),
        memberWoundThreshold: liveNumber(actor, "system.minionGroup.memberWoundThreshold", actor?.system?.minionGroup?.memberWoundThreshold ?? 1),
        casualties: liveNumber(actor, "system.minionGroup.casualties", actor?.system?.minionGroup?.casualties ?? 0),
        groupSkillIds: Array.isArray(actor?.system?.minionGroup?.groupSkillIds) ? [...actor.system.minionGroup.groupSkillIds] : []
    } : undefined;
    const minionState = minionGroup ? normalizeMinionGroup({ ...minionGroup, wounds: woundsValue }) : null;
    return {
        role,
        ...(minionGroup ? { minionGroup } : {}),
        reinforced: [...(actor.items??[])].some(i=>i.type==="armor"&&ready(i,actor)&&i.system.qualities?.some(q=>q.id==="reinforced")),
        heroicDifficulty: incomingDifficulty(actor?.system?.heroicAbility),
        soak: Math.max(0,liveNumber(actor, "system.soak", actor?.system?.soak) + armorDelta(actor) + (game.genesysCriticalLifecycle?.effectiveCharacteristic?.(actor,"brawn",n(actor?.system?.characteristics?.brawn))??n(actor?.system?.characteristics?.brawn))-n(actor?.system?.characteristics?.brawn)) + heroicSoakBonus(actor?.system?.heroicAbility),
        temporaryWounds:temporaryWoundSummary(actor,globalThis.canvas?.scene).total,
        woundsValue,
        woundsThreshold: minionState?.groupWoundThreshold ?? liveNumber(actor, "system.wounds.threshold", actor?.system?.wounds?.threshold),
        strainValue: liveNumber(actor, "system.strain.value", actor?.system?.strain?.value),
        strainThreshold: liveNumber(actor, "system.strain.threshold", actor?.system?.strain?.threshold),
        meleeDefense: game.genesysPhysicalRules?.actorDefense?.(actor,"melee",liveNumber(actor,"system.defense.melee",actor?.system?.defense?.melee)).value??Math.min(4,Math.max(getMagicBarrierDefense(actor),liveNumber(actor,"system.defense.melee",actor?.system?.defense?.melee))),
        rangedDefense: game.genesysPhysicalRules?.actorDefense?.(actor,"ranged",liveNumber(actor,"system.defense.ranged",actor?.system?.defense?.ranged)).value??Math.min(4,Math.max(getMagicBarrierDefense(actor),liveNumber(actor,"system.defense.ranged",actor?.system?.defense?.ranged))),
        silhouette: liveNumber(actor, "system.silhouette", actor?.system?.silhouette ?? 1),
        adversaryRank: liveNumber(actor, "system.adversaryRank", actor?.system?.adversaryRank ?? 0)
    };
}
export function combatLiveStateDebug(actor) {
    return getRenderedActorResourceDebug(actor);
}
function currentSceneTokens() {
    return currentTargetTokens();
}
function tokenId(token) {
    return String(token?.id ?? token?.document?.id ?? "");
}
function actorIdentity(actor) {
    return String(actor?.uuid ?? (actor?.id ? `Actor.${actor.id}` : ""));
}
export function resolveCombatTargetReference(reference) {
    const ref = String(reference ?? "");
    if (ref.startsWith("token:")) {
        const id = ref.slice(6);
        const token = currentSceneTokens().find((entry) => tokenId(entry) === id);
        return sceneTargetAllowed(token) ? token.actor : null;
    }
    const actor = game?.actors?.get?.(ref.startsWith("actor:") ? ref.slice(6) : ref);
    return worldTargetAllowed(actor) ? actor : null;
}
export function listCombatTargets(attacker) {
    const attackerIdentity = actorIdentity(attacker);
    const attackerIsToken = isSyntheticTokenActor(attacker);
    const tokens = currentSceneTokens();
    const representedBaseActorIds = new Set();
    const tokenTargets = [];
    for (const token of tokens) {
        const actor = token?.actor;
        const id = tokenId(token);
        if (!id || !sceneTargetAllowed(token))
            continue;
        const baseActorId = String(token?.document?.actorId ?? actor?.id ?? "");
        if (baseActorId)
            representedBaseActorIds.add(baseActorId);
        if (attackerIsToken) {
            if (actorIdentity(actor) === attackerIdentity)
                continue;
        }
        else if (baseActorId && baseActorId === String(attacker?.id ?? "")) {
            continue;
        }
        tokenTargets.push({
            id: `token:${id}`,
            name: `${!game.user?.isGM&&privateActor(actor)&&localLabel(actor)!==actor.name?localLabel(actor):token?.name ?? localLabel(actor) ?? "Unnamed Token"} [Token]`,
            kind: "token",
            tokenId: id,
            actorId: baseActorId,
            actorUuid: actor?.uuid ?? null
        });
    }
    const actors = Array.from(game?.actors?.contents ?? game?.actors?.values?.() ?? []);
    const actorTargets = actors
        .filter((actor) => worldTargetAllowed(actor))
        .filter((actor) => actorIdentity(actor) !== attackerIdentity)
        .filter((actor) => !representedBaseActorIds.has(String(actor?.id ?? "")))
        .map((actor) => ({
        id: `actor:${actor.id}`,
        name: `${localLabel(actor)} [Actor]`,
        kind: "actor",
        actorId: actor.id,
        actorUuid: actor?.uuid ?? null
    }));
    return [...tokenTargets, ...actorTargets];
}

const combatTargetSelects = new Map();
function refreshCombatTargetSelect(select, attacker) {
    const rows = listCombatTargets(attacker);
    const options = [{ id: '', name: select.options[0]?.textContent || 'Select target' }, ...rows];
    if (options.length === select.options.length && options.every((row, i) => select.options[i].value === row.id && select.options[i].textContent === row.name)) return;
    const previous = select.value;
    select.replaceChildren(...options.map(row => {
        const option = document.createElement('option');
        option.value = row.id; option.textContent = row.name;
        return option;
    }));
    select.value = rows.some(row => row.id === previous) ? previous : '';
}
export function bindCombatTargetSelectors(root, attacker) {
    for (const select of root?.querySelectorAll?.('[data-combat-target]') ?? []) {
        if (!combatTargetSelects.has(select)) {
            for (const event of ['focus', 'pointerdown']) select.addEventListener(event, () => refreshCombatTargetSelect(select, combatTargetSelects.get(select)));
        }
        combatTargetSelects.set(select, attacker);
        refreshCombatTargetSelect(select, attacker);
    }
}
let targetRefreshPending = false;
function refreshOpenCombatTargets() {
    if (targetRefreshPending) return;
    targetRefreshPending = true;
    queueMicrotask(() => {
        targetRefreshPending = false;
        for (const [select, attacker] of combatTargetSelects) {
            if (!select.isConnected) combatTargetSelects.delete(select);
            else refreshCombatTargetSelect(select, attacker);
        }
    });
}
Hooks.once('ready', () => {
    for (const hook of ['updateActor', 'createActor', 'deleteActor', 'updateToken', 'createToken', 'deleteToken', 'canvasReady', 'canvasTearDown', 'sightRefresh', 'genesysPresentationChanged']) Hooks.on(hook, refreshOpenCombatTargets);
});
export function prepareActorCombatAttack(attacker, item, target, targetRange, checkOptions = {}) {
    const privateStats=protectedStats50(attacker,item,target);
    if(privateStats&&(checkOptions.rankOverride!==undefined||checkOptions.characteristicOverrideId||checkOptions.secondaryItemId||checkOptions.attackCost?.frenzy))throw Error('Protected profile: unreviewed talent or secondary attack is not available.');
    if(item?.type==='weapon'&&!ready(item,attacker))throw Error('Equip this weapon first.');
    const rune=item?.getFlag?.('genesys-vtt','runeWeapon');
    if(rune){
        const scene=game.scenes?.get(rune.sceneId),state=game.genesysVtt.initiative.sceneState(scene);
        const key=`${scene.id}:${scene.getFlag('genesys-vtt','ruleEncounterId')??''}:${state.round}:${state.turnNumber}:${state.activeActivationId}:${state.activeActorRef}`;
        if(state.status!=='active'||key!==rune.turn||!attacker.items.get(rune.sourceItemId))throw Error('This rune weapon activation expired. Activate the shard again.');
    }
    if (!item || item.type !== "weapon")
        throw new Error("A weapon Item is required.");
    if (!target || !isGenesysActor(target))
        throw new Error("A character target Actor is required.");
    const heroicConfig=attacker.getFlag?.('genesys-vtt','heroicPrimaryConfig');
    const weapon = normalizeWeaponRuleData(reservedSword50(item)||privateStats?item.system:signatureWeaponData(attacker.system?.heroicAbility,heroicConfig,item,attacker.items?.get(heroicConfig?.attachmentId)));
    if(privateStats&&checkOptions.ammoId)throw Error('Ammunition is not part of this private profile.');
    const ammunition=selectedAmmunition(attacker,item,target,checkOptions.ammoId);
    const itemModifiers=privateStats?[]:itemCheckModifiers(attacker,weapon.skillId,'attack',{weaponId:item.id});
    const additions26=[];
    if(shifted(attacker)){
     if(resolveAttackMode(weapon)==='ranged')throw Error('Shapeshifter · Cannot use ranged weapons.');
     if(item.id==='unarmed'||!item.id&&item.name==='Unarmed'){weapon.damage++;weapon.critical=3}
    }
    const boost26=(label,boost)=>additions26.push({id:label,label,priority:10,pool:{add:{boost}}});
    const tags=[...(target.system?.tags??[]),...(target.system?.profile?.tags??[])];
    if(rank26(attacker,'Wraithbane')&&(tags.includes('undead')||checkOptions.undead26)&&weapon.critical>1)weapon.critical--;
    if(rank26(attacker,'Tavern Brawler')&&(weapon.skillId==='brawl'||item.system?.improvised===true||checkOptions.improvised26))boost26('Tavern Brawler',1);
    if(rank26(attacker,'Death Rage')&&resolveAttackMode(weapon)==='melee')weapon.damage+=2*(attacker.system.criticalInjuries??[]).filter(i=>i.active!==false&&!i.healed&&!i.healedAt).length;
    if(rank26(attacker,'Shockwave')&&weapon.skillId==='melee-heavy'){
     const n=attacker.system.skills.find(s=>s.id==='melee-heavy')?.rank||0;
     if(n&&!weapon.qualities.some(q=>q.id==='blast'))weapon.qualities.push({id:'blast',rank:n});
    }
    if(checkOptions.poison26&&rank26(attacker,'Venom Soaked Blade')&&weapon.skillId==='melee-light'&&!weapon.qualities.some(q=>q.id==='burn'))weapon.qualities.push({id:'burn',rank:2});
    if(rank26(attacker,'Quick Strike')&&globalThis.canvas?.scene){
     const state=game.genesysVtt?.initiative?.sceneState?.(canvas.scene);
     const entry=state?.entries?.find(e=>[target.uuid,target.id,target.token?.uuid].filter(Boolean).includes(e.actorRef));
     if(entry&&state.status==='active'&&state.round===1&&!state.actedActorRefs.includes(entry.actorRef)&&entry.actorRef!==state.activeActorRef)boost26('Quick Strike',rank26(attacker,'Quick Strike'));
    }
    const conditional=item.getFlag?.('genesys-vtt','conditionalQualities');
    if(conditional?.length){
        if(!conditional.some(q=>q.variant===checkOptions.sourceVariant))throw Error('Choose the source elemental variant for this attack.');
        weapon.qualities.push(...conditional.filter(q=>q.variant===checkOptions.sourceVariant).map(({id,rank})=>({id,rank})));
    }
    const characteristicIds = ["brawn", "agility", "intellect", "cunning", "willpower", "presence"];
    const liveCharacteristics = { ...(attacker?.system?.characteristics ?? {}) };
    for (const id of characteristicIds) {
        const visible = getRenderedActorFieldValue(attacker, `system.characteristics.${id}`);
        if (visible !== undefined)
            liveCharacteristics[id] = n(visible);
    }
    const liveAttacker = { ...attacker, system: { ...(attacker?.system ?? {}), characteristics: liveCharacteristics } };
    if(reservedSword50(item))weapon.qualities=weapon.qualities.filter(q=>q.id!=='burn');
    const skill = privateStats?{skillId:weapon.skillId,skillLabel:weapon.skillId,characteristicId:privateStats.characteristicId,characteristicValue:privateStats.characteristicValue,skillRank:privateStats.skillRank}:prepareActorSkillCheck(liveAttacker, weapon.skillId, 0, checkOptions.rankOverride, checkOptions.characteristicOverrideId);
    const damageCharacteristicId = resolveDamageCharacteristic(weapon);
    const damageCharacteristicValue = damageCharacteristicId ? (privateStats?privateStats[damageCharacteristicId]??0:game.genesysCriticalLifecycle?.effectiveCharacteristic?.(attacker,damageCharacteristicId,n(liveCharacteristics?.[damageCharacteristicId]))??n(liveCharacteristics?.[damageCharacteristicId])) : 0;
    const prone=actor=>(actor?.system?.conditions??[]).some(c=>c.active!==false&&c.conditionId==='prone');
    const proneMods=[];
    if(prone(attacker)&&resolveAttackMode(weapon)==='melee')proneMods.push({id:'prone:attacker',priority:20,pool:{add:{setback:1}}});
    if(prone(target))proneMods.push({id:'prone:target',priority:20,pool:{add:resolveAttackMode(weapon)==='melee'?{boost:1}:{setback:1}}});
    let secondary;
    if(checkOptions.secondaryItemId){
        const second=attacker.items.get(checkOptions.secondaryItemId);
        if(!ready(second,attacker)||second.id===item.id||second.type!=='weapon'||checkOptions.oneHandedConfirmed!==true)throw Error('Choose two distinct one-handed weapons and confirm they can both be wielded.');
        const secondWeapon=normalizeWeaponRuleData(second.system),secondSkill=prepareActorSkillCheck(liveAttacker,secondWeapon.skillId,0,undefined,checkOptions.secondaryCharacteristicOverrideId);
        if(reservedSword50(second))secondWeapon.qualities=secondWeapon.qualities.filter(q=>q.id!=='burn');
        applyItemAttackBonuses(attacker,second,target,secondWeapon);
        const damageId=resolveDamageCharacteristic(secondWeapon);
        game.genesysQualityEffects?.itemDamageModifiers?.(attacker,second);
        secondary={weapon:secondWeapon,actor:{characteristic:secondSkill.characteristicValue,skillRank:secondSkill.skillRank,damageCharacteristicValue:damageId?(game.genesysCriticalLifecycle?.effectiveCharacteristic?.(attacker,damageId,n(liveCharacteristics[damageId]))??n(liveCharacteristics[damageId])):0,brawn:game.genesysCriticalLifecycle?.effectiveCharacteristic?.(attacker,"brawn",n(liveCharacteristics.brawn))??n(liveCharacteristics.brawn),agility:game.genesysCriticalLifecycle?.effectiveCharacteristic?.(attacker,"agility",n(liveCharacteristics.agility))??n(liveCharacteristics.agility)}};
    }
    if(!privateStats)itemModifiers.push(...applyItemAttackBonuses(attacker,item,target,weapon));
    const regularAmmoWeapon=ammunition?structuredClone(weapon):null;
    itemModifiers.push(...applyAmmunitionBonus(weapon,ammunition));
    const prepared = prepareCombatWeaponAttack({
        secondary,
        weaponName: item.name ?? "Weapon",
        weapon,
        actor: {
            characteristic: skill.characteristicValue,
            skillRank: skill.skillRank,
            damageCharacteristicValue,
            brawn:privateStats?.brawn??(game.genesysCriticalLifecycle?.effectiveCharacteristic?.(attacker,"brawn",n(liveCharacteristics.brawn))??n(liveCharacteristics.brawn)),
            agility:privateStats?.agility??(game.genesysCriticalLifecycle?.effectiveCharacteristic?.(attacker,"agility",n(liveCharacteristics.agility))??n(liveCharacteristics.agility)),
            silhouette: privateStats?.silhouette??n(getRenderedActorFieldValue(attacker, "system.silhouette") ?? attacker?.system?.silhouette ?? 1),
            label: skill.skillLabel
        },
        target: actorCombatSnapshot(target),
        targetRange,
        modifiers: [...itemModifiers,...additions26,...(checkOptions.rollModifiers??[]), ...(game.genesysQualityEffects?.itemDamageModifiers?.(attacker,item)??[]), ...proneMods, ...getActorConditionCheckModifiers(attacker, skill), ...(game.genesysMounts?.mountedModifiers?.(attacker,{target,attackMode:resolveAttackMode(weapon)})??[])],
        contextTags: [weapon.equipped ? "equipped" : "unequipped", `target:${target.id}`]
    });
    return {
        ...prepared,
        ammunition,regularAmmoWeapon,itemModifierLabels:itemModifiers.map(m=>m.label),weaponId:item.id,profile47:profile47(attacker,item),second47:secondary?profile47(attacker,attacker.items.get(checkOptions.secondaryItemId)):null,
        heroicDamageBonus: privateStats?0:heroicWeaponDamageBonus(attacker?.system?.heroicAbility),
        archetypeDamageBonus: !privateStats&&prepared.attackMode==='melee'?(game.genesysArchetypes?.archetypeMeleeBonus?.(attacker)??0):0,
        checkContext: {
            skillId: skill.skillId,
            skillLabel: skill.skillLabel,
            characteristicId: skill.characteristicId,
            characteristicValue: skill.characteristicValue,
            appliedRuleLabel: String(checkOptions.appliedRuleLabel ?? ""),
            sourceId: String(checkOptions.sourceId ?? ""),
            ruleId: String(checkOptions.ruleId ?? "")
        },
        damageContext: {
            characteristicId: damageCharacteristicId,
            characteristicValue: damageCharacteristicValue
        }
    };
}
export function buildCombatReactionContext(prepared, pending, target, timing) {
    return {
        timing,
        tags: buildActorReactionTags(target, [
            "combat",
            `attack:${prepared.attackMode}`,
            pending.hit ? "hit" : "miss",
            `damage-track:${pending.damageTrack}`,
            `target-range:${prepared.targetRange}`
        ]),
        data: {
            attackMode: prepared.attackMode,
            targetRange: prepared.targetRange,
            incomingDamage: pending.originalDamage,
            damageBeforeSoak: pending.damageBeforeSoak,
            damageAfterSoak: pending.damageAfterSoak,
            soak: pending.soak,
            effectiveSoak: pending.effectiveSoak
        }
    };
}
export async function resolveCombatReactionWindow(prepared, pending, target, timing) {
    let current = pending;
    while (true) {
        const context = buildCombatReactionContext(prepared, current, target, timing);
        const all = collectActorReactions(target, context);
        const used = current.appliedReactions.map((reaction) => reaction.id);
        const eligible = getEligibleReactions(all, context, used);
        if (!eligible.length)
            return current;
        const choice = await promptReactionChoice(target, context, eligible, {
            attacker:prepared.attackerDisplay,gmReaction44:prepared.gmReaction44,
            incomingDamage: timing==='pre-soak'?current.damageBeforeSoak:current.damageAfterSoak,
            damageAfterReactions: current.damageBeforeSoak
        });
        if (!choice)
            return current;
        const reaction = eligible.find((entry) => entry.id === choice);
        if (!reaction)
            return current;
        if(isWinded(target)&&reaction.cost?.strain)throw Error('Winded now blocks this reaction. Review the pending attack without this reaction; do not reroll.');
        current = applyReactionToPendingCombat(current, reaction);
    }
}
export async function commitPendingCombatResolutionToActor(target, prepared, pending, attackerUuid, receipt36) {
    target = reacquireActor(target);
    if(protectedActor50(target))throw Error('Protected target resources require private commit integration.');
    if(isWinded(target)&&pending.appliedReactions.some(r=>r.cost?.strain))throw Error('Winded blocks the selected strain reaction. Review the pending attack without this reaction; do not reroll.');
    const live = actorCombatSnapshot(target);
    const commitPrepared = {
        ...prepared,
        target: {
            ...prepared.target,
            woundsValue: live.woundsValue,
            woundsThreshold: live.woundsThreshold,
            strainValue: live.strainValue,
            strainThreshold: live.strainThreshold
        }
    };
    if (damageImmune(target?.system?.heroicAbility)||prepared.profile47?.fire&&immune47(target)) {
        pending.originalDamage = 0;
        pending.damageAfterSoak = 0;
        pending.damageBeforeSoak = 0;
    }
    if (!(target?.isOwner !== false || game?.user?.isGM))
        return { plan:buildCombatCommitPlan(commitPrepared,pending), applied: false };
    const absorption=absorbPendingWounds(target,pending);
    const damagePending=absorption.pending;
    const plan = buildCombatCommitPlan(commitPrepared, damagePending);
    const update = {...absorption.patch};
    if(damagePending.hit&&damagePending.damageAfterSoak>0&&damagePending.damageTrack!=="strain"&&plan.wounds)Object.assign(update,npcRecoverySuppressionPatch(target,damageTypeFromProfile(prepared.profile47),Math.min(damagePending.damageAfterSoak,plan.wounds.after-plan.wounds.before)));
    if(receipt36){
        if(!game.user?.isGM||game.user.id!==game.users.activeGM?.id||!/^[a-zA-Z0-9_-]+$/.test(receipt36)||target.getFlag?.('genesys-vtt','damageReceipts36')?.[receipt36])throw Error('Damage already applied or GM changed.');
        update['flags.genesys-vtt.damageReceipts36.'+receipt36]=true;
    }
    if (plan.wounds)
        update["system.wounds.value"] = plan.wounds.after;
    if (plan.minionGroup)
        update["system.minionGroup.casualties"] = plan.minionGroup.casualtiesAfter;
    if (plan.strain)
        update["system.strain.value"] = plan.strain.after;
    if (Object.keys(update).length)
        await target.update(update);
    if(absorption.absorbed)Object.assign(pending,damagePending);
    let automaticCritical = null;
    if (plan.wounds && suffersAutomaticThresholdCritical(plan.targetRole) && plan.wounds.before <= plan.wounds.threshold && plan.wounds.after > plan.wounds.threshold) {
        const viciousRank = prepared.preparedWeaponAttack.weapon.qualities.find((quality) => quality.id === "vicious")?.rank ?? 0;
        if(prepared.card39)prepared.threshold39=true;
        else automaticCritical = await inflictCriticalInjury(target, { ...attack47(prepared.profile47,pending.baseDamage),viciousRank, attackerUuid,hidden37:prepared.hidden37 }, "core:wound-threshold");
    }
    await game.genesysCriticalLifecycle?.reconcileBleeding?.(target);
    await rerenderRenderedCharacterSheet(target);
    return { plan, applied: true, automaticCritical };
}
export async function applyCombatResolutionToActor(target, resolution) {
    if (damageImmune(target?.system?.heroicAbility) || !resolution.hit || resolution.damageAfterSoak <= 0)
        return null;
    const track = resolution.damageTrack === "strain" ? "strain" : "wounds";
    const before = n(target?.system?.[track]?.value);
    const threshold = n(target?.system?.[track]?.threshold);
    const maxTrack = threshold > 0 ? threshold * 2 : before + resolution.damageAfterSoak;
    const absorption=track==='wounds'?absorbTemporaryWounds(target,resolution.damageAfterSoak):{remaining:resolution.damageAfterSoak,absorbed:0,patch:{}};
    const after = Math.min(maxTrack, before + absorption.remaining);
    await target.update({ ...absorption.patch,[`system.${track}.value`]: after });
    return { before, damage: absorption.remaining, temporaryWoundsAbsorbed:absorption.absorbed, after, threshold, incapacitated: after > threshold, maxTrack };
}
function reactionLines(pending) {
    if (!pending.appliedReactions.length)
        return "";
    return pending.appliedReactions.map((reaction) => {
        const reduction = reaction.effect.type === "reduce-damage" || reaction.effect.type === "reduce-post-soak-damage" ? n(reaction.effect.amount) : 0;
        const cost = reaction.cost.strain ? ` · Cost ${reaction.cost.strain} Strain` : "";
        return `<strong>${escapeHtml(reaction.label.toUpperCase())}:</strong> ${reduction ? `-${reduction} Damage` : reaction.effect.type}${cost}<br />`;
    }).join("");
}
export async function rollActorCombatAttackToChat(attacker, item, target, targetRange, checkOptions = {}) {
    await flushRenderedDocumentSheet(item);
    attacker = reacquireActor(attacker);
    target = reacquireActor(target);
    item = reacquireEmbeddedItem(attacker, item);
    if(!game.user.isGM&&attacker.system.role==='pc'&&target!==attacker){
        if(!attacker.isOwner||!ready(item,attacker))throw Error('Check owner and weapon.');
        checkOptions.verifyPool?.(prepareActorCombatAttack(attacker,item,target,targetRange,checkOptions),attacker);
        const {request37}=await import('./combat37.js');
        return request37(attacker,item,target,targetRange,checkOptions);
    }
    return withItemUseLock(attacker,checkOptions.ammoId,()=>rollActorCombatAttackLocal(attacker,item,target,targetRange,checkOptions));
}
async function rollActorCombatAttackLocal(attacker,item,target,targetRange,checkOptions){
    const prepared = prepareActorCombatAttack(attacker, item, target, targetRange, checkOptions);
    const artifactStart=grant50(attacker,item);
    prepared.hidden37=!checkOptions.controller37&&(['details','secret'].includes(checkOptions.visibility32)||['gmroll','blindroll','selfroll'].includes(game.settings.get('core','rollMode')));
    prepared.gmReaction44=!!checkOptions.vault44&&prepared.hidden37;
    prepared.attackerDisplay=(privateActor(attacker)&&label27(attacker)!==attacker.name||prepared.hidden37)?{name:"Unknown figure",img:null,protected27:true}:{name:attacker.name,img:attacker.img};
    if(checkOptions.vault44)prepared.attackerDisplay.protected27=true;
    if(checkOptions.verifyPool)checkOptions.verifyPool(prepared,attacker);
    const qa=checkOptions.vault44;
    qa?.mark?.('Reserve roll');
    if(qa){qa.valid(true);await record45(qa.commandId,'action-start');qa.valid(true)}
    qa?.mark?.('Spend action');
    if(checkOptions.pay37)await checkOptions.pay37(checkOptions.attackCost);
    else if(checkOptions.attackCost)await consumeAttackAction(attacker,checkOptions.attackCost);
    else await consumeSceneEncounterAction(attacker);
    qa?.mark?.('Record action');
    if(qa){await record45(qa.commandId,'action-paid');qa.valid(false)}
    qa?.mark?.('Prepare narrative dice');
    const primaryUi=await import('./heroic-primary-ui.js');
    const primaryPool=await primaryUi.preparePrimaryPool(attacker,prepared.preparedWeaponAttack.check.construction.pool);
    qa?.valid(false);
    const transfer = await consumeNarrativeDiceForActor(attacker, primaryPool,target.uuid,checkOptions.saved44);
    prepared.preparedWeaponAttack.check.construction.pool = transfer.pool;
    prepared.preparedWeaponAttack.check.construction.trace.afterRemovals = transfer.pool;
    await spendAttackAmmunition(attacker,item,target,prepared.ammunition);
    qa?.mark?.('Roll dice');
    if(qa){await record45(qa.commandId,'rolling');qa.valid(false)}
    let result = await primaryUi.applyPrimaryResult(attacker,prepared.checkContext.skillId,rollNarrativePool(transfer.pool));
    if(game.genesysRunes?.applyRuneFate)result=await game.genesysRunes.applyRuneFate(attacker,result);
    await game.genesysCriticalLifecycle?.consumeNextCheck?.(attacker);
    result.transferredDice = transfer.consumed;
    qa?.valid(false);
    qa?.mark?.('Resolve reactions');
    let pending = createPendingCombatResolution(prepared, result);
    const adjusted=directDamageAdjustment(target,damageTypeFromProfile(prepared.profile47),pending.grossDamage);
    const immune=adjusted.immune||damageImmune(target.system.heroicAbility)||prepared.profile47?.fire&&immune47(target);
    if(pending.hit)pending=setPendingGrossDamage(pending,immune?0:adjusted.gross);
    if(!immune&&pending.hit)pending=await resolveCombatReactionWindow(prepared,pending,target,"pre-soak");
    if(!immune&&pending.hit)pending=await resolveCombatReactionWindow(prepared,pending,target,"pre-commit");
    if(checkOptions.controller37&&(!game.user.isGM||game.user.id!==game.users.activeGM?.id))throw Error('Active GM changed. Check the attack before continuing.');
    prepared.card39=true;
    qa?.mark?.('Reserve damage');
    if(qa){qa.valid(false);await record45(qa.commandId,'damage-start');qa.valid(false);protectedStats50(attacker,item,target)}
    qa?.mark?.('Apply damage');
    const committed = await commitPendingCombatResolutionToActor(target, prepared, pending, attacker.uuid,checkOptions.vault44?.commandId);
    const resolution = finalizePendingCombatResolution(pending);

    qa?.mark?.('Record damage');
    if(qa){if(!committed.applied)throw Error('Review damage');await record45(qa.commandId,'damage-applied');qa.mark?.('Create chat card')}
    if(prepared.profile47?.trueblood48 && pending.hit)prepared.bonus48=(await import('./blade48.js')).flameBonus48(pending);
    const initialNarrativeState = createCombatNarrativeSpendState(attacker, target, prepared, resolution, committed.automaticCritical);
    if(initialNarrativeState.blade48)rememberStrike50(initialNarrativeState,attacker,item,target,artifactStart);
    initialNarrativeState.protected50=!!qa||!!prepared.hidden37||privateActor(attacker)||privateActor(target)||!!initialNarrativeState.blade48;
    initialNarrativeState.card39=true;
    initialNarrativeState.threshold39=!!prepared.threshold39;
    const narrativeOutcome = {state:initialNarrativeState,activatedCritical:null};
    const narrativeSpend = narrativeOutcome.state;
    if(narrativeSpend&&prepared.hidden37)narrativeSpend.hidden37=true;
    const activatedCritical = narrativeOutcome.activatedCritical;
    const criticalActivations = n(narrativeSpend?.critical?.pendingActivations);

    const p = prepared.preparedWeaponAttack;
    const targetRole = normalizeActorRole(target?.system?.role);
    const strainConvertsToWounds = resolution.damageTrack === "strain" && (targetRole === "minion" || targetRole === "rival");
    const damageLine = resolution.hit
        ? `<strong>DAMAGE:</strong> ${pending.originalDamage}<br />`
            + reactionLines(pending)
            + (pending.preSoakDamageReduction > 0 ? `<strong>DAMAGE AFTER REACTIONS:</strong> ${pending.damageBeforeSoak}<br />` : "")
            + `<strong>SOAK:</strong> ${resolution.soak}<br />`
            + (resolution.pierce > 0 ? `<strong>PIERCE:</strong> ${resolution.pierce}<br />` : "")
            + (resolution.breach > 0 ? `<strong>BREACH:</strong> ${resolution.breach}<br />` : "")
            + `<strong>EFFECTIVE SOAK:</strong> ${resolution.effectiveSoak}<br />`
            + (resolution.temporaryWoundsAbsorbed?`<strong>TEMPORARY WOUNDS ABSORBED:</strong> ${resolution.temporaryWoundsAbsorbed}<br />`:"")
            + `<strong>POST-SOAK ${resolution.damageTrack.toUpperCase()} DAMAGE:</strong> ${resolution.damageAfterSoak}`
            + (strainConvertsToWounds ? `<br /><strong>${targetRole.toUpperCase()} RULE:</strong> Strain damage converts to Wounds` : "")
        : `<strong>DAMAGE:</strong> 0 · Miss — no damage.`;
    const canFundCritical = resolution.criticalEligible && (n(resolution.advantage) >= n(resolution.criticalRating) || n(resolution.triumph) > 0);
    const critLine = canFundCritical
        ? `Available as a Narrative Result spend · Crit ${resolution.criticalRating}`
        : resolution.criticalEligible
            ? `Hit is Critical-eligible, but this roll has insufficient Advantage/Triumph for a weapon Critical.`
            : "Critical Injury is not available from this hit.";
    const plan = committed.plan;
    const applications = [
        plan.wounds ? `Wounds: ${plan.wounds.before} → ${plan.wounds.after} / ${plan.wounds.threshold}${plan.wounds.incapacitated ? (plan.targetRole === "minion" || plan.targetRole === "rival" ? " · DEFEATED" : " · INCAPACITATED") : ""}${plan.wounds.after >= plan.wounds.maxTrack && plan.wounds.damage > 0 ? ` · WOUND CAP ${plan.wounds.maxTrack}` : ""}` : "",
        plan.strain ? `Strain: ${plan.strain.before} → ${plan.strain.after} / ${plan.strain.threshold}${plan.strain.incapacitated ? " · INCAPACITATED" : ""}${plan.strain.after >= plan.strain.maxTrack && plan.strain.damage > 0 ? ` · STRAIN CAP ${plan.strain.maxTrack}` : ""}` : "",
        plan.minionGroup ? `Minions: ${plan.minionGroup.beforeMembers} → ${plan.minionGroup.afterMembers}` : ""
    ].filter(Boolean).join(" · ");
    const appliedLine = committed.applied
        ? (applications || "No resource change.")
        : "Target resource not changed (no permission).";
    const autoCriticalLine = committed.automaticCritical
        ? `<p><strong>Automatic Critical — Wound Threshold exceeded:</strong> ${escapeHtml(committed.automaticCritical.state.name)} · d100 ${committed.automaticCritical.resolution.rawRoll} → ${committed.automaticCritical.resolution.total} · ${committed.automaticCritical.state.effect}</p>`
        : "";
    const checkContext = prepared.checkContext ?? {};
    const damageContext = prepared.damageContext ?? {};
    const checkRule = checkContext.appliedRuleLabel ? ` · ${escapeHtml(checkContext.appliedRuleLabel)}` : "";
    const checkSummary = checkContext.characteristicId
        ? `${escapeHtml(capitalize(checkContext.characteristicId))} ${checkContext.characteristicValue}${checkRule}`
        : "—";
    const damageSummary = damageContext.characteristicId
        ? `${escapeHtml(capitalize(damageContext.characteristicId))} ${damageContext.characteristicValue}`
        : "None";
    const effects=`<p><strong>Critical:</strong> ${critLine}</p>
        <p><strong>Applied:</strong> ${appliedLine}</p>${autoCriticalLine}`;
    const content=resultToChatHtml(result,{
        actor:attacker,title:checkContext.skillLabel||p.weapon.skillId,item,itemName:p.weaponName,
        subtitle:'→ '+target.name, trace:p.check.construction.trace,
        poolInfo:`<p>${prepared.attackMode.toUpperCase()} · ${checkSummary}</p><p>Range ${escapeHtml(prepared.targetRange)} · Difficulty ${prepared.rangeDifficulty}</p>`,
        modifiers:[...(checkOptions.rollNotes??[]),...prepared.itemModifierLabels].map(x=>'<p>'+escapeHtml(x)+'</p>').join('')+`Adversary ${prepared.adversaryRank} · Defense ${prepared.defense}${prepared.silhouetteDifficultyDelta?' · Silhouette '+prepared.silhouetteDifficultyDelta:''}`,
        damage:resolution.hit?{before:resolution.damageBeforeSoak,soak:resolution.effectiveSoak,total:resolution.damageAfterSoak,track:resolution.damageTrack}:null,
        breakdown:`<p>Damage characteristic · ${damageSummary}</p><p>Base ${pending.baseDamage} + ${result.net.success} successes</p>
          ${prepared.heroicDamageBonus?'<p>Devastating bonus included</p>':''}<p>${damageLine}</p>`,
        notice:committed.applied&&resolution.hit?Math.max(0,(committed.plan[resolution.damageTrack]?.after??0)-(committed.plan[resolution.damageTrack]?.before??0))+' '+(resolution.damageTrack==='strain'?'Strain':'Wounds')+' applied':!committed.applied&&resolution.damageAfterSoak?'GM application required':null,
        effects
    });
    await postRollChat({
        content,
        speaker: { alias: attacker?.name ?? "Genesys Combat" },

    }, result, committed.automaticCritical?.state?.secondaryStatus === "pending", {actor:attacker,target,mode:prepared.attackMode,armed:!!item.id,dealt:resolution.damageAfterSoak>0,kind:"combat",vault44:!!qa,receipt45:qa?.commandId,weapon37:{name:p.weaponName,img:item.img},skill37:checkContext.skillLabel,visibility32:checkOptions.visibility32,controller37:checkOptions.controller37,total37:resolution.damageAfterSoak,temporaryWoundsAbsorbed:resolution.temporaryWoundsAbsorbed,before31:resolution.damageBeforeSoak,soak31:resolution.effectiveSoak,applied27:committed.applied,track27:resolution.damageTrack,damage27:Math.max(0,Math.min(resolution.damageAfterSoak,(committed.plan[resolution.damageTrack]?.after??0)-(committed.plan[resolution.damageTrack]?.before??0))),title:p.weaponName+" · "+checkContext.skillLabel,combat:narrativeSpend});
    if (committed.automaticCritical?.state?.secondaryStatus === "pending")
        scheduleCriticalSecondaryPrompt(target, committed.automaticCritical.state.id);
    return {
        prepared,
        result,
        pending,
        resolution,
        narrativeSpend,
        applied: { ...committed, activatedCritical, criticalActivations }
    };
}
//# sourceMappingURL=combat-service.js.map

Hooks.once('ready',()=>{game.genesysCombatRuntime={actorCombatSnapshot,resolveCombatReactionWindow,inflictCriticalInjury};});
