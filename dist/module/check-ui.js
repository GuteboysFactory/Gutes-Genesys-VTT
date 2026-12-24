import {itemCheckModifiers} from './item-mechanics-v2052.js';
import {diceSelection44 as currentDice48} from './narrative-dice-transfer-v1818.js';
import {natural48,pay48} from './skill48.js';
import {shifted,magicPenalty} from './talents26.js';
import {extraDice} from './extra26.js';
import {talent,picks} from './talents26.js';
import { postRollChat } from "./tome-roll.js";
import {npcMagicCheckModifiers} from './npc-magic-rules-v1887.js';
import {getActorSkillDefinitions} from './skills-service.js';
import { primaryCheckModifiers } from '../domain/heroic/primary-effects.js';
import { prepareAssistedCheck, prepareOpposedCheck, prepareStandardCheck } from "../domain/checks/index.js";
import { ruleElementToCheckModifier } from "../domain/rules/index.js";
import { formatPool, resultToChatHtml } from "./dice-ui.js";
import { poolTraceToHtml } from "./pool-ui.js";
import { prepareActorSkillCheck } from "./skill-ui.js";
import { getActorConditionCheckModifiers } from "./condition-service.js";
import { collectActorRuleElements } from "./talent-service-foundation.js";
import { rollNarrativeWithPresentation } from "./dice-renderer-bridge.js";
function capitalize(value) {
    return value.length ? `${value[0].toUpperCase()}${value.slice(1)}` : value;
}
function escapeHtml(value) {
    return String(value ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");
}
function kindLabel(kind) {
    switch (kind) {
        case "opposed": return "Opposed";
        case "assisted": return "Assisted";
        case "competitive": return "Competitive";
        default: return "Standard";
    }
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
export function actorCheckCharacteristicRuleChoices(actor, skillId, extraContext = {}) {
    const tags = [...new Set([`skill:${skillId}`, ...(extraContext.tags ?? [])])];
    const applicable = collectActorRuleElements(actor, {
        ...extraContext,
        timing: "before-check-build",
        tags,
        data: { ...(extraContext.data ?? {}), skillId }
    });
    return applicable.map((entry) => {
        const modifier = ruleElementToCheckModifier(entry.rule, entry.talent, actor);
        const characteristicId = String(entry.rule?.effect?.characteristicId ?? "");
        if (!modifier || !characteristicId || modifier.characteristicOverride === undefined)
            return null;
        return {
            talentId: entry.talent.id,
            talentLabel: entry.talent.label,
            ruleId: entry.rule.id,
            optional: entry.rule.optional !== false,
            characteristicId,
            characteristicValue: Number(modifier.characteristicOverride ?? 0),
            sourceType: entry.talent.sourceType
        };
    }).filter(Boolean);
}
export async function promptActorCheckCharacteristicChoice(actor, skillId, extraContext = {}) {
    const base = prepareActorSkillCheck(actor, skillId, 0);
    const choices = actorCheckCharacteristicRuleChoices(actor, skillId, extraContext)
        .filter((choice) => choice.characteristicId !== base.characteristicId);
    if (!choices.length)
        return null;
    const required = choices.find((choice) => !choice.optional);
    if (required)
        return required;
    const DialogV2 = foundry?.applications?.api?.DialogV2;
    if (!DialogV2?.wait)
        return null;
    const buttons = choices.map((choice) => ({
        action: `${choice.talentId}:${choice.ruleId}`,
        label: `Use ${choice.talentLabel}`
    }));
    const cards = choices.map((choice) => `<div class="genesys-reaction-option"><strong>${escapeHtml(choice.talentLabel)}</strong><br />Use <strong>${escapeHtml(capitalize(choice.characteristicId))} ${choice.characteristicValue}</strong> instead of <strong>${escapeHtml(capitalize(base.characteristicId))} ${base.characteristicValue}</strong> for this check.</div>`).join("");
    const config = {
        window: { title: `${actor?.name ?? "Actor"} — Check Option` },
        content: `<section class="genesys-reaction-dialog"><p><strong>${escapeHtml(base.skillLabel)}</strong> has an optional Rule Element before the dice pool is built.</p>${cards}<p class="genesys-reaction-note">This changes the check characteristic only. Weapon damage characteristics remain separate.</p></section>`,
        buttons: [...buttons, { action: "base", label: `Use ${capitalize(base.characteristicId)}`, default: true }],
        modal: true,
        rejectClose: false
    };
    const decisionUser = chooseDecisionUser(actor);
    const currentUserId = game?.user?.id;
    const result = decisionUser?.id && decisionUser.id !== currentUserId && typeof DialogV2.query === "function"
        ? await DialogV2.query(decisionUser, "wait", config)
        : await DialogV2.wait(config);
    if (!result || result === "base")
        return null;
    return choices.find((choice) => `${choice.talentId}:${choice.ruleId}` === String(result)) ?? null;
}
export function prepareActorSkillEngineCheck(actor, skillId, options = {}) {
    const skill = prepareActorSkillCheck(actor, skillId, 0, options.rankOverride, options.characteristicOverrideId);
    const ratings = {
        characteristic: skill.characteristicValue,
        skillRank: skill.skillRank,
        label: skill.skillLabel
    };
    const mode = options.mode ?? "standard";
    const mounted = getActorSkillDefinitions(actor).some(s=>s.id===skill.skillId&&s.category==='magic') ? game.genesysMounts?.mountedModifiers?.(actor,{magic:true})??[] : [];
    const conditionModifiers = [...itemCheckModifiers(actor,skill.skillId,'skill'), ...(game.genesysItemModifications?.equipmentCheckModifiers?.(actor,skill.skillId)??[]), ...mounted, ...npcMagicCheckModifiers(actor,skill.skillId,getActorSkillDefinitions(actor).filter(s=>s.category==='magic').map(s=>s.id)), ...getActorConditionCheckModifiers(actor, skill), ...primaryCheckModifiers(actor?.system?.heroicAbility,skill.skillId)];
    const magic26=getActorSkillDefinitions(actor).some(s=>s.id===skillId&&s.category==='magic');
    if(shifted(actor)&&(magic26||skillId.startsWith('ranged')))throw Error('Shapeshifter · Cannot use ranged attacks or magic.');
    if(magic26&&magicPenalty(actor,skillId))conditionModifiers.push({id:'armor-or-shield',pool:{add:{setback:1}}});
    if(skillId==='brawl'&&talent(actor,'Tavern Brawler'))conditionModifiers.push({id:'tavern-brawler',label:'Tavern Brawler',priority:10,pool:{add:{boost:1}}});
    let check;
    if (mode === "opposed") {
        check = prepareOpposedCheck({
            actor: ratings,
            opponent: {
                characteristic: Number(options.opponentCharacteristic ?? 2),
                skillRank: Number(options.opponentSkillRank ?? 2),
                label: "Opponent"
            },
            modifiers: conditionModifiers
        });
    }
    else if (mode === "assisted") {
        check = prepareAssistedCheck({
            actor: ratings,
            assistant: {
                characteristic: Number(options.assistantCharacteristic ?? 2),
                skillRank: Number(options.assistantSkillRank ?? 2),
                label: "Assistant"
            },
            difficulty: Number(options.difficulty ?? 2),
            extraHelpers: Number(options.extraHelpers ?? 0),
            modifiers: conditionModifiers
        });
    }
    else {
        check = prepareStandardCheck({
            actor: ratings,
            difficulty: Number(options.difficulty ?? 2),
            modifiers: conditionModifiers
        });
    }
    if(!options.skipKnack&&picks(talent(actor,'Knack for It')).flat().includes(skillId)){
      check.construction.pool={...check.construction.pool,setback:Math.max(0,check.construction.pool.setback-2)};
      conditionModifiers.push({label:'Knack for It'});
    }
    return {
        skillId: skill.skillId,
        skillLabel: skill.skillLabel,
        characteristicId: skill.characteristicId,
        characteristicLabel: capitalize(skill.characteristicId),
        appliedRuleLabel: String(options.appliedRuleLabel ?? ""),
        modifierLabels: conditionModifiers.map(m=>m.label||m.id).filter(Boolean),
        check
    };
}
export const CHARACTERISTIC_CHECKS = Object.freeze(['brawn','agility','intellect','cunning','willpower','presence'].map(id=>Object.freeze({id:`characteristic:${id}`,characteristicId:id,label:capitalize(id)})));
export function prepareActorCharacteristicEngineCheck(actor, requestId, options = {}) {
    const definition = CHARACTERISTIC_CHECKS.find(c=>c.id===requestId);
    if(!definition)throw Error('Choose a valid characteristic.');
    const {characteristicId,label}=definition;
    const stored=actor?.system?.characteristics?.[characteristicId];
    if(stored==null||!Number.isInteger(Number(stored))||Number(stored)<0)throw Error(`Missing ${label} rating.`);
    const characteristic=Number(globalThis.game?.genesysCriticalLifecycle?.effectiveCharacteristic?.(actor,characteristicId,stored)??stored);
    // Characteristics are not skills: no skill rank, skill override, or skill-specific talent.
    const modifiers=getActorConditionCheckModifiers(actor,{skillId:requestId,characteristicId,characteristicValue:characteristic,skillRank:0});
    const check=prepareStandardCheck({actor:{characteristic,skillRank:0,label},difficulty:Number(options.difficulty??0),modifiers});
    return {skillId:requestId,skillLabel:`${label} (Characteristic)`,characteristicId,characteristicLabel:label,characteristicCheck:true,appliedRuleLabel:'',modifierLabels:modifiers.map(m=>m.label||m.id).filter(Boolean),check};
}
export async function rollPreparedActorCheckToChat(prepared, speakerAlias, actorId = "", actorDocument = null) {
    const heroicActor = actorDocument ?? game.actors?.get(actorId);
    const heroicPool = heroicActor ? await (await import('./heroic-primary-ui.js')).preparePrimaryPool(heroicActor,prepared.check.construction.pool) : prepared.check.construction.pool;
    if(prepared.plan48?.cost&&prepared.inbox37&&JSON.stringify(prepared.inbox37)!==JSON.stringify(currentDice48(heroicActor,prepared.saved44).filter(t=>!t.attackOnly).map(t=>[t.id,t.dieType,t.count])))throw Error('Transferred dice changed. Reopen this check.');
    await pay48(heroicActor,prepared.plan48);
    prepared.check.construction.pool=heroicPool;
    let { result } = await rollNarrativeWithPresentation(prepared.check.construction.pool, {
        protected27:prepared.visibility32==="secret"||prepared.visibility32==="details",sourceType: `${prepared.check.kind ?? "standard"}-check`,
        sourceId: prepared.skillId,
        sourceLabel: prepared.skillLabel,
        speakerAlias,
        actorName: speakerAlias,
        actorId,
        metadata: {
            characteristicId: prepared.characteristicId,
            checkKind: prepared.check.kind,
            appliedRuleLabel: prepared.appliedRuleLabel
        }
    },prepared.inbox37,heroicActor,prepared.saved44,prepared.plan48?
      (res,roll)=>natural48(heroicActor,prepared.skillId,res,prepared.visibility32,prepared.modifierLabels,roll):null);
    result=extraDice(heroicActor,prepared.skillId,result);
    if(heroicActor) result=await (await import('./heroic-primary-ui.js')).applyPrimaryResult(heroicActor,prepared.skillId,result,{characteristic:prepared.check.actor.characteristic});
    if(heroicActor&&game.genesysRunes?.applyRuneFate)result=await game.genesysRunes.applyRuneFate(heroicActor,result);
    if(heroicActor&&game.genesysTerrinothTalents?.dungeoneerResult)result=await game.genesysTerrinothTalents.dungeoneerResult(heroicActor,prepared.skillId,result);
    if(heroicActor)await game.genesysCriticalLifecycle?.consumeNextCheck?.(heroicActor);
    const assistance = prepared.check.kind === "assisted"
        ? ` · ${prepared.check.assistanceMode === "skilled" ? "Skilled assistance" : "Unskilled assistance"}`
        : "";
    const opponent = prepared.check.kind === "opposed" && prepared.check.opponent
        ? ` · Opponent ${prepared.check.opponent.characteristic}/${prepared.check.opponent.skillRank}`
        : "";
    const rule = prepared.appliedRuleLabel ? ` · <strong>${escapeHtml(prepared.appliedRuleLabel)}</strong>` : "";
    const content=resultToChatHtml(result,{
        actor:heroicActor,alias:speakerAlias,title:prepared.skillLabel,
        subtitle:prepared.characteristicCheck?`${prepared.characteristicLabel} ${prepared.check.actor.characteristic} · Characteristic check`:`${prepared.characteristicLabel} ${prepared.check.actor.characteristic} · Rank ${prepared.check.actor.skillRank}`,
        trace:prepared.check.construction.trace,
        poolInfo:`<p>${kindLabel(prepared.check.kind)}${prepared.check.difficulty!=null?' · Base difficulty '+prepared.check.difficulty:''}</p>`,
        modifiers:[rule,assistance,opponent,...(prepared.modifierLabels??[]).map(escapeHtml)].filter(Boolean).map(x=>'<p>'+x.replace(/^ · /,'')+'</p>').join('')
    });
    const data = { content };
    if (speakerAlias)
        data.speaker = { alias: speakerAlias };
    await postRollChat(data, result, false, {actor:heroicActor,actorId,title:prepared.skillLabel,visibility32:prepared.visibility32});
    return { prepared, result };
}
//# sourceMappingURL=check-ui.js.map
