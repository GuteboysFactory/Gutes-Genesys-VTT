import {beginPotion50,finishPotion50} from './potion-use50.js';
import {protectedActor50} from './protected50.js';
import {preparedInitiative51,verifyInitiative51,privateInitiativeRole51} from './private-initiative51.js';
import {runPatientRecovery} from './recovery-patients-v1887.js';
import {dueSleeve49,findHeat49,commitHeat49,turn49} from './heat-turn49.js';
import {escape18} from './status-2018.js';
import {sceneLabels,label27,gmCard,privateActor} from './privacy27.js';
import {createGenesysChat} from './chat21.js';
import {isWinded} from '../domain/criticals/strain-restriction.js';
import {consumeNarrativeDiceForActor} from './narrative-dice-transfer-v1818.js';
import {payAttack} from "./attack-cost.js";
import { postRollChat } from "./tome-roll.js";
import {disengagementPlan} from '../domain/movement/movement.js';
import {talentRank} from './recovery-talents-v1881.js';
import {payManeuver} from './maneuver-payment-v1888.js';
import {resolveRenewal} from "./heroic-renewal-v1855.js";
import {getTurnRecovery} from './initiative-recovery-v1860.js';
import {createInitiativeTransport,authorizeInitiativeCommand} from './initiative-transport-v1858.js';
import {createSceneCommandQueue,nextInitiativeRevision} from './initiative-write-queue-v1857.js';
const enqueueSceneCommand=createSceneCommandQueue();
import { rollNarrativePool } from "../domain/dice/index.js";
import { adjustInitiativeRound, canClaimCurrentSlot, claimCurrentInitiativeSlot, completeCurrentInitiativeSlot, currentInitiativeSlot, emptyInitiativeState, endInitiativeEncounter, forceClaimInitiativeActor, forceClaimInitiativeActivation, initiativeEntryForActor, initiativeEntryFromRoll, markInitiativeActorActed, markInitiativeActorUnacted, moveInitiativeSlot, normalizeInitiativeState, recordInitiativeEntry, removeInitiativeParticipant, rewindInitiativeTurn, setInitiativeMode, setInitiativeSlotSide, setInitiativeParticipantStatus, participantEncounterStatus, encounterOutcome, spendTurnAction, spendTurnManeuver, startInitiativeEncounter, startNextInitiativeRound, sortInitiativeEntries, unresolvedExtraActivations, waiveInitiativeActivation, restoreInitiativeActivation, upsertInitiativeParticipant, unclaimInitiativeTurn } from "../domain/initiative/index.js";
import { activationEligibility, normalizeActorRole, normalizeMinionGroup } from "../domain/adversaries/index.js";
import { SYSTEM_ID } from "./constants.js";
import { prepareActorSkillEngineCheck } from "./check-ui.js";
import { formatPool, resultToChatHtml } from "./dice-ui.js";
import { poolTraceToHtml } from "./pool-ui.js";
import { getActorConditionRules, advanceActorTurnConditions } from "./condition-service.js";
import { rerenderAllRenderedCharacterSheets } from "./live-sheet-state.js";
import { endRuleEncounter, startNewRuleEncounter } from "./talent-service-foundation.js";
const FLAG_KEY = "initiativeState";
let fallbackState = emptyInitiativeState();
const stateListeners = new Set();
export function actorInitiativeRef(actor) {
    return String(actor?.uuid ?? (actor?.id ? `Actor.${actor.id}` : ""));
}
function escapeHtml(value) {
    return String(value ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");
}
function activeScene() {
    return canvas?.scene ?? game?.scenes?.active ?? null;
}
function currentSceneTokens() {
    return Array.isArray(canvas?.tokens?.placeables) ? canvas.tokens.placeables : [];
}
export function resolveInitiativeActorReference(reference) {
    const ref = String(reference ?? "");
    if (!ref)
        return null;
    const tokenActor = currentSceneTokens().map((token) => token?.actor).find((actor) => actorInitiativeRef(actor) === ref);
    if (tokenActor)
        return tokenActor;
    const sceneActor = Array.from(game.scenes ?? []).flatMap(scene => Array.from(scene.tokens ?? [])).map(token => token.actor).find(actor => actorInitiativeRef(actor) === ref);
    if(sceneActor)return sceneActor;
    const actors = Array.isArray(game?.actors?.contents) ? game.actors.contents : [];
    return actors.find((actor) => actorInitiativeRef(actor) === ref || String(actor?.id ?? "") === ref) ?? game?.actors?.get?.(ref) ?? null;
}
export function getActorActivationEligibility(actor) {
    // Protected shells have no authoritative wounds/strain. Until private
    // resource state is integrated, GM encounter status controls their turns;
    // ordinary attacks still require their live private authorization.
    if(protectedActor50(actor))return {allowed:true,reason:''};
    if(game.genesysMounts?.directedMount?.(actor))return {allowed:false,reason:"This mount acts with its rider."};
    const criticals = Array.isArray(actor?.system?.criticalInjuries) ? actor.system.criticalInjuries : [];
    const unbowedSupreme=actor?.system?.heroicAbility?.active===true&&actor.system.heroicAbility.primaryEffectId==='rot-heroic:unbowed'&&actor.system.heroicAbility.powerLevel==='supreme';
    const dead = !unbowedSupreme && criticals.some((row) => row?.active !== false && row?.healed !== true && (Number(row?.total ?? 0) >= 151 || String(row?.name ?? "").toLowerCase() === "dead"));
    const role = normalizeActorRole(actor?.system?.role ?? (actor?.hasPlayerOwner ? "pc" : "rival"));
    const minion = role === "minion" ? normalizeMinionGroup({
        members: actor?.system?.minionGroup?.members ?? 1,
        memberWoundThreshold: actor?.system?.minionGroup?.memberWoundThreshold ?? 1,
        wounds: actor?.system?.wounds?.value ?? 0,
        casualties: actor?.system?.minionGroup?.casualties ?? 0,
        groupSkillIds: actor?.system?.minionGroup?.groupSkillIds ?? []
    }) : null;
    return activationEligibility({
        role,
        wounds: actor?.system?.wounds?.value,
        woundThreshold: minion?.groupWoundThreshold ?? actor?.system?.wounds?.threshold,
        strain: actor?.system?.strain?.value,
        strainThreshold: actor?.system?.strain?.threshold,
        dead: dead || Boolean(minion?.defeated)
    });
}
function requireActorCanActivate(actor) {
    const eligibility = getActorActivationEligibility(actor);
    if (!eligibility.allowed)
        throw new Error(eligibility.reason || `${actor?.name ?? "Actor"} cannot activate right now.`);
}
function activeActivation(state) {
    return state.activationEntitlements.find((row) => row.id === state.activeActivationId) ?? null;
}
function activeTurnIsGmOverride(state) {
    return activeActivation(state)?.kind === "gm-override";
}
export function getSceneTurnActionEligibility(actor, kind = "action", scene = activeScene(), ignoreSleeve=false) {
    const state = readSceneInitiativeState(scene);
    if (state.status !== "active")
        return { allowed: true, outsideEncounter: true, gmOverride: false, reason: "" };
    const ref = actorInitiativeRef(actor);
    const entry = initiativeEntryForActor(state, ref);
    if (!entry)
        return { allowed: false, outsideEncounter: false, gmOverride: false, reason: "Actor is not an encounter participant." };
    if (!state.activeActorRef)
        return { allowed: false, outsideEncounter: false, gmOverride: false, reason: "No encounter turn is currently active." };
    if (state.activeActorRef !== ref)
        return { allowed: false, outsideEncounter: false, gmOverride: false, reason: "It is not this actor's active turn." };
    const gmOverride = activeTurnIsGmOverride(state);
    const encounterStatus = participantEncounterStatus(state, ref);
    if (encounterStatus !== "active" && !gmOverride) {
        return { allowed: false, outsideEncounter: false, gmOverride, reason: `Actor is ${encounterStatus.replaceAll("-", " ")} and is out of the fight.` };
    }
    const activation = getActorActivationEligibility(actor);
    if (!activation.allowed && !gmOverride) {
        return { allowed: false, outsideEncounter: false, gmOverride, reason: activation.reason || "Actor cannot act right now." };
    }
    if(!ignoreSleeve&&dueSleeve49(actor,state,scene))return {allowed:false,outsideEncounter:false,gmOverride,reason:"Resolve Sleeve on Fire first (Conditions button)."};
    const rules = getActorConditionRules(actor);
    if (kind === "action") {
        if (!rules.canPerformActions)
            return { allowed: false, outsideEncounter: false, gmOverride, reason: "Actions are blocked by the actor's current conditions." };
        if (state.turn.actionUsed)
            return { allowed: false, outsideEncounter: false, gmOverride, reason: "The actor has already used an action this turn." };
    }
    else {
        if (!rules.canPerformManeuvers)
            return { allowed: false, outsideEncounter: false, gmOverride, reason: "Maneuvers are blocked by the actor's current conditions." };
        if (state.turn.maneuversUsed >= (rules.maxManeuvers??2))
            return { allowed: false, outsideEncounter: false, gmOverride, reason: "The actor has reached its maneuver limit this turn." };
    }
    return { allowed: true, outsideEncounter: false, gmOverride, reason: "" };
}
export function consumeAttackAction(actor,cost) {
    return dispatchInitiativeCommand("consumeAttackAction",[actorInitiativeRef(actor),cost],activeScene());
}
async function queued_consumeAttackAction(actor,cost,scene) {
    const state=readSceneInitiativeState(scene);
    if(state.activeActorRef!==actorInitiativeRef(actor))throw Error("Claim your turn before attacking.");
    return payAttack(actor,cost,scene,state,extra=>queued_consumeSceneEncounterAction(actor,scene,extra));
}
async function queued_consumeSceneEncounterAction(actor, scene = activeScene(), extra=0) {
    const eligibility = getSceneTurnActionEligibility(actor, "action", scene);
    const pending=scene?.getFlag?.(SYSTEM_ID,"maneuverPayment");
    if (!eligibility.allowed && !(pending?.pending&&pending.actorRef===actor.uuid&&pending.next?.turn.actionUsed))
        throw new Error(eligibility.reason || "This action is not legal in the current encounter state.");
    if (eligibility.outsideEncounter)
        return null;
    const current = readSceneInitiativeState(scene);
    const capability=getActorConditionRules(actor),next=pending?.pending?pending.next:spendTurnAction(current,actorInitiativeRef(actor),capability),cost=(game.genesysCriticalLifecycle?.actionStrain?.(actor)??0)+extra;
    return (cost||pending?.pending)?payManeuver({actor,scene,state:current,next,capability,costOverride:cost,forced:true,write:(value,flags)=>queued_writeSceneInitiativeState(value,scene,flags)}):queued_writeSceneInitiativeState(next,scene);
}
function claimFirstEligiblePopcornStarter(state) {
    if (state.mode !== "popcorn" || state.status !== "active" || state.activeActorRef || state.roundPhase === "end-round")
        return state;
    for (const entry of sortInitiativeEntries(state.entries)) {
        const actor = resolveInitiativeActorReference(entry.actorRef);
        if (!actor || !getActorActivationEligibility(actor).allowed)
            continue;
        try {
            return claimCurrentInitiativeSlot(state, entry.actorRef, entry.label, entry.side);
        }
        catch { /* Try the next eligible participant. */ }
    }
    return state;
}
export function pendingSceneSpecialActivations(scene = activeScene()) {
    return unresolvedExtraActivations(readSceneInitiativeState(scene));
}
export function subscribeInitiativeState(listener) {
    stateListeners.add(listener);
    return () => stateListeners.delete(listener);
}
function notifyStateListeners() {
    for (const listener of [...stateListeners]) {
        try {
            listener();
        }
        catch (error) {
            console.warn("genesys-vtt | Encounter state listener failed", error);
        }
    }
}
export function readSceneInitiativeState(scene = activeScene()) {
    if (!scene)
        return normalizeInitiativeState(fallbackState);
    const raw = scene?.getFlag?.(SYSTEM_ID, FLAG_KEY)
        ?? scene?.flags?.[SYSTEM_ID]?.[FLAG_KEY]
        ?? null;
    if(raw?.entries && Array.isArray(raw.entries) && game.user?.isGM){
        return normalizeInitiativeState({...raw,entries:raw.entries.map(entry=>{
            if(entry?.side!=='npc'||entry.actorRole)return entry;
            const actor=resolveInitiativeActorReference(entry.actorRef);
            if(!actor)return entry;
            if(protectedActor50(actor)){
                const role=privateInitiativeRole51(actor,scene);
                return role?{...entry,...role}:entry;
            }
            return {...entry,actorRole:actor.system?.role,extraActivations:actor.system?.extraActivations};
        })});
    }
    return raw ? normalizeInitiativeState(raw) : emptyInitiativeState(globalThis.game?.settings?.get?.(SYSTEM_ID,'initiative19')==='side-slots'?'side-slots':'popcorn');
}
async function queued_writeSceneInitiativeState(state, scene = activeScene(), extraFlags = null, verifyCommit = null) {
    if(!initiativeAuthority())throw Error("Active GM changed before saving. Review the encounter.");
    if(scene?.getFlag?.(SYSTEM_ID,'maneuverPayment')?.pending && !extraFlags?.maneuverPayment)throw Error('Resume the interrupted maneuver before changing initiative.');
    const normalized = nextInitiativeRevision(normalizeInitiativeState(state), readSceneInitiativeState(scene));
    if (!extraFlags) await game.genesysMagicEffects?.prepareTransition?.(scene, readSceneInitiativeState(scene), normalized);
    if(!initiativeAuthority())throw Error("Active GM changed before saving.");
    verifyCommit?.();
    const outward27=sceneLabels(normalized,resolveInitiativeActorReference,scene);
    if (extraFlags) {
        if (!scene?.update) throw Error("Atomic scene updates are required for Concentration.");
        await scene.update({[`flags.${SYSTEM_ID}.${FLAG_KEY}`]:outward27, ...Object.fromEntries(Object.entries(extraFlags).map(([key,value])=>[`flags.${SYSTEM_ID}.${key}`,value]))});
    } else if (scene?.setFlag)
        await scene.setFlag(SYSTEM_ID, FLAG_KEY, outward27);
    else if (scene) {
        scene.flags ??= {};
        scene.flags[SYSTEM_ID] ??= {};
        scene.flags[SYSTEM_ID][FLAG_KEY] = outward27;
    }
    fallbackState = normalized;
    if (normalized.activeActorRef) await game.genesysRunes?.beginTurn?.(resolveInitiativeActorReference(normalized.activeActorRef),normalized,scene);
    if (normalized.activeActorRef) await game.genesysCriticalLifecycle?.beginTurn?.(resolveInitiativeActorReference(normalized.activeActorRef),normalized,scene);
    if (normalized.activeActorRef) await game.genesysNpcAbilities?.beginTurn?.(resolveInitiativeActorReference(normalized.activeActorRef), normalized, scene);
    if (normalized.activeActorRef) await game.genesysHeroicLive?.beginTurn?.(resolveInitiativeActorReference(normalized.activeActorRef), normalized, scene);
    await rerenderAllRenderedCharacterSheets();
    notifyStateListeners();
    return normalized;
}
async function queued_resetSceneInitiative(scene = activeScene()) {
    const current = readSceneInitiativeState(scene);
    const result = await queued_writeSceneInitiativeState({...emptyInitiativeState(game.settings?.get?.(SYSTEM_ID,'initiative19')==='side-slots'?'side-slots':'popcorn'),revision:current.revision}, scene);
    await endRuleEncounter(scene);
    await scene.setFlag?.(SYSTEM_ID,'prepare18',String(Date.now()));
    return result;
}
async function queued_setSceneInitiativeMode(mode, scene = activeScene()) {
    return queued_writeSceneInitiativeState(setInitiativeMode(readSceneInitiativeState(scene), mode), scene);
}
async function queued_rollActorInitiative(actor, side, skill, scene = activeScene()) {
    const current = readSceneInitiativeState(scene);
    const prior=current.entries.find(e=>e.actorRef===actorInitiativeRef(actor));
    if(current.status!=="collecting" && !(current.status==="active" && prior?.pendingRoll))
        throw Error("Join the encounter before rolling initiative.");
    if(!["cool","vigilance"].includes(skill))throw Error("Choose Cool or Vigilance.");
    if(prior)side=prior.side;
    if(!['pc','npc'].includes(side))throw Error('Choose a participant side.');
    const privateNpc=protectedActor50(actor);
    if(privateNpc&&(!prior?.pendingRoll||side!=='npc'))throw Error('Protected initiative requires an active GM invitation.');
    const prepared = privateNpc?preparedInitiative51(actor,scene,skill):prepareActorSkillEngineCheck(actor, skill, { mode: "standard", difficulty: 0 });
    const verify=privateNpc?()=>{
        const latest=readSceneInitiativeState(scene);
        if(latest.revision!==current.revision||latest.entries.find(e=>e.actorRef===actorInitiativeRef(actor))?.pendingRoll!==prior.pendingRoll)
            throw Error('Private initiative request changed.');
        verifyInitiative51(prepared.profile,actor,scene);
    }:null;
    verify?.();
    const pool=(await consumeNarrativeDiceForActor(actor,prepared.check.construction.pool)).pool;
    verify?.();
    const result = rollNarrativePool(pool);
    const entry = initiativeEntryFromRoll({
        actorRef: actorInitiativeRef(actor),
        label: label27(actor),
        side,
        skill,
        result,
        actorRole: privateNpc?prepared.profile.role:actor?.system?.role,
        extraActivations: privateNpc?prepared.profile.extraActivations:actor?.system?.extraActivations
    });
    const state = await queued_writeSceneInitiativeState(upsertInitiativeParticipant(current, entry), scene,null,verify);
    if(!prior)await announceJoin(entry);
    const totalActivations = state.activationEntitlements.filter((row) => row.actorRef === entry.actorRef && row.kind !== "gm-override").length || 1;
    const content=resultToChatHtml(result,{actor,title:'Initiative · '+(skill==='cool'?'Cool':'Vigilance'),
        subtitle:side.toUpperCase(),trace:prepared.check.construction.trace,
        initiative:true});
    await postRollChat({ content, speaker: { alias: actor?.name ?? "Initiative" } }, result, false, {actor,title:"Initiative",kind:"initiative",protected27:privateNpc});
    if (side === "npc" && totalActivations > 1 && game?.user?.isGM) {
        if(privateActor(actor)){
            const content='<p>'+escapeHtml(actor.name)+' · GM · Activations: '+totalActivations+'</p>';
            gmCard(content);await (await import('./visibility32.js')).secret32(content,'Gamemaster');
            return {state,result,prepared}
        }
        const recipients = foundry.documents.ChatMessage.getWhisperRecipients?.("GM") ?? [];
        await createGenesysChat({
            content: `<section class="genesys-initiative-roll genesys-gm-only"><p><strong>${escapeHtml(actor?.name ?? "Nemesis")} — GM Activation Budget</strong></p><p>Activation 1/${totalActivations}: Base Activation</p><p>Activation 2/${totalActivations}: Nemesis Extra Activation</p></section>`,
            speaker: { alias: actor?.name ?? "Initiative" },
            whisper: recipients.map((user) => user.id ?? user)
        });
    }
    return { state, result, prepared };
}
async function queued_startSceneInitiative(scene = activeScene()) {
    const current = readSceneInitiativeState(scene);
    if(current.entries.some(e=>e.pendingRoll))throw Error("Roll initiative for the waiting participants first.");
    let next = startInitiativeEncounter(current);
    if (current.status !== "active" && next.status === "active")
        await startNewRuleEncounter(scene);
    if (next.mode === "popcorn") {
        // The domain layer knows who won initiative, but the Foundry service owns live Actor eligibility.
        // Always re-resolve the opening turn here so the highest eligible initiative result starts.
        if (next.activeActorRef)
            next = unclaimInitiativeTurn(next);
        next = claimFirstEligiblePopcornStarter(next);
    }
    return queued_writeSceneInitiativeState(next, scene);
}
async function queued_startNextSceneInitiativeRound(options = {}, scene = activeScene()) {
    let current = readSceneInitiativeState(scene);
    const pending = unresolvedExtraActivations(current);
    if (pending.length && options.waivePendingSpecials) {
        for (const row of pending)
            current = waiveInitiativeActivation(current, row.id);
    }
    let next = startNextInitiativeRound(current, Boolean(options.waivePendingSpecials));
    await game.genesysCriticalLifecycle?.finishRound?.(scene,current);
    if (next.mode === "popcorn") {
        if (next.activeActorRef)
            next = unclaimInitiativeTurn(next);
        next = claimFirstEligiblePopcornStarter(next);
    }
    return queued_writeSceneInitiativeState(next, scene);
}
async function queued_waiveSceneInitiativeActivation(activationId, scene = activeScene()) {
    return queued_writeSceneInitiativeState(waiveInitiativeActivation(readSceneInitiativeState(scene), activationId), scene);
}
async function queued_restoreSceneInitiativeActivation(activationId, scene = activeScene()) {
    return queued_writeSceneInitiativeState(restoreInitiativeActivation(readSceneInitiativeState(scene), activationId), scene);
}
async function queued_endSceneInitiativeEncounter(scene = activeScene()) {
    const current = readSceneInitiativeState(scene);
    if (current.status === "active" && scene?.setFlag) {
        const id = scene.getFlag(SYSTEM_ID, "ruleEncounterId") || foundry.utils.randomID();
        await scene.setFlag(SYSTEM_ID, "recoveryEncounterId", id);
    }
    const next = await queued_writeSceneInitiativeState(endInitiativeEncounter(current), scene);
    await endRuleEncounter(scene);
    return next;
}
function entryForActorOrThrow(state, actor) {
    const ref = actorInitiativeRef(actor);
    const entry = initiativeEntryForActor(state, ref);
    if (!entry)
        throw new Error(`${actor?.name ?? "Actor"} has not rolled initiative in this encounter.`);
    return { ref, entry };
}
async function queued_claimSceneInitiativeSlot(actor, scene = activeScene()) {
    requireActorCanActivate(actor);
    const current = readSceneInitiativeState(scene);
    const { ref, entry } = entryForActorOrThrow(current, actor);
    if(game.genesysCriticalLifecycle?.slowedDownBlock?.(actor,current,entry.side))throw Error("Slowed Down: use the last allied initiative slot for your next turn.");
    return queued_writeSceneInitiativeState(claimCurrentInitiativeSlot(current, ref, label27(actor), entry.side), scene);
}
async function queued_forceClaimSceneInitiativeActor(actorRef, scene = activeScene()) {
    const current = readSceneInitiativeState(scene);
    const entry = initiativeEntryForActor(current, actorRef);
    if (!entry)
        throw new Error("Encounter participant not found.");
    const actor = resolveInitiativeActorReference(actorRef);
    const mustOverride = !actor || !getActorActivationEligibility(actor).allowed;
    return queued_writeSceneInitiativeState(forceClaimInitiativeActor(current, actorRef, entry.label, mustOverride), scene);
}
async function queued_claimSceneInitiativeActivation(activationId, scene = activeScene()) {
    const current = readSceneInitiativeState(scene);
    const activation = current.activationEntitlements.find((row) => row.id === activationId);
    if (!activation)
        throw new Error("Activation entitlement not found.");
    const actor = resolveInitiativeActorReference(activation.actorRef);
    if (!actor)
        throw new Error("Encounter Actor could not be resolved.");
    requireActorCanActivate(actor);
    const side=current.entries?.find(row=>row.actorRef===activation.actorRef)?.side??activation.side;
    if(game.genesysCriticalLifecycle?.slowedDownBlock?.(actor,current,side))throw Error("Slowed Down: use the last allied initiative slot for your next turn.");
    return queued_writeSceneInitiativeState(forceClaimInitiativeActivation(current, activationId), scene);
}
async function queued_forceClaimSceneInitiativeActivation(activationId, scene = activeScene()) {
    return queued_writeSceneInitiativeState(forceClaimInitiativeActivation(readSceneInitiativeState(scene), activationId), scene);
}
async function queued_unclaimSceneInitiative(scene = activeScene()) {
    return queued_writeSceneInitiativeState(unclaimInitiativeTurn(readSceneInitiativeState(scene)), scene);
}
async function queued_markSceneActorActed(actorRef, scene = activeScene()) {
    return queued_writeSceneInitiativeState(markInitiativeActorActed(readSceneInitiativeState(scene), actorRef), scene);
}
async function queued_markSceneActorUnacted(actorRef, scene = activeScene()) {
    return queued_writeSceneInitiativeState(markInitiativeActorUnacted(readSceneInitiativeState(scene), actorRef), scene);
}
async function queued_setSceneParticipantStatus(actorRef, status, scene = activeScene()) {
    return queued_writeSceneInitiativeState(setInitiativeParticipantStatus(readSceneInitiativeState(scene), actorRef, status), scene);
}
export function getSceneEncounterOutcome(scene = activeScene()) {
    return encounterOutcome(readSceneInitiativeState(scene));
}
async function queued_setSceneSlotSide(index, side, scene = activeScene()) {
    return queued_writeSceneInitiativeState(setInitiativeSlotSide(readSceneInitiativeState(scene), index, side), scene);
}
async function queued_moveSceneSlot(index, delta, scene = activeScene()) {
    return queued_writeSceneInitiativeState(moveInitiativeSlot(readSceneInitiativeState(scene), index, delta), scene);
}
async function queued_rewindSceneInitiativeTurn(scene = activeScene()) {
    return queued_writeSceneInitiativeState(rewindInitiativeTurn(readSceneInitiativeState(scene)), scene);
}
async function queued_adjustSceneInitiativeRound(delta, scene = activeScene()) {
    return queued_writeSceneInitiativeState(adjustInitiativeRound(readSceneInitiativeState(scene), delta), scene);
}
async function queued_useSceneTurnAction(actor, scene = activeScene()) {
    const eligibility = getSceneTurnActionEligibility(actor, "action", scene);
    const pending=scene?.getFlag?.(SYSTEM_ID,"maneuverPayment");
    if (!eligibility.allowed && !(pending?.pending&&pending.actorRef===actor.uuid&&pending.next?.turn.actionUsed))
        throw new Error(eligibility.reason || "Action is blocked.");
    const current = readSceneInitiativeState(scene);
    const capability=getActorConditionRules(actor),next=pending?.pending?pending.next:spendTurnAction(current,actorInitiativeRef(actor),capability),cost=game.genesysCriticalLifecycle?.actionStrain?.(actor)??0;
    return (cost||pending?.pending)?payManeuver({actor,scene,state:current,next,capability,costOverride:cost,forced:true,write:(value,flags)=>queued_writeSceneInitiativeState(value,scene,flags)}):queued_writeSceneInitiativeState(next,scene);
}
async function queued_useSceneTurnManeuver(actor, scene = activeScene()) {
    const eligibility = getSceneTurnActionEligibility(actor, "maneuver", scene);
    const pending=scene.getFlag(SYSTEM_ID,'maneuverPayment');
    if (!eligibility.allowed && !(pending?.pending && pending.actorRef===actor.uuid))
        throw new Error(eligibility.reason || "Maneuver is blocked.");
    const current = readSceneInitiativeState(scene),capability=getActorConditionRules(actor);
    const next=pending?.pending?pending.next:spendTurnManeuver(current, actorInitiativeRef(actor), capability);
    return payManeuver({actor,scene,state:current,next,capability,write:(value,flags)=>queued_writeSceneInitiativeState(value,scene,flags)});
}
async function queued_exchangeActionForManeuver(actor,scene=activeScene()){
 const action=getSceneTurnActionEligibility(actor,'action',scene),maneuver=getSceneTurnActionEligibility(actor,'maneuver',scene);
 if(!action.allowed||!maneuver.allowed)throw Error(action.reason||maneuver.reason||'Action exchange is blocked.');
 const rules=getActorConditionRules(actor),current=readSceneInitiativeState(scene);
 const next=spendTurnManeuver(spendTurnAction(current,actorInitiativeRef(actor),rules),actorInitiativeRef(actor),rules);
 return queued_writeSceneInitiativeState(next,scene);
}
async function queued_disengageActor(actor,options,scene){
 if(!game.user?.isGM||options?.confirmed!==true)throw Error('GM must confirm engagements and Grapple applicability.');
 const current=readSceneInitiativeState(scene),rules=getActorConditionRules(actor),ref=actorInitiativeRef(actor);
 const eligibility=getSceneTurnActionEligibility(actor,'maneuver',scene);
 if(!eligibility.allowed&&!(options.tumble&&current.activeActorRef===ref&&rules.canPerformManeuvers&&current.status==='active'))throw Error(eligibility.reason);
 const round=`${scene.getFlag(SYSTEM_ID,'ruleEncounterId')}:${current.round}`,used=scene.getFlag(SYSTEM_ID,'tumbleUsage')??{};
 const plan=disengagementPlan({grapple:options.grapple===true,tumble:options.tumble===true,tumbleAvailable:talentRank(actor,'terrinoth-talent:tumble')>0&&used[ref]!==round,maneuversUsed:current.turn.maneuversUsed,maxManeuvers:rules.maxManeuvers??2});
 let next=current;for(let i=0;i<plan.maneuvers;i++)next=spendTurnManeuver(next,ref,rules);
 const engagements=scene.getFlag(SYSTEM_ID,'engagements')??[];
 const flags={engagements:engagements.filter(pair=>!pair.includes(ref)),...(plan.strain?{tumbleUsage:{...used,[ref]:round}}:{})};
 return payManeuver({actor,scene,state:current,next,capability:rules,costOverride:plan.strain||null,extraFlags:flags,write:(value,extra)=>queued_writeSceneInitiativeState(value,scene,extra)});
}
export function disengageActor(actor,options,scene=activeScene()){
 return dispatchInitiativeCommand('disengageActor',[actorInitiativeRef(actor),options],scene);
}
function conditionTurnIdentity(state, scene) {
    const encounter = `${scene.id}:${scene.getFlag(SYSTEM_ID, 'ruleEncounterId') ?? ''}`;
    return {encounter, key: `${state.round}:${state.turnNumber}:${state.activeActivationId}:${state.activeActorRef}`};
}
async function queued_endSceneInitiativeTurn(actor, scene = activeScene()) {
    const current = readSceneInitiativeState(scene);
    const ref = actorInitiativeRef(actor);
    if (current.activeActorRef !== ref)
        throw new Error(`${actor?.name ?? "Actor"} does not own the active encounter turn.`);
    if(dueSleeve49(actor,current,scene))throw Error("Resolve Sleeve on Fire before ending the turn.");
    await game.genesysHeroicLive?.finishTurn(actor, current, scene);
    await game.genesysConsumables?.finishTurn?.(actor,current,scene);
    await game.genesysRunes?.finishTurn?.(actor,current,scene);
    await game.genesysCriticalLifecycle?.finishTurn?.(actor,current,scene);
    await advanceActorTurnConditions(actor, conditionTurnIdentity(current, scene));
    return queued_writeSceneInitiativeState(completeCurrentInitiativeSlot(current, ref), scene);
}
async function queued_forceEndCurrentSceneTurn(scene = activeScene()) {
    const state = readSceneInitiativeState(scene);
    if (!state.activeActorRef)
        throw new Error("No active actor to end.");
    const actor = resolveInitiativeActorReference(state.activeActorRef);
    if (actor) {
        for(let due=dueSleeve49(actor,state,scene);due;due=dueSleeve49(actor,state,scene))await commitHeat49(actor,due,state,scene,"accept");
        await game.genesysHeroicLive?.finishTurn(actor, state, scene);
        await game.genesysConsumables?.finishTurn?.(actor,state,scene);
        await game.genesysRunes?.finishTurn?.(actor,state,scene);
        await game.genesysCriticalLifecycle?.finishTurn?.(actor,state,scene);
        await advanceActorTurnConditions(actor, conditionTurnIdentity(state, scene));
    }
    return queued_writeSceneInitiativeState(completeCurrentInitiativeSlot(state, state.activeActorRef), scene);
}
export function getInitiativeSheetContext(actor, scene = activeScene()) {
    const state = readSceneInitiativeState(scene);
    const ref = actorInitiativeRef(actor);
    const entry = initiativeEntryForActor(state, ref);
    const currentSlot = currentInitiativeSlot(state);
    const eligibility = entry ? canClaimCurrentSlot(state, ref, entry.side) : { allowed: false, reason: "Roll initiative first." };
    const conditionRules = getActorConditionRules(actor);
    const activationEligibility = getActorActivationEligibility(actor);
    const actionEligibility = getSceneTurnActionEligibility(actor, "action", scene);
    const maneuverEligibility = getSceneTurnActionEligibility(actor, "maneuver", scene);
    const isActiveActor = state.activeActorRef === ref;
    const defaultSide = actor?.hasPlayerOwner ? "pc" : "npc";
    const selectedSide = entry?.side ?? defaultSide;
    const selectedSkill = entry?.skill ?? "vigilance";
    const encounterStatus = entry?.encounterStatus ?? "active";
    const actorActivations = state.activationEntitlements.filter((row) => row.actorRef === ref && row.kind !== "gm-override");
    const usedActivations = actorActivations.filter((row) => row.used).length;
    const activationTotal = actorActivations.length || Math.max(1, 1 + Number(entry?.extraActivations ?? 0));
    return {
        mode: state.mode,
        modeLabel: state.mode === "popcorn" ? "Popcorn Initiative" : "Core Side Slots",
        status: state.status,
        collecting: state.status === "collecting",
        active: state.status === "active",
        ended: state.status === "ended",
        round: state.round,
        turnNumber: game?.user?.isGM ? state.turnNumber : Math.min(state.turnNumber, Math.max(1, state.entries.length)),
        totalTurns: game?.user?.isGM ? (state.activationEntitlements.length || state.entries.length) : state.entries.length,
        activeSlotIndex: state.activeSlotIndex,
        currentSlotNumber: currentSlot ? state.activeSlotIndex + 1 : state.turnNumber,
        currentSlot,
        currentSideLabel: currentSlot?.side?.toUpperCase?.() ?? (state.mode === "popcorn" ? "ANY" : "—"),
        activeActorLabel: state.activeActorLabel || "—",
        participant: entry,
        hasRolled: Boolean(entry),
        encounterStatus,
        activationUsedCount: usedActivations,
        activationTotalCount: activationTotal,
        activationCounterLabel: `${Math.min(activationTotal, usedActivations + (isActiveActor ? 1 : 0))}/${activationTotal}`,
        selectedSide,
        sidePcSelected: selectedSide === "pc",
        sideNpcSelected: selectedSide === "npc",
        selectedSkill,
        skillCoolSelected: selectedSkill === "cool",
        skillVigilanceSelected: selectedSkill === "vigilance",
        canClaim: Boolean(entry && eligibility.allowed && activationEligibility.allowed),
        claimReason: activationEligibility.allowed ? eligibility.reason : activationEligibility.reason,
        incapacitated: activationEligibility.incapacitated,
        isActiveActor,
        actionBlocked: isActiveActor && !actionEligibility.allowed,
        maneuverBlocked: isActiveActor && !maneuverEligibility.allowed,
        actionBlockedReason: actionEligibility.reason,
        maneuverBlockedReason: maneuverEligibility.reason,
        actionUsed: state.turn.actionUsed,
        maneuversUsed: state.turn.maneuversUsed,
        canUseAction: isActiveActor && actionEligibility.allowed,
        canUseManeuver: isActiveActor && maneuverEligibility.allowed,
        conditionRules
    };
}
export function initiativeDebug(scene = activeScene()) {
    return readSceneInitiativeState(scene);
}
async function queued_addSceneInitiativeParticipant(actor, side, skill = "vigilance", scene = activeScene()) {
    if (!actor)
        throw new Error("Actor is required.");
    const current = readSceneInitiativeState(scene);
    if(current.status==="ended"||current.roundPhase==="end-round")throw Error("Join during preparation or an active round.");
    if(current.entries.some(e=>e.actorRef===actorInitiativeRef(actor)))throw Error("Already in this encounter.");
    const resolvedSide = side ?? (actor?.system?.role==="pc"||(!actor?.system?.role&&actor?.hasPlayerOwner) ? "pc" : "npc");
    const entry = initiativeEntryFromRoll({
        actorRef: actorInitiativeRef(actor),
        label: label27(actor),
        side: resolvedSide,
        skill,
        result: { net: { success: 0, failure: 0, advantage: 0, threat: 0, triumph: 0, despair: 0 } },
        actorRole: actor?.system?.role,
        extraActivations: actor?.system?.extraActivations
    });
    entry.pendingRoll=foundry.utils.randomID();
    const saved=await queued_writeSceneInitiativeState(upsertInitiativeParticipant(current, entry), scene);
    await announceJoin(entry);
    return saved;
}
async function announceJoin(entry){
    try{await createGenesysChat({speaker:{alias:"Encounter"},content:'<section class="gv-joined"><b>'+escapeHtml(entry.label)+'</b> joined the encounter.</section>'});}
    catch{ui.notifications.warn("Participant added, but the join message could not be posted.");}
}
async function queued_removeSceneInitiativeParticipant(actorRef, scene = activeScene()) {
    return queued_writeSceneInitiativeState(removeInitiativeParticipant(readSceneInitiativeState(scene), actorRef), scene);
}
//# sourceMappingURL=initiative-service.js.map
export function consumeSceneEncounterAction(actor, scene = activeScene()) {
    return dispatchInitiativeCommand("consumeSceneEncounterAction", [actorInitiativeRef(actor)], scene);
}

export function writeSceneInitiativeState(state, scene = activeScene()) {
    return dispatchInitiativeCommand("writeSceneInitiativeState", [state], scene);
}

export function resetSceneInitiative(scene = activeScene()) {
    return dispatchInitiativeCommand("resetSceneInitiative", [], scene);
}

export function setSceneInitiativeMode(mode, scene = activeScene()) {
    return dispatchInitiativeCommand("setSceneInitiativeMode", [mode], scene);
}

export function rollActorInitiative(actor, side, skill, scene = activeScene()) {
    return dispatchInitiativeCommand("rollActorInitiative", [actorInitiativeRef(actor), side, skill], scene);
}

export function startSceneInitiative(scene = activeScene()) {
    return dispatchInitiativeCommand("startSceneInitiative", [], scene);
}

export function startNextSceneInitiativeRound(options = {}, scene = activeScene()) {
    return dispatchInitiativeCommand("startNextSceneInitiativeRound", [options], scene);
}

export function waiveSceneInitiativeActivation(activationId, scene = activeScene()) {
    return dispatchInitiativeCommand("waiveSceneInitiativeActivation", [activationId], scene);
}

export function restoreSceneInitiativeActivation(activationId, scene = activeScene()) {
    return dispatchInitiativeCommand("restoreSceneInitiativeActivation", [activationId], scene);
}

export function endSceneInitiativeEncounter(scene = activeScene()) {
    return dispatchInitiativeCommand("endSceneInitiativeEncounter", [], scene);
}

export function claimSceneInitiativeSlot(actor, scene = activeScene()) {
    return dispatchInitiativeCommand("claimSceneInitiativeSlot", [actorInitiativeRef(actor)], scene);
}

export function forceClaimSceneInitiativeActor(actorRef, scene = activeScene()) {
    return dispatchInitiativeCommand("forceClaimSceneInitiativeActor", [actorRef], scene);
}

export function claimSceneInitiativeActivation(activationId, scene = activeScene()) {
    return dispatchInitiativeCommand("claimSceneInitiativeActivation", [activationId], scene);
}

export function forceClaimSceneInitiativeActivation(activationId, scene = activeScene()) {
    return dispatchInitiativeCommand("forceClaimSceneInitiativeActivation", [activationId], scene);
}

export function unclaimSceneInitiative(scene = activeScene()) {
    return dispatchInitiativeCommand("unclaimSceneInitiative", [], scene);
}

export function markSceneActorActed(actorRef, scene = activeScene()) {
    return dispatchInitiativeCommand("markSceneActorActed", [actorRef], scene);
}

export function markSceneActorUnacted(actorRef, scene = activeScene()) {
    return dispatchInitiativeCommand("markSceneActorUnacted", [actorRef], scene);
}

export function setSceneParticipantStatus(actorRef, status, scene = activeScene()) {
    return dispatchInitiativeCommand("setSceneParticipantStatus", [actorRef, status], scene);
}

export function setSceneSlotSide(index, side, scene = activeScene()) {
    return dispatchInitiativeCommand("setSceneSlotSide", [index, side], scene);
}

export function moveSceneSlot(index, delta, scene = activeScene()) {
    return dispatchInitiativeCommand("moveSceneSlot", [index, delta], scene);
}

export function rewindSceneInitiativeTurn(scene = activeScene()) {
    return dispatchInitiativeCommand("rewindSceneInitiativeTurn", [], scene);
}

export function adjustSceneInitiativeRound(delta, scene = activeScene()) {
    return dispatchInitiativeCommand("adjustSceneInitiativeRound", [delta], scene);
}

export function useSceneTurnAction(actor, scene = activeScene()) {
    return dispatchInitiativeCommand("useSceneTurnAction", [actorInitiativeRef(actor)], scene);
}

export function useSceneTurnManeuver(actor, scene = activeScene()) {
    return dispatchInitiativeCommand("useSceneTurnManeuver", [actorInitiativeRef(actor)], scene);
}

export function exchangeActionForManeuver(actor,scene=activeScene()){
 return dispatchInitiativeCommand('exchangeActionForManeuver',[actorInitiativeRef(actor)],scene);
}
export function endSceneInitiativeTurn(actor, scene = activeScene()) {
    return dispatchInitiativeCommand("endSceneInitiativeTurn", [actorInitiativeRef(actor)], scene);
}

export function forceEndCurrentSceneTurn(scene = activeScene()) {
    return dispatchInitiativeCommand("forceEndCurrentSceneTurn", [], scene);
}

export function addSceneInitiativeParticipant(actor, side, skill = "vigilance", scene = activeScene()) {
    return dispatchInitiativeCommand("addSceneInitiativeParticipant", [actorInitiativeRef(actor), side, skill], scene);
}

export function removeSceneInitiativeParticipant(actorRef, scene = activeScene()) {
    return dispatchInitiativeCommand("removeSceneInitiativeParticipant", [actorRef], scene);
}

export function recoverSceneTurn(expectedKey, scene = activeScene()) {
    return dispatchInitiativeCommand('recoverSceneTurn', [expectedKey], scene);
}
async function queued_recoverSceneTurn(expectedKey, scene) {
    const state=readSceneInitiativeState(scene);
    const actor=resolveInitiativeActorReference(state.activeActorRef);
    if(getTurnRecovery(state,actor,scene)?.key!==expectedKey)throw Error('Recovery turn changed. Reopen Encounter Tracker and review the current turn.');
    return queued_endSceneInitiativeTurn(actor,scene);
}
export function concentrateSceneSpells(actor, scene = activeScene()) {
    return dispatchInitiativeCommand('concentrateSceneSpells', [actorInitiativeRef(actor)], scene);
}
async function queued_concentrateSceneSpells(actor, scene) {
    if (!game.genesysMagicEffects?.concentrateAuthoritative) throw Error('Concentration service unavailable.');
    return game.genesysMagicEffects.concentrateAuthoritative(actor, scene, {
        read:()=>readSceneInitiativeState(scene),
        pay:journal=>{
            const eligibility=getSceneTurnActionEligibility(actor, 'maneuver', scene);
            const pending=scene.getFlag(SYSTEM_ID,'maneuverPayment');
            if(!eligibility.allowed && !(pending?.pending&&pending.actorRef===actor.uuid))throw Error(eligibility.reason || 'Maneuver is blocked.');
            const current=readSceneInitiativeState(scene),capability=getActorConditionRules(actor);
            const next=pending?.pending?pending.next:spendTurnManeuver(current,actorInitiativeRef(actor),capability);
            return payManeuver({actor,scene,state:current,next,capability,extraFlags:{magicConcentrationJournal:journal},write:(value,flags)=>queued_writeSceneInitiativeState(value,scene,flags)});
        }
    });
}
export function resolveSceneRenewal(actor, skill, activationId, scene = activeScene()) {
    return dispatchInitiativeCommand('resolveSceneRenewal', [actorInitiativeRef(actor), skill, activationId], scene);
}
async function queued_resolveSceneRenewal(actor, skill, activationId, scene) {
    if (!['cool','vigilance'].includes(skill)) throw Error('Choose Cool or Vigilance.');
    if(actor.getFlag(SYSTEM_ID,'heroicTiming')?.activationId!==activationId)throw Error('Heroic activation changed. Reopen Renewal.');
    return resolveRenewal(actor, {scene, isGM:initiativeAuthority, read:()=>readSceneInitiativeState(scene), write:next=>queued_writeSceneInitiativeState(next,scene), choose:async()=>skill,
        roll:chosen=>rollNarrativePool(prepareActorSkillEngineCheck(actor,chosen,{mode:'standard',difficulty:0}).check.construction.pool)});
}
export function executeSceneTalent(actor, sourceId, ruleId, scene = activeScene()) {
    return dispatchInitiativeCommand('executeSceneTalent', [actorInitiativeRef(actor),sourceId,ruleId], scene);
}
async function queued_executeSceneTalent(actor, sourceId, ruleId, scene) {
    if(!game.genesysRules?.talents?.executeAuthoritative)throw Error('Talent service unavailable.');
    return game.genesysRules.talents.executeAuthoritative(actor,sourceId,ruleId,scene);
}
export function resolveSceneFear(actor, options, scene = activeScene()) {
    const {key,sources,boost,setback,confirmed}=options;
    return dispatchInitiativeCommand('resolveSceneFear',[actorInitiativeRef(actor),{key,sources,boost,setback,confirmed}],scene);
}
async function queued_resolveSceneFear(actor, options, scene) {
    if(!initiativeAuthority())throw Error('The active GM resolves fear.');
    if(!game.genesysFear)throw Error('Fear service unavailable.');
    return game.genesysFear.resolveFearAuthoritative(actor,options,scene);
}
export function resolveSceneMedicalCare(actor, options, scene=activeScene()) {
 const {key,medicRef,equipped,confirmed,episode}=options;
 return dispatchInitiativeCommand('resolveSceneMedicalCare',[actorInitiativeRef(actor),{key,medicRef,equipped,confirmed,episode}],scene);
}
async function queued_resolveSceneMedicalCare(actor,options,scene){
 if(!initiativeAuthority())throw Error('Active GM required.');
 return game.genesysMedicalCare.applyMedicalCare(actor,options,scene);
}
export function resolveScenePainkiller(actor, options, scene=activeScene()) {
 const {revision,providerRef,operation,confirmed}=options;
 return dispatchInitiativeCommand('resolveScenePainkiller',[actorInitiativeRef(actor),{revision,providerRef,operation,confirmed}],scene);
}
async function queued_resolveScenePainkiller(actor,options,scene){
 if(!initiativeAuthority())throw Error('Active GM required.');
 return game.genesysPainkillers.applyPainkiller(actor,options,scene);
}
export function resolveSceneCriticalRecovery(actor, options, scene=activeScene()) {
 const {injuryId,medicRef,method,week,equipped,confirmed}=options;
 return dispatchInitiativeCommand('resolveSceneCriticalRecovery',[actorInitiativeRef(actor),{injuryId,medicRef,method,week,equipped,confirmed}],scene);
}
async function queued_resolveSceneCriticalRecovery(actor,options,scene){
 if(!initiativeAuthority())throw Error('Active GM required.');
 return game.genesysCriticalRecovery.applyCriticalRecovery(actor,options,scene);
}
export function send37(name,actor,request){
    return dispatchInitiativeCommand(name,[actorInitiativeRef(actor),request],activeScene());
}
const commandRegistry = {
    itemVitality2052:{run:async(actor,request,scene)=>(await import('./item-runtime-v2052.js')).activateVitality(actor,request,scene),argc:2,actor:true},
    attack37:{argc:2,actor:true},
    spend37:{argc:2,actor:true},
    resolveSceneCriticalRecovery:{run:queued_resolveSceneCriticalRecovery,argc:2,actor:true},
    resolveScenePainkiller:{run:queued_resolveScenePainkiller,argc:2,actor:true},
    resolveSceneMedicalCare:{run:queued_resolveSceneMedicalCare,argc:2,actor:true},
    resolveSceneFear:{run:queued_resolveSceneFear,argc:2,actor:true},
    executeSceneTalent:{run:queued_executeSceneTalent,argc:3,actor:true},
    concentrateSceneSpells: {run:queued_concentrateSceneSpells, argc:1, actor:true},
    resolveSceneRenewal: {run:queued_resolveSceneRenewal, argc:3, actor:true},
    recoverSceneTurn: {run: queued_recoverSceneTurn, argc: 1, actor: false},
    removeSceneInitiativeParticipant: {run: queued_removeSceneInitiativeParticipant, argc: 1, actor: false},
    joinPopcorn: {run: async(actor,scene)=>{
        if(actor.type!=="character" || (actor.system?.role??(actor.hasPlayerOwner?"pc":"npc"))!=="pc")throw Error("Join with a player character.");
        return queued_addSceneInitiativeParticipant(actor,"pc","vigilance",scene);
    },argc:1,actor:true},
    addSceneInitiativeParticipant: {run: queued_addSceneInitiativeParticipant, argc: 3, actor: true},
    forceEndCurrentSceneTurn: {run: queued_forceEndCurrentSceneTurn, argc: 0, actor: false},
    endSceneInitiativeTurn: {run: queued_endSceneInitiativeTurn, argc: 1, actor: true},
    disengageActor: {run:queued_disengageActor,argc:2,actor:true,gmOnly:true},
    exchangeActionForManeuver: {run: queued_exchangeActionForManeuver, argc:1, actor:true},
    standUp: {run: queued_standUp, argc: 2, actor: true},
    condition49:{run:queued_condition49,argc:2,actor:true},
    drinkPotion50:{run:queued_drinkPotion50,argc:2,actor:true},
    changeEquipment: {run: queued_changeEquipment, argc: 3, actor: true},
    useSceneTurnManeuver: {run: queued_useSceneTurnManeuver, argc: 1, actor: true},
    useSceneTurnAction: {run: queued_useSceneTurnAction, argc: 1, actor: true},
    adjustSceneInitiativeRound: {run: queued_adjustSceneInitiativeRound, argc: 1, actor: false},
    rewindSceneInitiativeTurn: {run: queued_rewindSceneInitiativeTurn, argc: 0, actor: false},
    moveSceneSlot: {run: queued_moveSceneSlot, argc: 2, actor: false},
    setSceneSlotSide: {run: queued_setSceneSlotSide, argc: 2, actor: false},
    setSceneParticipantStatus: {run: queued_setSceneParticipantStatus, argc: 2, actor: false},
    markSceneActorUnacted: {run: queued_markSceneActorUnacted, argc: 1, actor: false},
    markSceneActorActed: {run: queued_markSceneActorActed, argc: 1, actor: false},
    unclaimSceneInitiative: {run: queued_unclaimSceneInitiative, argc: 0, actor: false},
    forceClaimSceneInitiativeActivation: {run: queued_forceClaimSceneInitiativeActivation, argc: 1, actor: false},
    claimSceneInitiativeActivation: {run: queued_claimSceneInitiativeActivation, argc: 1, actor: false},
    forceClaimSceneInitiativeActor: {run: queued_forceClaimSceneInitiativeActor, argc: 1, actor: false},
    claimSceneInitiativeSlot: {run: queued_claimSceneInitiativeSlot, argc: 1, actor: true},
    endSceneInitiativeEncounter: {run: queued_endSceneInitiativeEncounter, argc: 0, actor: false},
    restoreSceneInitiativeActivation: {run: queued_restoreSceneInitiativeActivation, argc: 1, actor: false},
    waiveSceneInitiativeActivation: {run: queued_waiveSceneInitiativeActivation, argc: 1, actor: false},
    startNextSceneInitiativeRound: {run: queued_startNextSceneInitiativeRound, argc: 1, actor: false},
    startSceneInitiative: {run: queued_startSceneInitiative, argc: 0, actor: false},
    rollActorInitiative: {run: queued_rollActorInitiative, argc: 3, actor: true},
    setSceneInitiativeMode: {run: queued_setSceneInitiativeMode, argc: 1, actor: false},
    resetSceneInitiative: {run: queued_resetSceneInitiative, argc: 0, actor: false},
    writeSceneInitiativeState: {run: queued_writeSceneInitiativeState, argc: 1, actor: false},
    protectedMelee30: {argc:3,actor:true},
    consumeAttackAction: {run: queued_consumeAttackAction, argc: 2, actor: true},
    consumeSceneEncounterAction: {run: queued_consumeSceneEncounterAction, argc: 1, actor: true}
};
function initiativeAuthority() {return game.user?.isGM && game.users.activeGM?.id===game.user.id;}
function executeInitiativeCommand(request,userId) {
    const scene=game.scenes.get(request.sceneId);
    if(!scene)throw Error('Encounter scene no longer exists.');
    return enqueueSceneCommand(scene, async()=>{
        if(!initiativeAuthority())throw Error('Active GM changed. Review the encounter and retry.');
        const command=Object.hasOwn(commandRegistry,request.name)?commandRegistry[request.name]:null;
        if(!command || !Array.isArray(request.args) || request.args.length!==command.argc)throw Error('Unknown encounter command.');
        const current=readSceneInitiativeState(scene);
        const pending=current.entries.find(e=>e.actorRef===request.args[0])?.pendingRoll;
        const matching=request.name==='rollActorInitiative' && pending && request.ticket===pending;
        if(request.name==='rollActorInitiative' && request.ticket && !matching)throw Error('This initiative request has closed.');
        const joining=request.name==='joinPopcorn' && request.phase===current.status &&
            request.round===current.round && request.revision<current.revision &&
            request.encounterKey===(scene.getFlag(SYSTEM_ID,'ruleEncounterId')??null);
        if(request.revision!==current.revision && !matching && !joining)throw Error('Encounter changed. Review the current turn and try again.');
        const args=[...request.args];
        let actor=command.actor?resolveInitiativeActorReference(args[0]):null;
        if(request.name==='claimSceneInitiativeActivation')actor=resolveInitiativeActorReference(current.activationEntitlements.find(row=>row.id===args[0])?.actorRef);
        authorizeInitiativeCommand(request.name,game.users.get(userId),actor,args);
        if(request.name==='rollActorInitiative'&&protectedActor50(actor)&&userId!==game.user.id)
            throw Error('The active GM rolls protected initiative.');
        if(command.actor){if(!actor)throw Error('Encounter Actor no longer exists.');args[0]=actor;}
        const currentActor=resolveInitiativeActorReference(current.activeActorRef);
        if(request.name!=='drinkPotion50'&&(scene.getFlag(SYSTEM_ID,'potion50')?.pending||currentActor?.getFlag(SYSTEM_ID,'pendingPotion50')))throw Error('Resume the pending potion from the encounter first.');
        if(request.name==='drinkPotion50')return queued_drinkPotion50(actor,args[1],scene,game.users.get(userId));
        if(request.name==='condition49')return queued_condition49(actor,args[1],scene,game.users.get(userId));
        if(request.name==='attack37'||request.name==='spend37'){
            const user=game.users.get(userId);
            if(!user?.active||user.isGM||user.viewedScene!==scene.id||scene!==activeScene()||actor.system.role!=='pc'||!actor.testUserPermission(user,'OWNER'))throw Error('Invalid player or scene.');
            if(request.name==='spend37'){
                const {spend37}=await import('./resolve-results.js');
                return spend37(actor,user,args[1],scene);
            }
            const {attack37}=await import('./combat37.js');
            return attack37(actor,user,args[1],scene,current,resolveInitiativeActorReference,cost=>{
                if(!initiativeAuthority()||!user.active||!actor.testUserPermission(user,'OWNER')||!getSceneTurnActionEligibility(actor,'action',scene).allowed)throw Error('Turn changed.');
                return cost?queued_consumeAttackAction(actor,cost,scene):queued_consumeSceneEncounterAction(actor,scene);
            });
        }
        if(current.activeActorRef)await game.genesysNpcAbilities?.beginTurn?.(resolveInitiativeActorReference(current.activeActorRef),current,scene);
        if(request.name==='protectedMelee30'){
            const {run30}=await import('./live30.js');
            return run30({a:actor,itemId:args[1],ticket:args[2],scene,userId,
                read:()=>readSceneInitiativeState(scene),eligible:()=>getSceneTurnActionEligibility(actor,'action',scene),
                consume:()=>queued_consumeAttackAction(actor,{itemId:args[1],story:null,frenzy:0},scene)});
        }
        return command.run(...args,scene);
    });
}
const initiativeTransport=createInitiativeTransport({
    gm:()=>game.users.activeGM?.id, userId:()=>game.user.id, authority:initiativeAuthority,
    id:()=>foundry.utils.randomID(),
    create:request=>createGenesysChat({content:'<p>Encounter command requested.</p>',whisper:[request.gm,game.user.id],flags:{[SYSTEM_ID]:{initiativeRequest:request}}}),
    execute:executeInitiativeCommand,
    reply:(message,reply)=>message.document.update({content:reply.ok?'<p>Encounter command completed.</p>':'<p>Encounter command rejected. Review the current encounter.</p>',[`flags.${SYSTEM_ID}.initiativeReply`]:{id:reply.id,ok:reply.ok,...(reply.ok?{result:true}:{error:"Encounter command declined. Check with GM."})}}),
    reportError:(request,error)=>{console.warn("Genesys encounter: "+request.name,error);ui.notifications.warn("Encounter: "+String(error.message??error));},
    warn:message=>ui.notifications.warn(message)
});
Hooks.on('createChatMessage',(document,_options,userId)=>{
    void initiativeTransport.created({id:document.id,document,request:document.getFlag(SYSTEM_ID,'initiativeRequest')},userId);
});
Hooks.on('updateChatMessage',(document,change,_options,userId)=>{
    const reply=document.getFlag(SYSTEM_ID,'initiativeReply');
    if(reply)initiativeTransport.updated(reply,userId);
});
function dispatchInitiativeCommand(name,args,scene) {
    if(!scene)return Promise.reject(Error('An active scene is required for encounter commands.'));
    const request={name,args,sceneId:scene.id,revision:readSceneInitiativeState(scene).revision};
    if(name==="joinPopcorn"){
        const current=readSceneInitiativeState(scene);
        Object.assign(request,{phase:current.status,round:current.round,encounterKey:scene.getFlag(SYSTEM_ID,'ruleEncounterId')??null});
    }
    if(name==="rollActorInitiative")request.ticket=readSceneInitiativeState(scene).entries.find(e=>e.actorRef===args[0])?.pendingRoll||"";
    if(initiativeAuthority())return executeInitiativeCommand(request,game.user.id);
    return initiativeTransport.request(request);
}

export function joinPopcorn(actor){return dispatchInitiativeCommand("joinPopcorn",[actorInitiativeRef(actor)],activeScene());}

import {setEquipment,equipped,dropped,broken,natural} from './equipment-state.js';
function participating(a,s){
 return s.status==='active'&&s.entries.some(e=>e.actorRef===actorInitiativeRef(a));
}
function quickKey(a,s,scene){
 return conditionTurnIdentity(s,scene).encounter+':'+s.round;
}
function quickAvailable(a,s,scene){
 return [...a.items].some(i=>i.type==='talent'&&i.system?.enabled!==false&&(i.system?.sourceId==='core-talent:quick-draw'||i.name?.trim().toLowerCase()==='quick draw'))&&a.getFlag(SYSTEM_ID,'quickDrawRound')!==quickKey(a,s,scene);
}
async function queued_changeEquipment(a,id,action,scene){
 const s=readSceneInitiativeState(scene),i=a.items.get(id);
 if(!participating(a,s)||s.activeActorRef!==actorInitiativeRef(a)||i?.type!=='weapon')throw Error('Change weapons on your own turn.');
 if(scene.getFlag(SYSTEM_ID,'maneuverPayment')?.pending)throw Error('Finish the pending maneuver first.');
 const quick=action==='quickDraw'||action==='quickStow',op=quick?(action==='quickDraw'?'draw':'stow'):action;
 if(quick&&!quickAvailable(a,s,scene))throw Error('Quick Draw unavailable.');
 const paid=!quick&&op!=='drop';
 if(paid){
  const check=getSceneTurnActionEligibility(a,'maneuver',scene);
  if(!check.allowed)throw Error(check.reason||'Maneuver unavailable.');
 }
 const undo={'system.equipped':equipped(i),'flags.genesys-vtt.carried':!dropped(i),'flags.genesys-vtt.dropped':dropped(i)};
 await setEquipment(a,i,op);
 try{
  if(quick)await a.setFlag(SYSTEM_ID,'quickDrawRound',quickKey(a,s,scene));
  if(paid)await queued_useSceneTurnManeuver(a,scene);
 }catch(e){await i.update(undo,{genesysEquipment:true});throw e}
 return true;
}
export async function changeEquipment(a,id,action,scene=activeScene()){
 if(!a.isOwner&&!game.user.isGM)throw Error('Owner permission required.');
 if(a.items.get(id)?.type==='weapon'&&participating(a,readSceneInitiativeState(scene)))
  return dispatchInitiativeCommand('changeEquipment',[actorInitiativeRef(a),id,action],scene);
 return setEquipment(a,a.items.get(id),action);
}
export async function equipmentClick(a,i){
 const scene=activeScene(),s=readSceneInitiativeState(scene);
 let action=dropped(i)?'pickup':equipped(i)?'stow':'draw';
 if(i.type==='weapon'&&participating(a,s)){
  if(s.activeActorRef!==actorInitiativeRef(a))throw Error('Change weapons on your own turn.');
  const buttons=[{action,label:({pickup:'Pick up',draw:'Draw',stow:'Stow'})[action]+' · 1 maneuver'}];
  if(action!=='pickup'&&quickAvailable(a,s,scene))buttons.push({action:action==='draw'?'quickDraw':'quickStow',label:'Quick Draw · incidental'});
  if(action==='stow')buttons.push({action:'drop',label:'Drop · incidental'});
  buttons.push({action:'cancel',label:'Cancel'});
  action=await foundry.applications.api.DialogV2.wait({window:{title:i.name},position:{width:590},content:'<p>Quick Draw requires easy access. A second standard maneuver normally costs 2 strain.</p>',buttons:buttons.map(b=>({...b,callback:()=>b.action})),rejectClose:false});
  if(!action||action==='cancel')return;
 }
 await changeEquipment(a,i.id,action,scene);
}
Hooks.on('preUpdateItem',(i,change,options)=>{
 const a=i.parent,value=change['system.equipped']??change.system?.equipped;
 if(!a?.system||options?.genesysEquipment||value==null||value===equipped(i))return;
 if(dropped(i)||natural(i)||value&&broken(i,a)||i.type==='weapon'&&participating(a,readSceneInitiativeState())){
  ui.notifications.warn('Use Equipment on the character sheet.');return false;
 }
 if(['minion','rival','nemesis'].includes(a.system.role)&&i.getFlag(SYSTEM_ID,'printedEquipment')==null)change['flags.genesys-vtt.printedEquipment']=equipped(i);
});
Hooks.on('preCreateItem',i=>{
 if(i.type==='weapon'&&i.parent?.items&&!i.getFlag(SYSTEM_ID,'runeWeapon')&&!natural(i)&&participating(i.parent,readSceneInitiativeState()))i.updateSource({'system.equipped':false});
});

export function standOption(a,scene=activeScene()){
 const s=readSceneInitiativeState(scene),rules=getActorConditionRules(a);
 if(s.status!=='active'||s.activeActorRef!==actorInitiativeRef(a)||!participating(a,s)||scene.getFlag(SYSTEM_ID,'maneuverPayment')?.pending||
   !a.system.conditions?.some(c=>c.active!==false&&c.conditionId==='prone'))return null;
 const jump=[...(a.items??[])].some(i=>i.type==='talent'&&i.system?.enabled!==false&&(i.system?.sourceId==='core-talent:jump-up'||i.name?.trim().toLowerCase()==='jump up'))&&a.getFlag(SYSTEM_ID,'jumpUpRound')!==quickKey(a,s,scene);
 if(dueSleeve49(a,s,scene))return null;
 if(jump&&getActorActivationEligibility(a).allowed)return 'Jump Up · Incidental';
 if(!getSceneTurnActionEligibility(a,'maneuver',scene).allowed)return null;
 if(s.turn.maneuversUsed<rules.freeManeuvers)return 'Stand Up · 1 maneuver';
 const track=a.system.role==='rival'?'wounds':'strain';
 if(isWinded(a)||a.system.role==='minion'||Number(a.system[track]?.value)+2>Number(a.system[track]?.threshold))return null;
 return 'Stand Up · 1 maneuver · 2 '+track;
}
async function queued_standUp(a,choice,scene){
 if(!choice||standOption(a,scene)!==choice)throw Error('Stand Up changed or is unavailable. Review your turn.');
 const patch={};
 if(choice.startsWith('Jump'))patch['flags.genesys-vtt.jumpUpRound']=quickKey(a,readSceneInitiativeState(scene),scene);
 else await queued_useSceneTurnManeuver(a,scene);
 patch['system.conditions']=a.system.conditions.filter(c=>c.conditionId!=='prone'||c.active===false);
 await a.update(patch);
 return readSceneInitiativeState(scene);
}
export function standUp(a,choice,scene=activeScene()){
 return dispatchInitiativeCommand('standUp',[actorInitiativeRef(a),choice],scene);
}

export function requestMelee30(actor,id,ticket,revision,scene){
 if(scene!==activeScene()||revision!==readSceneInitiativeState(scene).revision)throw Error('Turn changed.');
 return dispatchInitiativeCommand('protectedMelee30',[actorInitiativeRef(actor),id,ticket],scene);
}

// Active-GM authoritative contextual condition actions. Only enum choices
// cross the request boundary; the current injury and skill are re-read.
export function condition49(actor,choice,scene=activeScene()){
 return dispatchInitiativeCommand('condition49',[actorInitiativeRef(actor),{...choice,turn:turn49(readSceneInitiativeState(scene),scene)}],scene);
}
async function queued_condition49(actor,input,scene,user=game.user){
 if(!initiativeAuthority()||!user?.active||!actor||!input||typeof input!=='object')throw Error('Active GM and actor required.');
 if(!user.isGM&&(actor.system.role!=='pc'||user.viewedScene!==scene.id||scene!==activeScene()||!actor.testUserPermission(user,'OWNER')))throw Error('Invalid player or scene.');
 const state=()=>readSceneInitiativeState(scene);
 const guard=()=>{
  const s=state();
  if(!initiativeAuthority()||s.status!=='active'||s.activeActorRef!==actor.uuid||turn49(s,scene)!==input.turn||!user.active||!user.isGM&&!actor.testUserPermission(user,'OWNER'))throw Error('Actor turn changed.');
  return s;
 };
 let s=guard();
 const approve=async text=>{
  const ok=await foundry.applications.api.DialogV2.wait({window:{title:'GM - Confirm condition context'},content:'<p>'+escape18(actor.name)+': '+escape18(text)+'</p>',rejectClose:false,buttons:[{action:'approve',label:'Approve',callback:()=>true},{action:'cancel',label:'Cancel',callback:()=>false}]});
  if(ok!==true)throw Error('GM did not approve the condition action.');
  return guard();
 };
 if(input.kind==='sleeve'){
  let row=findHeat49(actor,input.injuryId,s,scene);
  const choice=input.choice;
  if(row?.kind!=='sleeve'||!['maneuver','accept','already'].includes(choice))throw Error('Sleeve on Fire is not available.');
  if(!row.record||choice==='already'){
   // An older injury may already have been handled at the table. No guessed
   // retroactive damage; the GM must explicitly confirm this decision.
   if(!user.isGM||choice==='already'||!row.record)s=await approve(choice==='already'?'Confirm this transient effect was already resolved. Critical Injury remains.':'Confirm that this legacy Sleeve on Fire is due now, not previously resolved.');
   row=findHeat49(actor,input.injuryId,s,scene);
   if(row?.kind!=='sleeve')throw Error('Injury changed.');
  }
  if(choice==='maneuver'){
   const receipt=scene.getFlag(SYSTEM_ID,'heatSleevePayment49');
   if(receipt?.turn!==input.turn||receipt?.injuryId!==row.injury.id){
    const eligibility=getSceneTurnActionEligibility(actor,'maneuver',scene,true);
    if(!eligibility.allowed)throw Error(eligibility.reason||'Maneuver unavailable.');
    const current=s,capability=getActorConditionRules(actor);
    const pending=scene.getFlag(SYSTEM_ID,'maneuverPayment');
    if(pending?.pending&&pending.extraFlags?.heatSleevePayment49?.injuryId!==row.injury.id)throw Error('Resolve the pending maneuver first.');
    const next=pending?.pending?pending.next:spendTurnManeuver(current,actorInitiativeRef(actor),capability);
    await payManeuver({actor,scene,state:current,next,capability,extraFlags:{heatSleevePayment49:{turn:input.turn,injuryId:row.injury.id}},write:(value,flags)=>queued_writeSceneInitiativeState(value,scene,flags)});
   }
  }
  await commitHeat49(actor,row,guard(),scene,choice);
  return true;
 }
 if(input.kind==='heat-damage'){
  let row=findHeat49(actor,input.injuryId,s,scene);
  if(!row||row.kind==='sleeve'||!['apply','covered','already'].includes(input.choice)||row.record?.lastDamageTurn===input.turn&&input.choice!=='already')throw Error('Heat damage already reviewed or unavailable.');
  s=await approve(input.choice==='apply'?'Confirm distinct ongoing fire damage has not already been represented by Burn or an environmental hazard this turn.':input.choice==='covered'?'Confirm this turn’s fire damage is already covered by another source.':'Confirm this fire effect was previously extinguished.');
  row=findHeat49(actor,input.injuryId,s,scene);
  await commitHeat49(actor,row,s,scene,input.choice);
  return true;
 }
 if(!['burn','heat-fire'].includes(input.kind)||!['hard','soft'].includes(input.surface))throw Error('Unknown condition action.');
 const eligible=getSceneTurnActionEligibility(actor,'action',scene);
 if(!eligible.allowed)throw Error(eligible.reason);
 let burn=actor.getFlag(SYSTEM_ID,'burn47'),row=input.kind==='heat-fire'?findHeat49(actor,input.injuryId,s,scene):null;
 if(input.kind==='burn'&&!burn?.remaining||input.kind==='heat-fire'&&(!row||row.kind==='sleeve'))throw Error('Fire is no longer active.');
 const snapshot=JSON.stringify(input.kind==='burn'?burn:row.record);
 const difficulty=input.surface==='hard'?2:1;
 // Even the GM must establish ordinary combustion for an unknown/chemical Burn.
 if(!user.isGM||input.kind==='burn'&&burn?.kind==='contextual'||input.kind==='heat-fire'&&!row.record)s=await approve('Confirm actual combustion, ability to roll on the ground, and '+(difficulty===2?'hard':'soft')+' surface. One Action; Coordination '+(difficulty===2?'Average':'Easy')+'.');
 burn=actor.getFlag(SYSTEM_ID,'burn47');row=input.kind==='heat-fire'?findHeat49(actor,input.injuryId,s,scene):null;
 if(snapshot!==JSON.stringify(input.kind==='burn'?burn:row?.record)||input.kind==='heat-fire'&&!row)throw Error('Fire changed during approval.');
 const again=getSceneTurnActionEligibility(actor,'action',scene);
 if(!again.allowed)throw Error(again.reason);
 const prepared=prepareActorSkillEngineCheck(actor,'coordination',{mode:'standard',difficulty});
 prepared.skillLabel='Extinguish Fire (Coordination)';
 await queued_consumeSceneEncounterAction(actor,scene);
 const {result}=await (await import('./check-ui.js')).rollPreparedActorCheckToChat(prepared,actor.name,actor.id,actor);
 guard();
 if(result.succeeded){
  if(input.kind==='burn'){
   const live=actor.getFlag(SYSTEM_ID,'burn47');
   if(!live?.remaining||JSON.stringify(live)!==snapshot)throw Error('Burn changed; GM review required.');
   await actor.update({'flags.genesys-vtt.burn47':{...live,remaining:0,extinguished:true}});
  }else await commitHeat49(actor,row,state(),scene,'extinguished');
 }
 ui.notifications.info(actor.name+' - '+(result.succeeded?'Fire extinguished.':'Fire continues.'));
 return true;
}

// The scene receipt commits the maneuver before the inventory/heal receipt. A failed stage resumes, not repeats.
export function drinkPotion50(actor,choice,scene=activeScene()){
 return dispatchInitiativeCommand('drinkPotion50',[actorInitiativeRef(actor),{itemId:choice.itemId,revision:choice.revision,resume:choice.resume===true,turn:turn49(readSceneInitiativeState(scene),scene)}],scene);
}
async function queued_drinkPotion50(actor,input,scene,user){
 if(!initiativeAuthority()||!user?.active||!actor||actor.system.role!=='pc'||!input||typeof input!=='object')throw Error('Invalid potion request.');
 if(!user.isGM&&(user.viewedScene!==scene.id||scene!==activeScene()||!actor.testUserPermission(user,'OWNER')))throw Error('Actor ownership and live scene required.');
 return runPatientRecovery(actor,async()=>{
  const current=()=>readSceneInitiativeState(scene),s=current();
  if(s.status!=='active'||s.activeActorRef!==actor.uuid||turn49(s,scene)!==input.turn)throw Error('Use potions on your own turn.');
  let job=actor.getFlag(SYSTEM_ID,'pendingPotion50'),marker=scene.getFlag(SYSTEM_ID,'potion50');
  if(marker?.pending&&marker.actorRef!==actor.uuid)throw Error('Another potion is pending.');
  if(!job&&marker?.pending){
   if(actor.getFlag(SYSTEM_ID,'painkillers')?.last?.id!==marker.id)throw Error('Potion receipt needs GM review.');
   await scene.setFlag(SYSTEM_ID,'potion50',{...marker,pending:false});return true;
  }
  if(!job){
   if(input.resume)throw Error('No interrupted potion remains.');
   const eligible=getSceneTurnActionEligibility(actor,'maneuver',scene);if(!eligible.allowed)throw Error(eligible.reason);
   if(scene.getFlag(SYSTEM_ID,'maneuverPayment')?.pending)throw Error('Finish the pending maneuver first.');
   job=await beginPotion50(actor,input.itemId,input.revision,input.turn,s);
  }
  if(job.turn!==input.turn||job.actorRef!==actor.uuid||!input.resume&&job.itemId!==input.itemId)throw Error('Resume the original dose on its original turn.');
  if(!marker?.pending){
   const mp=scene.getFlag(SYSTEM_ID,'maneuverPayment');
   if(mp?.pending&&mp.extraFlags?.potion50?.id!==job.id)throw Error('Another maneuver is pending.');
   if(s.turn.maneuversUsed!==job.maneuvers||s.turn.actionUsed!==job.actionUsed)throw Error('Turn resources changed; GM review required.');
   try{
    const eligible=getSceneTurnActionEligibility(actor,'maneuver',scene);if(!eligible.allowed&&!mp?.pending)throw Error(eligible.reason);
    const capability=getActorConditionRules(actor),next=mp?.pending?mp.next:spendTurnManeuver(s,actor.uuid,capability);
    await payManeuver({actor,scene,state:s,next,capability,extraFlags:{potion50:{id:job.id,actorRef:actor.uuid,turn:job.turn,pending:true}},write:(value,flags)=>queued_writeSceneInitiativeState(value,scene,flags)});
   }catch(error){
    if(!scene.getFlag(SYSTEM_ID,'potion50')?.pending&&!scene.getFlag(SYSTEM_ID,'maneuverPayment')?.pending)await actor.update({'flags.genesys-vtt.pendingPotion50':null});
    throw error;
   }
  }
  marker=scene.getFlag(SYSTEM_ID,'potion50');if(marker?.id!==job.id||!marker.pending||!initiativeAuthority())throw Error('Potion maneuver receipt changed.');
  const record=await finishPotion50(actor,job);
  await scene.setFlag(SYSTEM_ID,'potion50',{...marker,pending:false});
  try{await createGenesysChat({speaker:{alias:actor.name},content:'<p>Health Potion - '+(record.last.before-record.last.after)+' Wounds recovered. Dose '+record.uses+'; one Maneuver used.</p>'});}catch{ui.notifications.warn('Potion saved; chat failed. Do not repeat.');}
  return true;
 });
}
