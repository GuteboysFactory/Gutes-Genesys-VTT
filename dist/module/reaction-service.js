import {privateActor} from './privacy27.js';
import {ready as isReadyWeapon} from './equipment-state.js';
import {isWinded} from '../domain/criticals/strain-restriction.js';
import { resolveAttackMode } from "../domain/combat/index.js";
import { createCoreParryReaction, formatReactionCost, getEligibleReactions } from "../domain/reactions/index.js";
import { ruleElementToReaction } from "../domain/rules/index.js";
import { normalizeWeaponRuleData } from "../domain/items/index.js";
import { actorHasTalent, collectActorRuleElements } from "./talent-service-foundation.js";
import { SYSTEM_ID } from "./constants.js";
const providers = new Set();
function integer(value, fallback = 0) {
    const n = Number(value ?? fallback);
    return Number.isFinite(n) ? Math.max(0, Math.trunc(n)) : fallback;
}
function escapeHtml(value) {
    return String(value ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");
}
export function registerReactionProvider(provider) {
    providers.add(provider);
    return () => providers.delete(provider);
}
export function collectActorReactions(actor, context) {
    return Array.from(providers).flatMap((provider) => [...(provider(actor, context) ?? [])]).filter(reaction=>!isWinded(actor)||!reaction.cost?.strain);
}
export function getDevReactionState(actor) {
    const raw = actor?.getFlag?.(SYSTEM_ID, "devReactions") ?? actor?.flags?.[SYSTEM_ID]?.devReactions ?? {};
    return {
        parryEnabled: Boolean(raw?.parryEnabled),
        parryRank: Math.max(1, Math.min(5, integer(raw?.parryRank, 1)))
    };
}
export async function setDevReactionState(actor, patch) {
    const current = getDevReactionState(actor);
    const next = {
        parryEnabled: patch.parryEnabled === undefined ? current.parryEnabled : Boolean(patch.parryEnabled),
        parryRank: patch.parryRank === undefined ? current.parryRank : Math.max(1, Math.min(5, integer(patch.parryRank, current.parryRank)))
    };
    await actor.setFlag(SYSTEM_ID, "devReactions", next);
    return next;
}
export function actorWieldsMeleeWeapon(actor) {
    const items = Array.isArray(actor?.items?.contents) ? actor.items.contents : Array.from(actor?.items ?? []);
    return items.some((item) => {
        if (item?.type !== "weapon")
            return false;
        const weapon = normalizeWeaponRuleData(item.system ?? {});
        return isReadyWeapon(item,actor) && resolveAttackMode(weapon) === "melee";
    });
}
export function buildActorReactionTags(actor, extra = []) {
    const tags = [...extra];
    if (actorWieldsMeleeWeapon(actor))
        tags.push("target:wielding-melee-weapon");
    return tags;
}
function talentReactions(actor, context) {
    const resources = {
        ...(context?.resources ?? {}),
        canSufferStrain: actor?.system?.role !== "minion" && actor?.system?.role !== "rival",
        canSufferWounds: true
    };
    const applicable = collectActorRuleElements(actor, { ...context, resources });
    return applicable
        .map(({ talent, rule }) => ruleElementToReaction(rule, talent))
        .filter(Boolean);
}
export function registerBuiltInReactionProviders() {
    if (registerBuiltInReactionProviders._registered)
        return;
    registerBuiltInReactionProviders._registered = true;
    registerReactionProvider((actor, context) => {
        const fromTalents = talentReactions(actor, context);
        if (fromTalents.length)
            return fromTalents;
        // 0.0.14B compatibility bridge for worlds that still have the old dev flag but
        // have not yet granted a real Parry Talent Item. New/live Parry uses Rule Elements.
        if (!actorHasTalent(actor, "core-talent:parry")) {
            const dev = getDevReactionState(actor);
            return dev.parryEnabled ? [createCoreParryReaction(dev.parryRank)] : [];
        }
        return [];
    });
}
function chooseDecisionUser(actor) {
    const users = Array.isArray(game?.users?.contents) ? game.users.contents : [];
    const activePlayerOwner = users.find((user) => user?.active && !user?.isGM && actor?.testUserPermission?.(user, "OWNER"));
    if (activePlayerOwner)
        return activePlayerOwner;
    if (game?.user?.isGM)
        return game.user;
    const activeGm = users.find((user) => user?.active && user?.isGM);
    return activeGm ?? game?.user;
}
export async function promptReactionChoice(actor, context, reactions, summary = {}) {
    const eligible = getEligibleReactions(reactions, context).filter(reaction=>!isWinded(actor)||!reaction.cost?.strain);
    if (!eligible.length)
        return null;
    const mandatory = eligible.find((reaction) => reaction?.optional === false);
    if (mandatory)
        return String(mandatory.id);
    const incoming=integer(summary.incomingDamage??0);
    const portrait=a=>a?.img?'<img alt="" src="'+escapeHtml(a.img)+'">':'';
    const cards=eligible.map(r=>{
        const reduction=['reduce-damage','reduce-post-soak-damage'].includes(r.effect.type);
        const amount=integer(r.effect.amount);
        return `<div class="gr-reaction"><div><b>${escapeHtml(r.label)}</b><small>${escapeHtml(formatReactionCost(r.cost))}</small></div>
        ${reduction&&summary.attacker?.protected27?`<div>Reduction<b>−${amount}</b></div>`:reduction?`<div>Incoming<b style="color:#ff998b">${incoming}</b></div><div>Reduction<b>−${amount}</b></div><div>Remaining<b style="color:#9fe0a8">${Math.max(0,incoming-amount)}</b></div>`:escapeHtml(r.description??r.effect.type)}</div>`;
    }).join('');
    const config={
        window:{title:'Available Reaction'},position:{width:495},
        content:`<section class="gr-window"><div class="gr-heading">${portrait(summary.attacker)}<div><b>${summary.attacker?escapeHtml(summary.attacker.name)+' → ':''}${escapeHtml(actor.name)}</b><small>${context.timing==='pre-soak'?'Before soak':'Reaction'}</small></div>${portrait(actor)}</div>${cards}</section>`,
        buttons: [
            ...eligible.map((reaction) => ({ action: reaction.id, label: `Use ${reaction.label}` })),
            { action: "skip", label: "Take Damage", default: true }
        ],
        modal: true,
        rejectClose: false
    };
    const DialogV2 = foundry?.applications?.api?.DialogV2;
    if (!DialogV2?.wait)
        return null;
    const decisionUser = summary.gmReaction44||privateActor(actor)?game.user:chooseDecisionUser(actor);
    const currentUserId = game?.user?.id;
    const result = decisionUser?.id && decisionUser.id !== currentUserId && typeof DialogV2.query === "function"
        ? await DialogV2.query(decisionUser, "wait", config)
        : await DialogV2.wait(config);
    return result && eligible.some(reaction => String(reaction.id) === String(result)) ? String(result) : null;
}
//# sourceMappingURL=reaction-service.js.map
