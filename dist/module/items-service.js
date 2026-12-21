import {ready} from './equipment-state.js';
import { postRollChat } from "./tome-roll.js";
import { formatQualityText, normalizeWeaponRuleData, prepareWeaponAttack } from "../domain/items/index.js";
import { escapeHtml as escapeRollText, resultToChatHtml } from "./dice-ui.js";
import { poolTraceToHtml } from "./pool-ui.js";
import { prepareActorSkillCheck } from "./skill-ui.js";
import { rollNarrativeWithPresentation } from "./dice-renderer-bridge.js";
function itemCollection(actor) {
    if (Array.isArray(actor?.items)) return actor.items;
    if (Array.isArray(actor?.items?.contents)) return actor.items.contents;
    return [];
}
function integer(value, fallback = 0) {
    const n = Number(value ?? fallback);
    return Number.isFinite(n) ? Math.max(0, Math.trunc(n)) : fallback;
}
function capitalize(value) {
    const text = String(value ?? "");
    return text.length ? `${text[0].toUpperCase()}${text.slice(1)}` : text;
}
export function buildInventoryRows(actor) {
    const groups = { weapons: [], armor: [], gear: [], attachments: [], implements: [] };
    for (const item of itemCollection(actor)) {
        const system = item?.system ?? {};
        const base = { id: item.id, name: item.name, type: item.type, editable: item.isOwner !== false };
        if (item.type === "weapon") {
            groups.weapons.push({
                ...base,
                skillId: String(system.skillId ?? "melee"),
                damage: integer(system.damage),
                critical: integer(system.critical),
                range: String(system.range ?? "engaged"),
                encumbrance: integer(system.encumbrance),
                hardPoints: integer(system.hardPoints),
                equipped: system.equipped !== false,
                craftsmanshipId: String(system.craftsmanshipId ?? ""),
                qualitiesText: formatQualityText(system.qualities ?? []) || "—"
            });
        }
        else if (item.type === "armor") {
            groups.armor.push({ ...base, soak: integer(system.soak), defense: integer(system.defense), encumbrance: integer(system.encumbrance), hardPoints: integer(system.hardPoints), equipped: Boolean(system.equipped), craftsmanshipId: String(system.craftsmanshipId ?? ""), qualitiesText: formatQualityText(system.qualities ?? []) || "—" });
        }
        else if (item.type === "gear") {
            groups.gear.push({ ...base, quantity: integer(system.quantity, 1), encumbrance: integer(system.encumbrance), equipped: Boolean(system.equipped), category: String(system.category ?? "gear"), consumable: Boolean(system.consumable) });
        }
        else if (item.type === "implement") {
            const row = { ...base, quantity: 1, encumbrance: integer(system.encumbrance), equipped: Boolean(system.equipped), category: "implement", damage: integer(system.damage), materialId: String(system.materialId ?? "") };
            groups.implements.push(row);
            groups.gear.push(row);
        }
        else if (item.type === "attachment") {
            groups.attachments.push({ ...base, hardPointCost: integer(system.hardPointCost, 1), installed: Boolean(system.installed), hostItemId: String(system.hostItemId ?? ""), qualitiesText: formatQualityText(system.qualities ?? []) || "—" });
        }
    }
    return groups;
}
export function prepareActorWeaponAttack(actor, item, difficulty = 2, checkOptions = {}) {
    if (!item || item.type !== "weapon") throw new Error("A weapon Item is required.");
    const weapon = normalizeWeaponRuleData(item.system ?? {});
    const skill = prepareActorSkillCheck(actor, weapon.skillId, 0, checkOptions.rankOverride, checkOptions.characteristicOverrideId);
    const prepared = prepareWeaponAttack({
        weaponName: item.name ?? "Weapon",
        weapon,
        actor: { characteristic: skill.characteristicValue, skillRank: skill.skillRank, label: skill.skillLabel },
        difficulty,
        contextTags: [weapon.equipped ? "equipped" : "unequipped"]
    });
    return {
        ...prepared,
        checkContext: {
            skillId: skill.skillId,
            skillLabel: skill.skillLabel,
            characteristicId: skill.characteristicId,
            characteristicValue: skill.characteristicValue,
            appliedRuleLabel: String(checkOptions.appliedRuleLabel ?? ""),
            sourceId: String(checkOptions.sourceId ?? ""),
            ruleId: String(checkOptions.ruleId ?? "")
        }
    };
}
export async function rollPreparedWeaponAttackToChat(prepared, speakerAlias, actorId = "") {
    const { result } = await rollNarrativeWithPresentation(prepared.check.construction.pool, {
        sourceType: "weapon-check",
        sourceId: prepared.checkContext?.skillId,
        sourceLabel: prepared.weaponName,
        speakerAlias,
        actorName: speakerAlias,
        actorId,
        metadata: { weaponName: prepared.weaponName, range: prepared.weapon.range, difficulty: prepared.check?.difficulty ?? null }
    });
    const qualities = formatQualityText(prepared.weapon.qualities) || "None";
    const checkContext = prepared.checkContext ?? {};
    const skillLabel = checkContext.skillLabel || prepared.weapon.skillId;
    const characteristicLabel = checkContext.characteristicId ? `${capitalize(checkContext.characteristicId)} ${checkContext.characteristicValue}` : "";
    const ruleLabel = checkContext.appliedRuleLabel ? ` · ${checkContext.appliedRuleLabel}` : "";
    const content=resultToChatHtml(result,{actorId,alias:speakerAlias,title:skillLabel,item:prepared.cardItem,itemName:prepared.weaponName,
        trace:prepared.check.construction.trace,subtitle:characteristicLabel+ruleLabel,
        poolInfo:'Range · '+escapeRollText(prepared.weapon.range),
        effects:`Damage ${Number(prepared.weapon.damage)} · Crit ${Number(prepared.weapon.critical)||"—"} · Qualities ${escapeRollText(qualities)}`});
    const data = { content };
    if (speakerAlias) data.speaker = { alias: speakerAlias };
    await postRollChat(data, result, false, {actorId,title:prepared.weaponName+" · "+skillLabel,kind:"weapon"});
    return { prepared, result };
}
export async function rollActorWeaponToChat(actor, item, difficulty = 2, checkOptions = {}) {
    if(!ready(item,actor))throw Error('Equip this weapon first.');
    const prepared = prepareActorWeaponAttack(actor, item, difficulty, checkOptions);
    prepared.cardItem={name:item.name,img:item.img};
    return rollPreparedWeaponAttackToChat(prepared, actor?.name ?? "Genesys Weapon Check", actor?.id ?? "");
}
//# sourceMappingURL=items-service.js.map
