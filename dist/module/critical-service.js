import {initHeat49} from './heat-turn49.js';
import {table47,lookup47,burnPatch47} from './rules47.js';
import {privateActor,gmCard} from './privacy27.js';
import {createGenesysChat} from './chat21.js';
import {phase} from './status-2018.js';
import {criticalDie} from './critical-roller.js';
import { talentRank } from './recovery-talents-v1881.js';
import { suppressedCriticals } from '../domain/heroic/primary-effects.js';
import { activeCriticalCount, applyPermanentCharacteristicReduction, lookupCriticalInjury, rollCriticalInjury, rollCriticalSecondary, toCriticalInjuryState } from "../domain/criticals/index.js";
import { addActorCondition } from "./condition-service.js";
const CHARACTERISTICS = ["brawn", "agility", "intellect", "cunning", "presence", "willpower"];
function actorCriticals(actor) {
    const raw = actor?.system?.criticalInjuries;
    if (!Array.isArray(raw))
        return [];
    return raw.map((entry) => {
        const state = { ...entry };
        const definition = lookup47(Number(state.total ?? 1),state.table47);
        // 0.0.9 stored Gruesome Injury as text only. 0.0.9-2 upgrades those unresolved entries to pending secondary resolution.
        if (definition.secondary && (!state.secondaryStatus || state.secondaryStatus === "none")) {
            state.secondaryStatus = "pending";
            state.secondaryKind = definition.secondary.kind;
            state.secondaryMode = definition.secondary.mode;
            state.secondaryAmount = definition.secondary.amount;
            state.secondaryMinimum = definition.secondary.minimum;
        }
        return state;
    });
}
function id() {
    const random = foundry?.utils?.randomID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    return `critical:${random}`;
}
function integer(value, fallback = 0) {
    const n = Number(value ?? fallback);
    return Number.isFinite(n) ? Math.trunc(n) : fallback;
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
    return value.length ? `${value[0].toUpperCase()}${value.slice(1)}` : value;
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
function chooseGmUser() {
    if (game?.user?.isGM)
        return game.user;
    const users = Array.isArray(game?.users?.contents) ? game.users.contents : [];
    return users.find((user) => user?.active && user?.isGM) ?? game?.user;
}
async function waitDialog(user, config) {
    const DialogV2 = foundry?.applications?.api?.DialogV2;
    if (!DialogV2?.wait)
        return null;
    const currentUserId = game?.user?.id;
    if (user?.id && user.id !== currentUserId && typeof DialogV2.query === "function")
        return DialogV2.query(user, "wait", config);
    return DialogV2.wait(config);
}
function findCritical(actor, criticalId) {
    const states = actorCriticals(actor);
    const index = states.findIndex((entry) => entry.id === criticalId);
    if (index < 0)
        return null;
    return { states, index, state: states[index] };
}
export function getActorCriticalInjuries(actor) {
    return actorCriticals(actor).filter((entry) => entry.active !== false);
}
export function getActorCriticalModifier(actor) {
    const ignored=new Set(suppressedCriticals(actor).map(row=>row.id));
    return activeCriticalCount(getActorCriticalInjuries(actor).filter(row=>!ignored.has(row.id))) * 10;
}
export async function inflictCriticalInjury(actor, modifiers = {}, sourceId = "core:critical-injury", rng = Math.random) {
    const die=modifiers.card39?await (await import("./critical39.js")).die39():!modifiers.hidden37&&rng===Math.random?await criticalDie(actor,modifiers.attackerUuid):null;
    if(die)rng=()=>(die-0.5)/100;
    const current = actorCriticals(actor);
    const resolution = rollCriticalInjury({ ...modifiers, unresolvedCount: getActorCriticalModifier(actor) / 10, durableRank: talentRank(actor, "core-talent:durable") }, rng);
    const table=table47(modifiers.table47);
    if(table!=='core'){
      let attempts=0;
      for(;;){
        resolution.injury=lookup47(resolution.total,table);
        if(!resolution.injury.effect.includes("Reroll duplicates.")||!current.some(i=>i.active!==false&&i.name===resolution.injury.name))break;
        if(++attempts>30)throw Error('Repeated duplicate critical. GM review required.');
        const d=await (await import('./critical39.js')).die39();
        Object.assign(resolution,rollCriticalInjury({...modifiers,unresolvedCount:getActorCriticalModifier(actor)/10,durableRank:talentRank(actor,"core-talent:durable")},()=>(d-.5)/100));
      }
    }
    const burning=burnPatch47(actor,modifiers,sourceId);
    if(Object.keys(burning).length)resolution.injury={...resolution.injury,effect:resolution.injury.effect+' · Burn '+modifiers.burn47+' triggered.'};
    const state = {table47:table,...toCriticalInjuryState(resolution, id(), sourceId),...(table==="core"&&globalThis.game?.genesysCriticalLifecycle?{runtimePending:true}:{})};
    const scene=globalThis.canvas?.scene,turn=globalThis.game?.genesysVtt?.initiative?.sceneState?.(scene);
    const patch={...burning,...initHeat49(actor,state,scene,turn),"system.criticalInjuries":[...current,state]};
    const conditionTag=resolution.injury.tags?.find(tag=>tag.startsWith("condition:"));
    if(conditionTag){
        const untilHealed=resolution.injury.tags?.includes("duration:until-healed");
        patch["system.conditions"]=[...(actor.system.conditions??[]),{id:`critical-condition:${state.id}`,conditionId:conditionTag.slice(10),sourceId:`critical:${state.id}`,active:true,durationType:untilHealed?"until-healed":"turns",remaining:untilHealed?0:globalThis.game?.genesysVtt?.initiative?.sceneState?.(globalThis.canvas?.scene)?.activeActorRef===actor.uuid?2:1}];
    }
    await actor.update(patch);
    if(table==="core"&&globalThis.game?.genesysCriticalLifecycle)await globalThis.game?.genesysCriticalLifecycle.inflicted(actor,state);
    if((modifiers.card39||!modifiers.hidden37)&&globalThis.game?.user&&globalThis.foundry?.documents?.ChatMessage)try{
      if(modifiers.card39)await (await import('./critical39.js')).report39(actor,resolution,modifiers);
      else await criticalToChat(actor,{resolution,state},modifiers.attackerUuid);
    }catch(error){console.warn('Critical saved. Chat unavailable.',error);globalThis.ui?.notifications?.warn?.('Critical Injury saved · '+state.name+' · '+resolution.total);}
    return { resolution, state };
}
export async function resolveActorCriticalSecondary(actor, criticalId, rng = Math.random) {
    const found = findCritical(actor, criticalId);
    if (!found)
        throw new Error(`Critical Injury '${criticalId}' was not found.`);
    const injury = lookup47(found.state.total,found.state.table47);
    if (!injury.secondary)
        throw new Error(`Critical Injury '${found.state.name}' has no secondary resolution.`);
    if (found.state.secondaryStatus === "applied")
        return found.state;
    if (found.state.secondaryStatus === "rolled" && found.state.affectedCharacteristic)
        return found.state;
    const secondary = rollCriticalSecondary(injury, rng);
    const next = {
        ...found.state,
        secondaryStatus: "rolled",
        secondaryKind: secondary.kind,
        secondaryMode: secondary.mode,
        secondaryRawRoll: secondary.rawRoll,
        secondaryRolledCharacteristic: secondary.characteristic,
        affectedCharacteristic: secondary.characteristic,
        secondaryAmount: secondary.amount,
        secondaryMinimum: secondary.minimum
    };
    found.states[found.index] = next;
    await actor.update({ "system.criticalInjuries": found.states });
    return next;
}
export async function applyActorCriticalSecondary(actor, criticalId, characteristicOverride) {
    const found = findCritical(actor, criticalId);
    if (!found)
        throw new Error(`Critical Injury '${criticalId}' was not found.`);
    const state = found.state;
    if (state.secondaryStatus === "applied")
        return state;
    const rolledCharacteristic = (state.secondaryRolledCharacteristic || state.affectedCharacteristic);
    const characteristic = characteristicOverride ?? rolledCharacteristic;
    if (!CHARACTERISTICS.includes(characteristic))
        throw new Error("Resolve the Critical secondary roll before applying it.");
    if (!["permanent-characteristic-reduction","temporary-characteristic-reduction"].includes(state.secondaryMode))
        throw new Error(`Unsupported secondary mode '${state.secondaryMode}'.`);
    const amount = Math.max(0, integer(state.secondaryAmount, 1));
    const minimum = Math.max(0, integer(state.secondaryMinimum, 1));
    const before = Math.max(0, integer(actor?.system?.characteristics?.[characteristic], minimum));
    const after = applyPermanentCharacteristicReduction(before, amount, minimum);
    const next = {
        ...state,
        secondaryStatus: "applied",
        affectedCharacteristic: characteristic,
        secondaryBefore: before,
        secondaryAfter: after,
        secondaryOverridden: Boolean(characteristicOverride && characteristicOverride !== rolledCharacteristic)
    };
    found.states[found.index] = next;
    await actor.update({
        ...(state.secondaryMode==="permanent-characteristic-reduction"?{[`system.characteristics.${characteristic}`]:after}:{}),
        "system.criticalInjuries": found.states
    });
    return next;
}
async function promptGmCharacteristicOverride(actor, state) {
    const buttons = CHARACTERISTICS.map((characteristic) => ({ action: characteristic, label: capitalize(characteristic) }));
    const result = await waitDialog(chooseGmUser(), {
        window: { title: `${actor?.name ?? "Actor"} — GM Override` },
        content: `<section class="genesys-critical-secondary-dialog"><p><strong>GM Override</strong></p><p>Select which characteristic is affected by <strong>${escapeHtml(state.name)}</strong>.</p><p>The published result is random; this explicitly overrides the d10 result.</p></section>`,
        buttons: [...buttons, { action: "cancel", label: "Cancel", default: true }],
        modal: false,
        rejectClose: false
    });
    return CHARACTERISTICS.includes(String(result)) ? String(result) : null;
}
async function criticalSecondaryToChat(actor, state) {
    const rolledCharacteristic = capitalize(String(state.secondaryRolledCharacteristic || state.affectedCharacteristic || ""));
    const appliedCharacteristic = capitalize(String(state.affectedCharacteristic ?? ""));
    const overrideLine = state.secondaryOverridden ? `<p><strong>GM Override:</strong> ${escapeHtml(appliedCharacteristic)}</p>` : "";
    const content = `<section class="genesys-critical-secondary-card">
    <p><strong>${escapeHtml(actor?.name ?? "Actor")}</strong> resolves <strong>${escapeHtml(state.name)}</strong></p>
    <p><strong>d10:</strong> ${integer(state.secondaryRawRoll)} → <strong>${escapeHtml(rolledCharacteristic)}</strong></p>
    ${overrideLine}
    <p><strong>${state.secondaryMode==="temporary-characteristic-reduction"?"Effective until healed":"Permanent change"}:</strong> ${escapeHtml(appliedCharacteristic)} ${integer(state.secondaryBefore)} → ${integer(state.secondaryAfter)}</p>
  </section>`;
    if(privateActor(actor)){
        gmCard(content);
        if(game.user?.isGM)return (await import('./visibility32.js')).secret32(content,'Gamemaster');
        return;
    }
    await createGenesysChat({ whisper, content, speaker: { alias: "Critical Injury" } });
}
async function promptApplyCriticalSecondary(actor, state) {
    const characteristic = state.affectedCharacteristic;
    const before = Math.max(0, integer(actor?.system?.characteristics?.[characteristic], 1));
    const after = applyPermanentCharacteristicReduction(before, integer(state.secondaryAmount, 1), integer(state.secondaryMinimum, 1));
    const result = await waitDialog(chooseDecisionUser(actor), {
        window: { title: `${actor?.name ?? "Actor"} — ${state.name}` },
        content: `<section class="genesys-critical-secondary-dialog">
      <h3>${escapeHtml(state.name)}</h3>
      <p><strong>d10 ${integer(state.secondaryRawRoll)} → ${escapeHtml(capitalize(characteristic))}</strong></p>
      <p>${escapeHtml(capitalize(characteristic))} will be ${state.secondaryMode==="temporary-characteristic-reduction"?"treated as lower until healed":"permanently reduced"} by ${integer(state.secondaryAmount, 1)}.</p>
      <p><strong>${escapeHtml(capitalize(characteristic))}: ${before} → ${after}</strong></p>
      <p>This effect is not committed until you choose Apply.</p>
    </section>`,
        buttons: [
            { action: "apply", label: "Apply" },
            { action: "override", label: "GM Override" },
            { action: "later", label: "Resolve Later", default: true }
        ],
        modal: false,
        rejectClose: false
    });
    if (result === "apply") {
        const applied = await applyActorCriticalSecondary(actor, state.id);
        await criticalSecondaryToChat(actor, applied);
        return applied;
    }
    if (result === "override") {
        const override = await promptGmCharacteristicOverride(actor, state);
        if (!override)
            return null;
        const applied = await applyActorCriticalSecondary(actor, state.id, override);
        await criticalSecondaryToChat(actor, applied);
        return applied;
    }
    return null;
}
export async function promptCriticalSecondaryResolution(actor, criticalId) {
    const found = findCritical(actor, criticalId);
    if (!found)
        return null;
    if (!found.state.secondaryKind || found.state.secondaryStatus === "none" || found.state.secondaryStatus === "applied")
        return found.state;
    let state = found.state;
    if (state.secondaryStatus === "pending") {
        const result = await waitDialog(chooseDecisionUser(actor), {
            window: { title: `${actor?.name ?? "Actor"} — Secondary Critical Resolution` },
            content: `<section class="genesys-critical-secondary-dialog">
        <h3>${escapeHtml(state.name)}</h3>
        <p>${escapeHtml(state.effect)}</p>
        <p>This Critical Injury requires an additional <strong>1d10</strong> roll before its permanent effect can be resolved.</p>
      </section>`,
            buttons: [
                { action: "roll", label: "Roll d10" },
                { action: "later", label: "Resolve Later", default: true }
            ],
            modal: false,
            rejectClose: false
        });
        if (result !== "roll")
            return null;
        state = await resolveActorCriticalSecondary(actor, criticalId);
    }
    if (state.secondaryStatus === "rolled")
        return promptApplyCriticalSecondary(actor, state);
    return state;
}
export async function healCriticalInjury(actor, criticalId) {
    const current = actorCriticals(actor);
    const next = current.filter((entry) => entry.id !== criticalId);
    if (next.length === current.length)
        return false;
    const conditions = (actor.system.conditions ?? []).filter(entry => entry.sourceId !== `critical:${criticalId}`);
    await actor.update({ "system.criticalInjuries": next, "system.conditions": conditions });
    return true;
}
export function buildCriticalSheetRows(actor) {
    return getActorCriticalInjuries(actor).map((entry) => ({
        ...entry,
        effectPhase: table47(entry.table47)==="core"?phase(actor,entry):"Expanded · GM review",
        severityLabel: entry.severity === "dead" ? "Dead" : `${entry.severity[0].toUpperCase()}${entry.severity.slice(1)}`,
        difficultyLabel: entry.difficulty === 0 ? "—" : `${entry.difficulty}`,
        needsSecondaryResolution: entry.secondaryStatus === "pending" || entry.secondaryStatus === "rolled",
        secondarySummary: entry.secondaryStatus === "pending"
            ? "Secondary resolution pending"
            : entry.secondaryStatus === "rolled"
                ? `d10 ${entry.secondaryRawRoll} → ${capitalize(String(entry.affectedCharacteristic ?? ""))} · awaiting Apply`
                : entry.secondaryStatus === "applied"
                    ? entry.secondaryOverridden
                        ? `d10 ${entry.secondaryRawRoll} → ${capitalize(String(entry.secondaryRolledCharacteristic ?? ""))} · GM Override → ${capitalize(String(entry.affectedCharacteristic ?? ""))} · ${entry.secondaryBefore} → ${entry.secondaryAfter}`
                        : `${capitalize(String(entry.affectedCharacteristic ?? ""))} ${entry.secondaryBefore} → ${entry.secondaryAfter}`
                    : ""
    }));
}
export async function criticalToChat(actor, result, attackerUuid) {
    if(privateActor(actor))return gmCard("<p>Critical Injury · "+escapeHtml(actor.name)+" · "+escapeHtml(result.resolution.injury.name)+" · "+integer(result.resolution.total)+"</p><p>"+escapeHtml(result.resolution.injury.effect)+"</p>");
    const source=attackerUuid?await Promise.resolve().then(()=>foundry.utils.fromUuid(attackerUuid)).catch(()=>null):null;
    const viewers=Array.from(game.users?.contents??game.users??[]).filter(u=>u.isGM||actor.testUserPermission?.(u,'OWNER')||source?.testUserPermission?.(u,'OWNER'));
    const mode=game.settings?.get?.('genesys-vtt','critChat19');
    const whisper=mode==='public'?[]:mode==='gm'?viewers.filter(u=>u.isGM).map(u=>u.id):[...new Set([game.user.id,...viewers.map(u=>u.id)])];
    if(privateActor(source)||attackerUuid&&!source){
        const safe=result.resolution.injury;
        if(!privateActor(actor)&&mode!=='gm')await createGenesysChat({whisper,content:'<section><b>Critical Injury</b><p>'+escapeHtml(safe.name)+'</p><p>'+escapeHtml(safe.effect)+'</p></section>',speaker:{alias:'Gamemaster'}});
        return gmCard('<p>Critical Injury · '+escapeHtml(safe.name)+' · '+integer(result.resolution.total)+'</p>');
    }
    if(mode==='gm'&&!whisper.length)throw Error('No GM recipient');
    const r = result.resolution;
    const secondary = result.state.secondaryStatus === "pending"
        ? `<p><strong>Secondary resolution:</strong> Required before the permanent effect is committed.</p>`
        : "";
    const content = `<section class="genesys-critical-card crit18">
    <header><i class="fa-solid fa-heart-crack"></i> Critical Injury</header>
    <strong>${escapeHtml(actor?.name ?? "Actor")}</strong>
    <p><strong>d100:</strong> ${r.rawRoll} · <strong>Total:</strong> ${r.total}</p>
    <p>Existing Criticals +${r.unresolvedBonus} · Vicious +${r.viciousBonus} · Additional Critical activations +${r.extraActivationBonus}${r.durableReduction ? ` · Durable −${r.durableReduction}` : ""}${r.flatModifier ? ` · Modifier ${r.flatModifier >= 0 ? "+" : ""}${r.flatModifier}` : ""}</p>
    <h3>${r.injury.name}</h3>
    <p><strong>Severity:</strong> ${r.injury.severity}${r.injury.difficulty ? ` · Healing difficulty ${r.injury.difficulty}` : ""}</p>
    <p>${r.injury.effect}</p>
    ${secondary}
  </section>`;
    if(privateActor(actor)){
        gmCard(content);
        if(game.user?.isGM)return (await import('./visibility32.js')).secret32(content,'Gamemaster');
        return;
    }
    await createGenesysChat({ whisper, content, speaker: { alias: "Critical Injury" } });
}
//# sourceMappingURL=critical-service.js.map