import {potionView50,potionOptions50,potionNext50} from '../potion-use50.js';
import {painkillerState} from '../painkillers-v1885.js';
import {drinkPotion50} from '../initiative-service.js';
import {mount30} from '../live30.js';
import {requestMelee30} from '../initiative-service.js';
import {mountPrivate29} from '../private29.js';
import {localLabel} from '../privacy27.js';
import {bars} from '../enc26.js';
import {reopenConditions49} from './remind-2018.js';
import {setupPrompts,picture,bindStrip} from "./popcorn.js";
import {sortInitiativeEntries} from "../../domain/initiative/index.js";
import {getTurnRecovery} from '../initiative-recovery-v1860.js';
import {recoverSceneTurn} from '../initiative-service.js';
import { canClaimCurrentSlot } from "../../domain/initiative/index.js";
import { narrativeHealthState } from "../../domain/encounter/index.js";
import { actorRoleLabel, normalizeActorRole, normalizeMinionGroup } from "../../domain/adversaries/index.js";
import { CORE_CONDITIONS } from "../../domain/conditions/index.js";
import { SYSTEM_ID } from "../constants.js";
import { getActorConditionRules, getActorConditionSummary } from "../condition-service.js";
import { disengageActor, exchangeActionForManeuver, addSceneInitiativeParticipant, adjustSceneInitiativeRound, claimSceneInitiativeSlot, endSceneInitiativeEncounter, endSceneInitiativeTurn, forceClaimSceneInitiativeActor, claimSceneInitiativeActivation, forceEndCurrentSceneTurn, getActorActivationEligibility, getSceneTurnActionEligibility, markSceneActorActed, markSceneActorUnacted, moveSceneSlot, readSceneInitiativeState, removeSceneInitiativeParticipant, resetSceneInitiative, resolveInitiativeActorReference, rewindSceneInitiativeTurn, setSceneInitiativeMode, setSceneSlotSide, startSceneInitiative, startNextSceneInitiativeRound, setSceneParticipantStatus, getSceneEncounterOutcome, pendingSceneSpecialActivations, subscribeInitiativeState, unclaimSceneInitiative, useSceneTurnAction, useSceneTurnManeuver } from "../initiative-service.js";
const { HandlebarsApplicationMixin, ApplicationV2 } = foundry.applications.api;
function hasMagic54(actor){
 try{return Boolean(game.genesysMagic?.getActorState(actor)?.canCastAny);}
 catch{return false;}
}
const EXTRA_ACTIVATION_REMINDER_SETTING = "extraActivationReminder";
const reminderSeen = new Set();
let reminderOpen = false;
let trackerApp = null;

Hooks.once("init", () => {
    game.settings.register(SYSTEM_ID, EXTRA_ACTIVATION_REMINDER_SETTING, {
        name: "Extra Activation Reminder",
        hint: "Show a reminder when an unused Extra Activation is available at the end of a round.",
        scope: "client",
        config: true,
        type: Boolean,
        default: true
    });
});

function escapeHtml(value) {
    return String(value ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");
}
function canControlActor(actor) {
    if (game?.user?.isGM)
        return true;
    if (typeof actor?.testUserPermission === "function")
        return Boolean(actor.testUserPermission(game?.user, "OWNER"));
    return Boolean(actor?.isOwner);
}
function reminderEnabled() {
    try {
        return Boolean(game.settings.get(SYSTEM_ID, EXTRA_ACTIVATION_REMINDER_SETTING));
    }
    catch {
        return true;
    }
}
function reminderCandidate(state) {
    if (state.status !== "active" || state.roundPhase !== "end-round" || state.activeActorRef)
        return null;
    return pendingSceneSpecialActivations()
        .filter((row) => row.kind === "extra")
        .find((row) => {
        const actor = resolveInitiativeActorReference(row.actorRef);
        if (!actor || !canControlActor(actor))
            return false;
        const eligibility = getActorActivationEligibility(actor);
        const key = `${state.round}:${row.id}`;
        return eligibility.allowed && !reminderSeen.has(key);
    }) ?? null;
}
export async function maybePromptExtraActivationReminder() {
    if (reminderOpen || !reminderEnabled())
        return;
    const state = readSceneInitiativeState();
    const candidate = reminderCandidate(state);
    if (!candidate)
        return;
    const key = `${state.round}:${candidate.id}`;
    reminderSeen.add(key);
    const DialogV2 = foundry?.applications?.api?.DialogV2;
    if (!DialogV2?.wait)
        return;
    let neverShowAgain = false;
    const capturePreference = (_event, _button, dialog) => {
        neverShowAgain = Boolean(dialog?.element?.querySelector?.("[data-never-extra-activation-reminder]")?.checked);
    };
    reminderOpen = true;
    try {
        const result = await DialogV2.wait({
            window: { title: "Extra Activation Available" },
            content: `<section class="genesys-extra-activation-reminder"><p><strong>${escapeHtml(candidate.actorLabel)}</strong> has an unused <strong>${escapeHtml(candidate.sourceLabel)}</strong> this round.</p><p>You may use it now, or leave it unused and continue to the next round.</p><label><input type="checkbox" data-never-extra-activation-reminder /> Never show this reminder again</label></section>`,
            buttons: [
                {
                    action: "use",
                    label: "Use Extra Activation",
                    callback: (event, button, dialog) => {
                        capturePreference(event, button, dialog);
                        return "use";
                    }
                },
                {
                    action: "not-now",
                    label: "Not Now",
                    default: true,
                    callback: (event, button, dialog) => {
                        capturePreference(event, button, dialog);
                        return "not-now";
                    }
                }
            ],
            modal: true,
            rejectClose: false
        });
        if (neverShowAgain)
            await game.settings.set(SYSTEM_ID, EXTRA_ACTIVATION_REMINDER_SETTING, false);
        if (result === "use")
            await claimSceneInitiativeActivation(candidate.id);
    }
    catch (error) {
        ui?.notifications?.warn?.(String(error?.message ?? error));
    }
    finally {
        reminderOpen = false;
    }
}
function participantContext(state, entry) {
    const actor = resolveInitiativeActorReference(entry.actorRef);
    if(!game.user.isGM && (entry.side==='npc'||actor&&actor.system?.role!=='pc')){
        const isActive=state.activeActorRef===entry.actorRef,acted=state.actedActorRefs.includes(entry.actorRef),status=entry.encounterStatus??'active';
        return {actorRef:entry.actorRef,label:actor?localLabel(actor):game.genesysPresentation?.read(entry.actorRef).displayName??'Unknown figure',
            portrait:picture(actor),waiting:!!entry.pendingRoll,done:acted&&!isActive,isActive,acted,pending:!acted&&!isActive,
            side:'npc',sideNpc:true,sideLabel:'NPC',encounterActive:status==='active',encounterStatusLabel:status.toUpperCase(),
            success:entry.success,advantage:entry.advantage,skillLabel:'Initiative'};
    }
    const wounds = Number(actor?.system?.wounds?.value ?? 0);
    const role = normalizeActorRole(actor?.system?.role ?? entry.actorRole);
    const minionGroup = role === "minion" ? normalizeMinionGroup({
        members: actor?.system?.minionGroup?.members ?? 1,
        memberWoundThreshold: actor?.system?.minionGroup?.memberWoundThreshold ?? 1,
        wounds,
        casualties: actor?.system?.minionGroup?.casualties ?? 0,
        groupSkillIds: actor?.system?.minionGroup?.groupSkillIds ?? []
    }) : null;
    const threshold = Number(minionGroup?.groupWoundThreshold ?? actor?.system?.wounds?.threshold ?? 0);
    const strain = Number(actor?.system?.strain?.value ?? 0);
    const strainThreshold = Number(actor?.system?.strain?.threshold ?? 0);
    const health = narrativeHealthState(wounds, threshold);
    const conditions = actor ? getActorConditionSummary(actor) : { active: [] };
    const conditionLabels = Array.isArray(conditions?.active)
        ? conditions.active.map((row) => CORE_CONDITIONS.find((def) => def.id === row.conditionId)?.label ?? row.conditionId)
        : [];
    const rules = actor ? getActorConditionRules(actor) : { canPerformActions: true, canPerformManeuvers: true };
    const actorEligibility = actor ? getActorActivationEligibility(actor) : { allowed: false, incapacitated: false, reason: "Actor unavailable." };
    const encounterStatus = entry.encounterStatus ?? "active";
    const encounterActive = encounterStatus === "active";
    const eligibility = canClaimCurrentSlot(state, entry.actorRef, entry.side);
    const isActive = state.activeActorRef === entry.actorRef;
    const acted = state.actedActorRefs.includes(entry.actorRef);
    const regularActivationRows = (state.activationEntitlements ?? []).filter((row) => row.actorRef === entry.actorRef && row.kind !== "gm-override");
    const totalRegularActivations = regularActivationRows.length || 1;
    let regularIndex = 0;
    const activations = (state.activationEntitlements ?? []).filter((row) => row.actorRef === entry.actorRef).map((row) => {
        const isRegular = row.kind !== "gm-override";
        if (isRegular)
            regularIndex += 1;
        const ordinal = isRegular ? regularIndex : 0;
        const allowedNow = encounterActive && actorEligibility.allowed;
        const isCurrentActivation = state.activeActivationId === row.id;
        const extraAvailable = row.kind === "extra" && state.roundPhase === "end-round" && !state.activeActorRef && !row.used && !row.waived && allowedNow;
        const statusLabel = isCurrentActivation
            ? "ACTIVE"
            : row.used
                ? "USED"
                : row.kind === "extra" && state.roundPhase !== "end-round"
                    ? "Available at end of round"
                    : extraAvailable
                        ? "AVAILABLE"
                        : !encounterActive
                            ? `BLOCKED — ${encounterStatus.replaceAll("-", " ")}`
                            : !actorEligibility.allowed
                                ? `BLOCKED — ${actorEligibility.reason}`
                                : row.waived
                                    ? "UNUSED"
                                    : "AVAILABLE";
        return {
            ...row,
            ordinal,
            totalRegularActivations,
            activationLabel: isRegular ? `Activation ${ordinal}/${totalRegularActivations}` : "GM Override",
            statusLabel,
            active: isCurrentActivation,
            available: row.kind === "extra" ? extraAvailable : (!state.activeActorRef && !isCurrentActivation && !row.used && !row.waived && allowedNow),
            isExtra: row.kind === "extra",
            isBase: row.kind === "base",
            isGmOverride: row.kind === "gm-override"
        };
    });
    const extraActivation = activations.find((row) => row.isExtra) ?? null;
    return {
        actorRef: entry.actorRef,
        bars26:bars(actor,game.user.isGM,threshold),portrait: picture(actor), waiting: Boolean(entry.pendingRoll), done: acted && !extraActivation?.available && !isActive,
        label: actor?localLabel(actor):entry.side==="npc"?"Unknown figure":entry.label,
        side: entry.side,
        sidePc: entry.side === "pc",
        sideNpc: entry.side === "npc",
        sideLabel: entry.side.toUpperCase(),
        role,
        roleLabel: actorRoleLabel(role),
        minionMembersRemaining: minionGroup?.remainingMembers ?? null,
        minionMembersTotal: minionGroup?.members ?? null,
        silhouette: Number(actor?.system?.silhouette ?? 1),
        adversaryRank: Number(actor?.system?.adversaryRank ?? 0),
        extraActivations: Number(actor?.system?.extraActivations ?? entry.extraActivations ?? 0),
        activations,
        extraActivation,
        hasExtraActivation: Boolean(extraActivation),
        skillLabel: entry.skill === "cool" ? "Cool" : "Vigilance",
        success: entry.success,
        advantage: entry.advantage,
        isActive,
        acted,
        pending: !acted && !isActive,
        encounterStatus,
        encounterActive,
        statusActive: encounterStatus === "active",
        statusDefeated: encounterStatus === "defeated",
        statusOut: encounterStatus === "out-of-fight",
        statusDead: encounterStatus === "dead",
        encounterStatusLabel: encounterStatus === "out-of-fight" ? "OUT OF FIGHT" : encounterStatus.toUpperCase(),
        healthId: encounterStatus === "dead" ? "dead" : encounterStatus !== "active" ? "out" : actorEligibility.incapacitated ? "incapacitated" : health.id,
        healthLabel: encounterStatus === "dead" ? "Dead" : encounterStatus === "defeated" ? "Defeated" : encounterStatus === "out-of-fight" ? "Out of Fight" : actorEligibility.incapacitated ? "Incapacitated" : health.label,
        incapacitated: actorEligibility.incapacitated,
        activationBlockedReason: actorEligibility.reason,
        wounds,
        threshold,
        strain,
        strainThreshold,
        criticalCount: Array.isArray(actor?.system?.criticalInjuries) ? actor.system.criticalInjuries.filter((row) => !row?.healed).length : 0,
        conditionLabels,
        actionBlocked: !rules.canPerformActions,
        maneuverBlocked: !rules.canPerformManeuvers,
        canControl: canControlActor(actor),
        activationBudgetUsed: activations.filter((row) => row.kind !== "gm-override" && row.used).length,
        activationBudgetTotal: totalRegularActivations,
        canClaim: Boolean(encounterActive && eligibility.allowed && actorEligibility.allowed && canControlActor(actor)),
        claimReason: !encounterActive ? `Actor is ${encounterStatus.replaceAll("-", " ")}.` : actorEligibility.allowed ? eligibility.reason : actorEligibility.reason,
        hasActor: Boolean(actor)
    };
}
export class GenesysEncounterTracker extends HandlebarsApplicationMixin(ApplicationV2) {
    #unsubscribe = null;
    static DEFAULT_OPTIONS = {
        id: "genesys-encounter-tracker",
        classes: ["genesys-vtt", "genesys-encounter-tracker"],
        position: { width: 775, height: 354 },
        window: { title: "Genesys Encounter", resizable: true },
        actions: {
            startEncounter: this.#startEncounter,
            request20: async()=>{try{if(game.user.isGM)await game.desk20.requestEffect('combat')}catch(e){ui.notifications.warn(e.message)}},
            mounted19: async()=>{if(game.user.isGM)await game.genesysMounts.openMountedCombat()},
            resetEncounter: this.#resetEncounter,
            endEncounter: this.#endEncounter,
            setModeSide: this.#setModeSide,
            setModePopcorn: this.#setModePopcorn,
            claimActor: this.#claimActor,
            forceClaimActor: this.#forceClaimActor,
            markActed: this.#markActed,
            markUnacted: this.#markUnacted,
            openActor: this.#openActor,
             conditions49:()=>reopenConditions49(),
            potion50: this.#potion50,
            magic54: this.#magic54,
            useAction: this.#useAction,
            useManeuver: this.#useManeuver,
            exchangeAction: this.#exchangeAction,
            disengage:this.#disengage,
            endTurn: this.#endTurn,
            forceEndTurn: this.#forceEndTurn,
            recoverTurn: this.#recoverTurn,
            unclaim: this.#unclaim,
            rewindTurn: this.#rewindTurn,
            roundDown: this.#roundDown,
            roundUp: this.#roundUp,
            slotUp: this.#slotUp,
            slotDown: this.#slotDown,
            slotToggleSide: this.#slotToggleSide,
            addSelectedTokens: this.#addSelectedTokens,
            removeParticipant: this.#removeParticipant,
            startNextRound: this.#startNextRound,
            useActivation: this.#useActivation,
            markDefeated: this.#markDefeated,
            markOutOfFight: this.#markOutOfFight,
            markDead: this.#markDead,
            reactivateParticipant: this.#reactivateParticipant
        }
    };
    static PARTS = {
        main: { template: "systems/genesys-vtt/templates/encounter/encounter-tracker.hbs" }
    };
    async _prepareContext(options) {
        const context = await super._prepareContext(options);
        const state = readSceneInitiativeState();
        const participants = sortInitiativeEntries(state.entries).map((entry) => participantContext(state, entry));
        const activeActor = state.activeActorRef ? resolveInitiativeActorReference(state.activeActorRef) : null;
        const activeActivation = state.activeActivationId
            ? state.activationEntitlements.find((row) => row.id === state.activeActivationId) ?? null
            : null;
        const activeActionEligibility = activeActor ? getSceneTurnActionEligibility(activeActor, "action") : { allowed: false, reason: "No active actor." };
        const activeManeuverEligibility = activeActor ? getSceneTurnActionEligibility(activeActor, "maneuver") : { allowed: false, reason: "No active actor." };
        const isGM = Boolean(game?.user?.isGM);
        const outcome = getSceneEncounterOutcome();
        const activeRefs = new Set(state.entries.filter((entry) => (entry.encounterStatus ?? "active") === "active").map((entry) => entry.actorRef));
        const activeRegularActivations = state.activationEntitlements.filter((row) => row.kind !== "gm-override" && activeRefs.has(row.actorRef));
        const spectator=!isGM&&!state.entries.some(e=>e.side==='pc'&&activeRefs.has(e.actorRef)&&resolveInitiativeActorReference(e.actorRef)?.isOwner);
        const joinOnly=spectator&&game.settings?.get?.('genesys-vtt','spectators19')===false;
        const pendingSpecials = pendingSceneSpecialActivations().filter((row) => row.kind === "extra");
        return {
            ...context,
            effect22:isGM?game.desk20?.requestStatus?.('combat'):null,
            spectator,joinOnly,
            ownTurn:!!activeActor&&(isGM||activeActor.isOwner&&state.entries.some(e=>e.actorRef===state.activeActorRef&&e.side==='pc')),
            isGM,
            magic54: state.status==='active'&&activeActor&&(isGM||activeActor.isOwner&&state.entries.some(e=>e.actorRef===state.activeActorRef&&e.side==='pc'))&&hasMagic54(activeActor),
            potion50: state.status==='active'&&activeActor&&(isGM||activeActor.isOwner&&state.entries.some(e=>e.actorRef===state.activeActorRef&&e.side==='pc'))?potionView50(activeActor,canvas.scene):null,
            recovery: isGM ? getTurnRecovery(state,activeActor,canvas.scene) : null,
            state,
            collecting: state.status === "collecting",
            active: state.status === "active",
            ended: state.status === "ended",
            modeSide: state.mode === "side-slots",
            modePopcorn: state.mode === "popcorn",
            modeLabel: state.mode === "popcorn" ? "Popcorn Initiative" : "Core Side Slots",
            participants,
            participantCount: participants.length,
            activeParticipantCount: participants.filter((row) => row.encounterActive).length,
            actedCount: state.actedActorRefs.length,
            outcome,
            encounterComplete: state.status === "active" && outcome.complete,
            encounterOutcomeLabel: outcome.winner === "pc" ? "No active hostile NPCs remain" : outcome.winner === "npc" ? "No active PCs remain" : "No active participants remain",
            activationUsedCount: activeRegularActivations.filter((row) => row.used).length,
            activationTotalCount: activeRegularActivations.length,
            pendingSpecialCount: pendingSpecials.length,
            endRound: state.roundPhase === "end-round",
            round: state.round,
            nextRound: state.round + 1,
            turnNumber: state.turnNumber,
            totalTurns: isGM ? Math.max(1, activeRegularActivations.length) : Math.max(1, participants.filter((row) => row.encounterActive).length),
            activeActorLabel: activeActor?localLabel(activeActor):"Awaiting claim",
            hasActiveActor: Boolean(state.activeActorRef),
            activeActorRef: state.activeActorRef,
            activeActivationLabel: activeActivation?.sourceLabel ?? "Activation",
            activeExtraActivation: activeActivation?.kind === "extra",
            turn: state.turn,
            activeActionBlocked: Boolean(state.activeActorRef && !activeActionEligibility.allowed),
            activeManeuverBlocked: Boolean(state.activeActorRef && !activeManeuverEligibility.allowed),
            activeActionBlockedReason: activeActionEligibility.reason,
            activeManeuverBlockedReason: activeManeuverEligibility.reason,
            canUseAction: Boolean(state.activeActorRef && canControlActor(activeActor) && activeActionEligibility.allowed),
            canUseManeuver: Boolean(state.activeActorRef && canControlActor(activeActor) && activeManeuverEligibility.allowed),
            canExchangeAction: Boolean(state.activeActorRef && activeManeuverEligibility.allowed && activeActionEligibility.allowed),
            maneuverLimit: activeActor?(getActorConditionRules(activeActor).maxManeuvers??2):2,
            slots: state.slots.map((slot, index) => ({
                ...slot,
                index,
                number: index + 1,
                sideLabel: slot.side.toUpperCase(),
                active: state.mode === "side-slots" && state.status === "active" && index === state.activeSlotIndex,
                statusLabel: slot.completed ? "Complete" : slot.claimedLabel ? `Claimed: ${slot.claimedLabel}` : "Open"
            }))
        };
    }
    async _onRender(context, options) {
        await super._onRender(context, options);
        bindStrip(this.element);
        const live=readSceneInitiativeState();
        if(live.activeActorRef)mount30(this.element,live,resolveInitiativeActorReference(live.activeActorRef),requestMelee30);
        if(game.genesysPrivateAttack)void mountPrivate29(this.element,game.genesysPrivateAttack);
        const strip=this.element.querySelector('.gv-strip'),active=strip?.querySelector('.current');
        if(active)strip.scrollLeft=Math.max(0,active.getBoundingClientRect().left-strip.getBoundingClientRect().left-strip.clientWidth/2+45);
        if (!this.#unsubscribe)
            this.#unsubscribe = subscribeInitiativeState(() => { if (this.rendered)
                void this.render({ force: true }); });
        void maybePromptExtraActivationReminder();
    }
    _onClose(options) {
        this.#unsubscribe?.();
        this.#unsubscribe = null;
        if (trackerApp === this)
            trackerApp = null;
        return super._onClose(options);
    }
    static actorRefFromTarget(target) {
        return String(target.closest("[data-actor-ref]")?.dataset.actorRef ?? "");
    }
    static slotIndexFromTarget(target) {
        return Number(target.closest("[data-slot-index]")?.dataset.slotIndex ?? -1);
    }
    static activationIdFromTarget(target) {
        return String(target.closest("[data-activation-id]")?.dataset.activationId ?? "");
    }
    static async #startEncounter() {
        try {
            await startSceneInitiative();
        }
        catch (error) {
            ui?.notifications?.warn?.(String(error?.message ?? error));
        }
    }
    static async #resetEncounter() { await resetSceneInitiative(); }
    static async #endEncounter() {
        if(!game.user.isGM||!await foundry.applications.api.DialogV2.confirm({window:{title:'End encounter'},content:'<p>Close the encounter for everyone and offer strain recovery?</p>',rejectClose:false}))return;
        await endSceneInitiativeEncounter();
        const roster=game.genesysEncounterRecovery?.recoveryRoster?.();
        if(roster?.ready&&roster.rows?.some(r=>!r.done))await game.desk20?.afterCombat();
    }
    static async #setModeSide() {
        try {
            await setSceneInitiativeMode("side-slots");
        }
        catch (error) {
            ui?.notifications?.warn?.(String(error?.message ?? error));
        }
    }
    static async #setModePopcorn() {
        try {
            await setSceneInitiativeMode("popcorn");
        }
        catch (error) {
            ui?.notifications?.warn?.(String(error?.message ?? error));
        }
    }
    static async #claimActor(_event, target) {
        const ref = GenesysEncounterTracker.actorRefFromTarget(target);
        const actor = resolveInitiativeActorReference(ref);
        if (!actor)
            return;
        try {
            await claimSceneInitiativeSlot(actor);
        }
        catch (error) {
            ui?.notifications?.warn?.(String(error?.message ?? error));
        }
    }
    static async #forceClaimActor(_event, target) {
        const ref = GenesysEncounterTracker.actorRefFromTarget(target);
        try {
            await forceClaimSceneInitiativeActor(ref);
        }
        catch (error) {
            ui?.notifications?.warn?.(String(error?.message ?? error));
        }
    }
    static async #markActed(_event, target) {
        await markSceneActorActed(GenesysEncounterTracker.actorRefFromTarget(target));
    }
    static async #markUnacted(_event, target) {
        await markSceneActorUnacted(GenesysEncounterTracker.actorRefFromTarget(target));
    }
    static async #openActor(_event, target) {
        resolveInitiativeActorReference(GenesysEncounterTracker.actorRefFromTarget(target))?.sheet?.render?.(true);
    }
    static async #magic54(){
      try{
        const scene=canvas.scene,state=readSceneInitiativeState(scene),actor=resolveInitiativeActorReference(state.activeActorRef);
        if(!actor||(!game.user.isGM&&(!actor.isOwner||!state.entries.some(e=>e.actorRef===state.activeActorRef&&e.side==='pc'))))throw Error('Not your active turn.');
        if(!game.genesysMagic?.getActorState(actor)?.canCastAny)throw Error('No cast-ready magic skill.');
        const check=()=>{
          const now=readSceneInitiativeState(scene);
          if(canvas.scene!==scene||now.status!=='active'||now.activeActorRef!==state.activeActorRef||now.activeActivationId!==state.activeActivationId||now.round!==state.round)throw Error('Encounter turn changed. Reopen Magic.');
          const eligibility=getSceneTurnActionEligibility(actor,'action',scene);
          if(!eligibility.allowed)throw Error(eligibility.reason);
        };
        check();
        game.genesysMagicComposer.book(actor,{check});
      }catch(error){ui.notifications.warn(String(error.message??error));}
    }
    static async #potion50(){
      try{
       const scene=canvas.scene,state=readSceneInitiativeState(scene),actor=resolveInitiativeActorReference(state.activeActorRef),view=potionView50(actor,scene);
       if(!view||!view.available)return;
       if(view.resume){await drinkPotion50(actor,{resume:true},scene);return;}
       const items=potionOptions50(actor),revision=painkillerState(actor).revision;
       let id=items[0]?.id;
       if(items.length>1){
        const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
        id=await foundry.applications.api.DialogV2.wait({window:{title:'Health Potion'},content:'<p>One Maneuver - heals up to '+potionNext50(actor)+' wounds.</p><select name="dose">'+items.map(i=>'<option value="'+esc(i.id)+'">'+esc(i.name)+' ('+i.system.quantity+')</option>').join('')+'</select>',buttons:[{action:'drink',label:'Drink',callback:(_e,_b,d)=>d.element.querySelector('[name=dose]').value},{action:'cancel',label:'Cancel',callback:()=>null}],rejectClose:false});
       }
       if(!id)return;
       if(canvas.scene!==scene||readSceneInitiativeState(scene).revision!==state.revision)throw Error('Encounter changed. Reopen the potion control.');
       await drinkPotion50(actor,{itemId:id,revision},scene);
      }catch(error){ui.notifications.warn(error.message);}
    }
    static async #useAction() {
        const state = readSceneInitiativeState();
        const actor = resolveInitiativeActorReference(state.activeActorRef);
        if (!actor)
            return;
        try {
            await useSceneTurnAction(actor);
        }
        catch (error) {
            ui?.notifications?.warn?.(String(error?.message ?? error));
        }
    }
    static async #disengage(){
        if(!game.user.isGM){ui.notifications.warn('The GM confirms engagement and Grapple circumstances.');return;}
        const actor=resolveInitiativeActorReference(readSceneInitiativeState().activeActorRef);if(!actor)return;
        const choice=await foundry.applications.api.DialogV2.wait({window:{title:'Disengage from all adversaries'},content:'<p>One maneuver clears all engagements. Grapple requires two maneuvers and takes precedence over Tumble. Move the token to the appropriate short-range position afterwards.</p><label><input type="checkbox" name="grapple">An active Grapple requires two maneuvers</label><label><input type="checkbox" name="tumble">Use Tumble (once per round, 2 strain, incidental)</label>',buttons:[{action:'use',label:'Confirm and disengage',callback:(_e,_b,d)=>({confirmed:true,grapple:d.element.querySelector('[name=grapple]').checked,tumble:d.element.querySelector('[name=tumble]').checked})},{action:'cancel',label:'Cancel',callback:()=>null}],rejectClose:false});
        if(choice)try{await disengageActor(actor,choice);}catch(e){ui.notifications.warn(e.message);}
    }
    static async #exchangeAction(){
        const actor=resolveInitiativeActorReference(readSceneInitiativeState().activeActorRef);
        if(!actor)return;
        try{await exchangeActionForManeuver(actor);}catch(e){ui.notifications.warn(e.message);}
    }
    static async #useManeuver() {
        const state = readSceneInitiativeState();
        const actor = resolveInitiativeActorReference(state.activeActorRef);
        if (!actor)
            return;
        try {
            await useSceneTurnManeuver(actor);
        }
        catch (error) {
            ui?.notifications?.warn?.(String(error?.message ?? error));
        }
    }
    static async #endTurn() {
        const state = readSceneInitiativeState();
        const actor = resolveInitiativeActorReference(state.activeActorRef);
        if (!actor)
            return;
        try {
            await endSceneInitiativeTurn(actor);
        }
        catch (error) {
            ui?.notifications?.warn?.(String(error?.message ?? error));
        }
    }
    static async #recoverTurn(_event,target) {
        target.disabled=true;
        try { await recoverSceneTurn(target.dataset.recoveryKey); }
        catch(error){ui.notifications.warn(error.message);}
        finally {target.disabled=false;void this.render({force:true});}
    }
    static async #forceEndTurn() {
        try {
            await forceEndCurrentSceneTurn();
        }
        catch (error) {
            ui?.notifications?.warn?.(String(error?.message ?? error));
        }
    }
    static async #unclaim() { await unclaimSceneInitiative(); }
    static async #rewindTurn() { await rewindSceneInitiativeTurn(); }
    static async #roundDown() { await adjustSceneInitiativeRound(-1); }
    static async #roundUp() { await adjustSceneInitiativeRound(1); }
    static async #slotUp(_event, target) {
        await moveSceneSlot(GenesysEncounterTracker.slotIndexFromTarget(target), -1);
    }
    static async #slotDown(_event, target) {
        await moveSceneSlot(GenesysEncounterTracker.slotIndexFromTarget(target), 1);
    }
    static async #slotToggleSide(_event, target) {
        const index = GenesysEncounterTracker.slotIndexFromTarget(target);
        const state = readSceneInitiativeState();
        const slot = state.slots[index];
        if (slot)
            await setSceneSlotSide(index, slot.side === "pc" ? "npc" : "pc");
    }
    static async #startNextRound() {
        if (!game?.user?.isGM)
            return;
        try {
            await startNextSceneInitiativeRound({ waivePendingSpecials: true });
        }
        catch (error) {
            ui?.notifications?.warn?.(String(error?.message ?? error));
        }
    }
    static async #useActivation(_event, target) {
        const id = GenesysEncounterTracker.activationIdFromTarget(target);
        if (!id)
            return;
        const state = readSceneInitiativeState();
        const activation = state.activationEntitlements.find((row) => row.id === id);
        const actor = activation ? resolveInitiativeActorReference(activation.actorRef) : null;
        if (!activation || activation.kind !== "extra" || !actor)
            return;
        if (!canControlActor(actor)) {
            ui?.notifications?.warn?.("You do not control this participant.");
            return;
        }
        try {
            await claimSceneInitiativeActivation(id);
        }
        catch (error) {
            ui?.notifications?.warn?.(String(error?.message ?? error));
        }
    }
    static async #markDefeated(_event, target) {
        if (!game?.user?.isGM)
            return;
        const ref = GenesysEncounterTracker.actorRefFromTarget(target);
        if (ref)
            await setSceneParticipantStatus(ref, "defeated");
    }
    static async #markOutOfFight(_event, target) {
        if (!game?.user?.isGM)
            return;
        const ref = GenesysEncounterTracker.actorRefFromTarget(target);
        if (ref)
            await setSceneParticipantStatus(ref, "out-of-fight");
    }
    static async #markDead(_event, target) {
        if (!game?.user?.isGM)
            return;
        const ref = GenesysEncounterTracker.actorRefFromTarget(target);
        if (ref)
            await setSceneParticipantStatus(ref, "dead");
    }
    static async #reactivateParticipant(_event, target) {
        if (!game?.user?.isGM)
            return;
        const ref = GenesysEncounterTracker.actorRefFromTarget(target);
        if (ref)
            await setSceneParticipantStatus(ref, "active");
    }
    static async #addSelectedTokens() {
        if (!game?.user?.isGM)
            return;
        const selected = Array.isArray(canvas?.tokens?.controlled) ? canvas.tokens.controlled : [];
        if (!selected.length) {
            ui?.notifications?.warn?.("Select one or more tokens on the canvas first.");
            return;
        }
        const existing = new Set(readSceneInitiativeState().entries.map((row) => row.actorRef));
        let added = 0;
        for (const token of selected) {
            const actor = token?.actor;
            const ref = String(actor?.uuid ?? "");
            if (!actor || !ref || existing.has(ref))
                continue;
            await addSceneInitiativeParticipant(actor);
            existing.add(ref);
            added += 1;
        }
        if (added)
            ui?.notifications?.info?.(`Added ${added} participant${added === 1 ? "" : "s"} for initiative.`);
    }
    static async #removeParticipant(_event, target) {
        if (!game?.user?.isGM)
            return;
        const ref = GenesysEncounterTracker.actorRefFromTarget(target);
        if (ref && (!target.classList.contains("remove26")||readSceneInitiativeState().status==="collecting"))
            await removeSceneInitiativeParticipant(ref);
    }
}
export function openEncounterTracker(announce=true) {
    const scene=globalThis.canvas?.scene;
    if(announce&&game.user.isGM&&scene?.setFlag&&readSceneInitiativeState(scene).status==='collecting')
        void scene.setFlag('genesys-vtt','prepare18',String(Date.now())).catch(e=>ui.notifications.warn(e.message));
    if (!trackerApp)
        trackerApp = new GenesysEncounterTracker();
    void trackerApp.render({ force: true });
    return trackerApp;
}
export function getEncounterTracker() {
    return trackerApp;
}
//# sourceMappingURL=encounter-tracker.js.map

Hooks.on('updateActor',actor=>{
    if(trackerApp?.rendered && readSceneInitiativeState().entries.some(e=>e.actorRef===actor.uuid||resolveInitiativeActorReference(e.actorRef)===actor))void trackerApp.render({force:true});
});
setupPrompts(getEncounterTracker,openEncounterTracker);

for(const event of ['createItem','updateItem','deleteItem'])Hooks.on(event,item=>{if(trackerApp?.rendered&&item.parent?.uuid===readSceneInitiativeState().activeActorRef)void trackerApp.render({force:true});});
