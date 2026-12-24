import {labels47,preview47,immune47} from '../rules47.js';
import {sheet45} from "../herald45.js";
import {typeLabel as npcType43} from '../../domain/adversaries/actor-types.js';
import {mount42} from '../npc42.js';
import {ready as ready42} from '../equipment-state.js';
import {actorCombatSnapshot} from '../combat-service.js';
import {sheet32,guard32} from '../access32.js';
import {mountPresentation} from '../privacy27.js';
import {review} from '../review26.js';
import {bindTalents} from '../talents26.js';
import {getActorSkillDefinitions as getActorSkillDefinitions26} from '../skills-service.js';
import {temporaryWoundSummary,listVitalityActions} from '../item-runtime-v2052.js';
import {send37} from '../initiative-service.js';
import {mountEquipment} from '../equipment-ui.js';
import {ready} from '../equipment-state.js';
import {describeTalent,attachTalentHover} from "../talent-hover.js";
import {rememberSheetSize, releaseSheetSize} from "../character-sheet-window-polish.js";
import { heroicDockControls, runHeroicDockControl } from '../heroic-dock-controls-v1861.js';
import { applyActivationPulse } from "../heroic-pulse-v1852.js";
import { configureAura } from "../heroic-aura-v1851.js";
import { parsePoolFromElement, rollPoolToChat } from "../dice-ui.js";
import { constructAndRollToChat, parseStandardPoolInput } from "../pool-ui.js";
import { buildSkillSheetRows } from "../skill-ui.js";
import { prepareActorSkillEngineCheck, promptActorCheckCharacteristicChoice, rollPreparedActorCheckToChat } from "../check-ui.js";
import { buildInventoryRows } from "../items-service.js";
import { listCombatTargets, resolveCombatTargetReference, rollActorCombatAttackToChat, scheduleCriticalSecondaryPrompt, bindCombatTargetSelectors } from "../combat-service.js";
import { getActiveProfileId, updateActorSkillState } from "../skills-service.js";
import { getDevReactionState, setDevReactionState } from "../reaction-service.js";
import { collectActorTalents, grantCoreParry, grantCoreSecondWind, grantTerrinothFinesse } from "../talent-service-foundation.js";
import { executeActorActiveTalent, listActorActiveTalentActions } from "../talent-action-service.js";
import { buildCriticalSheetRows, getActorCriticalModifier, healCriticalInjury, inflictCriticalInjury, promptCriticalSecondaryResolution } from "../critical-service.js";
import { addActorCondition, getActorConditionRules, getActorConditionSummary, removeActorCondition } from "../condition-service.js";
import { registerRenderedCharacterSheet, unregisterRenderedCharacterSheet } from "../live-sheet-state.js";
import { joinPopcorn, readSceneInitiativeState, getInitiativeSheetContext, resetSceneInitiative, rollActorInitiative, startSceneInitiative } from "../initiative-service.js";
import { openEncounterTracker } from "../apps/encounter-tracker.js";
import { actorAdversaryContext, updateActorMinionGroupSkill } from "../adversary-service.js";
const { HandlebarsApplicationMixin } = foundry.applications.api;
const { ActorSheetV2 } = foundry.applications.sheets;
function readSignedInteger(root, selector, fallback = 0) {
    const input = root?.querySelector(selector);
    const value = Number(input?.value ?? fallback);
    return Number.isFinite(value) ? Math.trunc(value) : fallback;
}
function readInteger(root, selector, fallback = 0) {
    const input = root?.querySelector(selector);
    const value = Number(input?.value ?? fallback);
    return Number.isFinite(value) ? Math.max(0, Math.trunc(value)) : fallback;
}
function escapeHtml(value) {
    return String(value ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");
}
function talentRows(actor) {
    const catalog=new Map();
    for (const row of game.genesysContent?.getContent?.("talents") ?? []) for(const key of [row.id,row.sourceId]) if(key)catalog.set(key,row);
    const activeActions = listActorActiveTalentActions(actor);
    return collectActorTalents(actor).map((talent) => {
        const active = activeActions.find((row) => row.sourceId === talent.id) ?? null;
        return {
            id: talent.documentId,
            name: talent.label,
            tooltip:describeTalent(actor.items.get(talent.documentId),talent,catalog),
            sourceId: talent.id,
            sourceType: talent.sourceType,
            tier: talent.tier,
            ranked: talent.ranked,
            rank: talent.rank,
            activation: talent.activation,
            enabled: talent.enabled,
            ruleCount: talent.rules.length,
            notes: talent.notes,
            activeAction: active
        };
    });
}
function renderTalentQaPanel(root, actor) {
    root.querySelector(".genesys-talents-panel")?.remove();
    const inventory = root.querySelector(".genesys-inventory-panel");
    if (!inventory)
        return;
    const rows = talentRows(actor);
    const section = document.createElement("section");
    section.className = "genesys-panel genesys-talents-panel";
    const rowHtml = rows.length ? rows.map((talent) => {
        const active = talent.activeAction;
        const useButton = active
            ? `<button type="button" data-action="useTalent" data-source-id="${escapeHtml(active.sourceId)}" data-rule-id="${escapeHtml(active.ruleId)}" ${active.available ? "" : "disabled"} title="${escapeHtml(active.unavailableReason ?? "")}">Use</button>`
            : "";
        return `<div class="genesys-item-row genesys-simple-item-row" data-item-id="${escapeHtml(talent.id)}">
      <button type="button" class="genesys-item-name" data-action="editItem">${escapeHtml(talent.name)}${talent.ranked ? ` ${talent.rank}` : ""}</button>
      <span>Tier ${talent.tier} · ${escapeHtml(talent.activation)} · ${talent.ruleCount} Rule Element${talent.ruleCount === 1 ? "" : "s"} · ${talent.enabled ? "Enabled" : "Disabled"}</span>
      <span class="genesys-item-actions">${useButton}<button type="button" data-action="deleteItem">×</button></span>
    </div>`;
    }).join("") : `<p class="genesys-empty-row">No Talents yet.</p>`;
    section.innerHTML = `<div class="genesys-panel-heading"><div><h2>Talents &amp; Rule Elements</h2><p>0.0.14D QA: Parry reactions, Finesse check overrides, and encounter-scoped active Talents.</p></div></div>
      <div class="genesys-item-createbar">
        <button type="button" data-action="grantParry">+ Parry / Increase Rank</button>
        <button type="button" data-action="grantFinesse">+ Finesse</button>
        <button type="button" data-action="grantSecondWind">+ Second Wind / Increase Rank</button>
        <button type="button" data-action="createItem" data-item-type="talent">+ Custom Talent</button>
      </div>
      <div class="genesys-item-table">${rowHtml}</div>`;
    inventory.before(section);
}
function ruleChoiceToCheckOptions(ruleChoice) {
    if (!ruleChoice)
        return {};
    return {
        characteristicOverrideId: ruleChoice.characteristicId,
        appliedRuleLabel: ruleChoice.talentLabel,
        sourceId: ruleChoice.talentId,
        ruleId: ruleChoice.ruleId
    };
}
export class GenesysCharacterSheet extends HandlebarsApplicationMixin(ActorSheetV2) {
    async render(...args){
        return sheet32(this,this.actor??this.document,(...opts)=>super.render(...opts),args);
    }
    
    get title() { return this.actor?.name ?? this.document?.name ?? ""; }
    static DEFAULT_OPTIONS = {
        classes: ["genesys-vtt", "genesys-character-sheet"],
        position: { width: 780, height: 700 },
        form: { closeOnSubmit: false, submitOnChange: true },
        actions: {
            activateItemVitality:async function(_e,b){try{await send37('itemVitality2052',this.actor,{itemId:b.dataset.itemId,effectId:b.dataset.effectId});await this.render({force:true})}catch(e){ui.notifications.warn(e.message)}},
            desk20:async function(_e,b){
              const a=this.actor,op=b.dataset.op;
              try{
                if(op==='fear'){if(game.user.isGM)await game.desk20.request('fear',a)}
                else if(op==='treat')await game.desk20.medical(a,b.closest('[data-critical-id]')?.dataset.criticalId);
                else await game.desk20.send(a,op);
              }catch(e){ui.notifications.warn(e.message)}
            },
            potion19: async function(){
                try{await game.genesysPainkillers.requestPotion(this.actor)}catch(e){ui.notifications.warn(e.message)}
            },
            ready19: async function(){
                try{await game.genesysArchetypes.requestReady(this.actor)}catch(e){ui.notifications.warn(e.message)}
            },
            activateHeroic: this.#activateHeroic,
            upgradeHeroic: this.#upgradeHeroic,
            heroicAura: this.#heroicAura,
            heroicPulse: this.#heroicPulse,
            heroicRenewal: this.#heroicRenewal,
            heroicEffect: this.#heroicEffect,
            configureHeroicPrimary: this.#configureHeroicPrimary,
            rollNarrativeDice: this.#rollNarrativeDice,
            constructAndRoll: this.#constructAndRoll,
            toggle42:async function(){
                if(!game.user?.isGM||actorAdversaryContext(this.actor).rolePc)return;
                this._dispose42?.();this._dispose42=null;
                this._edit42=!this._edit42;
                await this.render({force:true});
            },
            rollSkill: this.#rollSkill,
            createItem: this.#createItem,
            editItem: this.#editItem,
            deleteItem: this.#deleteItem,
            grantParry: this.#grantParry,
            grantFinesse: this.#grantFinesse,
            grantSecondWind: this.#grantSecondWind,
            useTalent: this.#useTalent,

            rollCombatWeapon: this.#rollCombatWeapon,
            extinguish47:async function(){if(game.user.isGM&&game.user.id===game.users.activeGM?.id)await this.actor.unsetFlag("genesys-vtt","burn47");},
            preview47,rollCritical: this.#rollCritical,
            healCritical: this.#healCritical,
            resolveCriticalSecondary: this.#resolveCriticalSecondary,
            addCondition: this.#addCondition,
            toggleFear: this.#toggleFear,
            removeCondition: this.#removeCondition,
            joinPopcorn: async function(){
                openEncounterTracker();
                if(readSceneInitiativeState().entries.some(e=>e.actorRef===this.actor.uuid))return;
                try{await joinPopcorn(this.actor);}catch(e){ui.notifications.warn(e.message);}
            },
            rollInitiative: this.#rollInitiative,
            startInitiative: this.#startInitiative,
            resetInitiative: this.#resetInitiative,
            openEncounterTracker: this.#openEncounterTracker
        },
        window: { resizable: true }
    };
    static async #heroicEffect(_event,target) {
        target.disabled=true;
        try {await runHeroicDockControl(this.actor,target.dataset.effect);this.render(false);}
        catch(error){ui.notifications.warn(error.message);}
        finally{target.disabled=false;}
    }
    static async #configureHeroicPrimary() {
        try {await (await import('../heroic-primary-ui.js')).configurePrimary(this.actor);}
        catch(error){ui.notifications.warn(error.message);}
    }
    static async #heroicRenewal(_event,target) {
        target.disabled=true;
        try { await (await import('../heroic-renewal-ui-v1856.js')).promptRenewal(this.actor); }
        catch(error){ui.notifications.warn(error.message);}
        finally{target.disabled=false;}
    }
    static async #heroicPulse(_event,target) {
        target.disabled=true;
        try { await applyActivationPulse(this.actor,target.dataset.kind,target.dataset.phase); }
        catch(error){ui.notifications.warn(error.message);}
        finally{target.disabled=false;}
    }
    static async #heroicAura(_event, target) {
        target.disabled=true;
        try { await configureAura(this.actor,target.dataset.kind); }
        catch(error){ui.notifications.warn(error.message);}
        finally{target.disabled=false;}
    }
    static async #upgradeHeroic(_event, target) {
        target.disabled = true;
        try { if (await game.genesysHeroicLive.purchaseUpgrade(this.actor, target.dataset.upgrade, target.dataset.effectId)) this.render(false); }
        catch (error) { ui.notifications.warn(error.message); }
        finally { target.disabled = false; }
    }
    static async #activateHeroic(_event, target) {
        target.disabled = true;
        try { await game.genesysHeroicLive.requestActivation(this.actor); }
        catch (error) { ui.notifications.warn(error.message); }
        finally { target.disabled = false; }
    }
    static PARTS = { main: { template: "systems/genesys-vtt/templates/actor/character-sheet.hbs" } };
    async _prepareContext(options) {
        const context = await super._prepareContext(options);
        const adversary = actorAdversaryContext(this.actor);
        const skills=buildSkillSheetRows(this.actor),inventory=buildInventoryRows(this.actor);
        let npc42=null;
        if(game.user?.isGM && !adversary.rolePc && !this._edit42){
            const rows=Object.values(skills).flat();
            const references=[...this.actor.items].filter(i=>i.type==='gear'&&i.flags?.['genesys-vtt']?.adversaryReference===true);
            npc42={
                kind43:npcType43(this.actor),
                ...actorCombatSnapshot(this.actor),
                stats:['brawn','agility','intellect','cunning','willpower','presence'].map(key=>{
                    const base=this.actor.system.characteristics[key];
                    return {key,base,value:game.genesysCriticalLifecycle?.effectiveCharacteristic?.(this.actor,key,base)??base};
                }),
                trained:rows.filter(r=>r.rank||r.groupSkill),
                other:rows.filter(r=>!r.rank&&!r.groupSkill),
                weapons:inventory.weapons.map(w=>({...w,ready:ready42(this.actor.items.get(w.id),this.actor)})),
                equipment:[...inventory.armor,...inventory.gear.filter(i=>!references.some(r=>r.id===i.id)),...inventory.attachments],
                actions:[...references,...[...this.actor.items].filter(i=>i.type==='actionTemplate')].map(i=>({id:i.id,name:i.name,notes:i.system.notes||i.system.description}))
            };
        }
        return {
            ...context,
            defenseBreakdown:game.genesysPhysicalRules?['melee','ranged'].map(axis=>({axis,...game.genesysPhysicalRules.actorDefense(this.actor,axis)})):[],
            heroicLive: game.genesysHeroic?.liveSummary?.(this.actor),
            heroicControls: heroicDockControls(this.actor).effectControls,
            ready19:game.genesysArchetypes?.hasArchetypeAbility?.(this.actor,'ready-for-adventure'),
            heroicGm: Boolean(game.user?.isGM && game.users?.activeGM?.id === game.user.id),
            actor: this.actor,
            system: this.actor.system,
            actorProfile: {
                ...adversary,
                nemesisExtraOn: adversary.roleNemesis && Number(this.actor.system?.extraActivations ?? 0) > 0,
                nemesisExtraOff: !(adversary.roleNemesis && Number(this.actor.system?.extraActivations ?? 0) > 0)
            },
            adversary,
            skills,npc42,
            temporaryWounds:temporaryWoundSummary(this.actor,canvas.scene).total,vitalityActions:listVitalityActions(this.actor),
            inventory,
            load38: game.genesysPhysicalRules?.loadDetails?.(this.actor),
            talents: talentRows(this.actor),
            combatTargets: listCombatTargets(this.actor),
            activeProfileId: getActiveProfileId(),
            reactionDev: getDevReactionState(this.actor),
            labels47,immune47:immune47(this.actor),burn47:this.actor.getFlag("genesys-vtt","burn47"),criticals: buildCriticalSheetRows(this.actor),
            criticalModifier: getActorCriticalModifier(this.actor),
            conditionSummary: getActorConditionSummary(this.actor),
            conditionRules: getActorConditionRules(this.actor),
            initiative: getInitiativeSheetContext(this.actor),
            editable: this.isEditable,
            canStat44: this.isEditable && game.user.isGM,
            foundryVersion: String(game?.version ?? game?.release?.version ?? "unknown"),
            systemVersion: String(game?.system?.version ?? "0.0.14")
        };
    }
    async _onRender(context, options) {
        this._dispose42?.();
        this._dispose42=null;
        await super._onRender(context, options);
        bindCombatTargetSelectors(this.element, this.actor);
        guard32(this.element,this.actor);
        rememberSheetSize(this);
        mountPresentation(this.element,this.actor);
        this.element.querySelector('[data-back42]')?.remove();
        if(this._edit42 && game.user?.isGM && this.actor.system.role!=='pc'){
            const back=document.createElement('button');
            back.type='button';back.className='gv33-trigger';back.dataset.back42='';
            back.textContent='NPC overview';
            back.onclick=e=>{e.preventDefault();e.stopPropagation();this._edit42=false;this.render({force:true})};
            this.element.querySelector('.window-header')?.append(back);
        }
        sheet45(this);
        const overview=this.element.querySelector('[data-npc42]');
        if(overview){
            registerRenderedCharacterSheet(this.actor,this);
            this._dispose42=mount42(this,overview);
            if(game.user.isGM)for(const el of overview.querySelectorAll('[data-stat44]')){
                const base=Number(el.dataset.base),effective=el.value;
                el.onfocus=()=>{el.value=base;el.select()};
                el.onkeydown=e=>{if(['Escape','Enter'].includes(e.key)){e.preventDefault();e.stopPropagation();if(e.key==='Escape')el.value=base;el.blur()}};
                el.onchange=e=>e.stopPropagation();
                el.onblur=async()=>{
                    const n=el.valueAsNumber,k=el.dataset.stat44;
                    el.value=effective;
                    if(n===base||!game.user.isGM)return;
                    if(!Number.isInteger(n)||n<1||n>6||!['brawn','agility','intellect','cunning','willpower','presence'].includes(k)||this.actor.system.characteristics[k]!==base)return ui.notifications.warn('Check the base value (1–6) and try again.');
                    try{await this.actor.update({['system.characteristics.'+k]:n})}catch(e){ui.notifications.warn(e.message)}
                };
            }
            return;
        }
        if(this._edit42&&game.user.isGM&&this.actor.system.role!=='pc'){
            const panel=this.element.querySelector('.genesys-inventory-panel');
            const quick=panel?.querySelector('.attack29');
            if(quick){
                panel.querySelector('[data-equipment485]')?.remove();
                const box=document.createElement('div');
                box.dataset.equipment485='';
                box.innerHTML='<b data-vault42 hidden></b><div data-attacks45></div>';
                quick.after(box);
                this._dispose42=mount42(this,panel,true);
            }
        }
        attachTalentHover(this.element);
        bindTalents(this.element,this.actor,getActorSkillDefinitions26(this.actor));
        const root = this.element;
        if (!root)
            return;
        const sheetBody = root.querySelector("[data-genesys-sheet-tabs]");
        if (sheetBody) sheetBody.genesysPortraitActor = this.actor;
        registerRenderedCharacterSheet(this.actor, this);
        requestAnimationFrame(()=>{if(root.isConnected)mountEquipment(root,this.actor)});
        renderTalentQaPanel(root, this.actor);
        for (const input of Array.from(root.querySelectorAll("[data-skill-rank]"))) {
            input.addEventListener("change", async (event) => {
                event.stopPropagation();
                const row = input.closest("[data-skill-id]");
                const skillId = row?.dataset.skillId;
                if (!skillId)
                    return;
                const rank = Math.min(5, readInteger(row, "[data-skill-rank]", 0));
                await updateActorSkillState(this.actor, skillId, { rank });
            });
        }
        for (const input of Array.from(root.querySelectorAll("[data-skill-career]"))) {
            input.addEventListener("change", async (event) => {
                event.stopPropagation();
                const row = input.closest("[data-skill-id]");
                const skillId = row?.dataset.skillId;
                if (!skillId)
                    return;
                await updateActorSkillState(this.actor, skillId, { career: input.checked });
            });
        }
        for (const input of Array.from(root.querySelectorAll("[data-minion-group-skill]"))) {
            input.addEventListener("change", async (event) => {
                event.stopPropagation();
                const row = input.closest("[data-skill-id]");
                const skillId = row?.dataset.skillId;
                if (!skillId)
                    return;
                await updateActorMinionGroupSkill(this.actor, skillId, input.checked);
                await this.render({ force: true });
            });
        }
        const parryEnabled = root.querySelector("[data-dev-parry-enabled]");
        parryEnabled?.addEventListener("change", async (event) => {
            event.stopPropagation();
            await setDevReactionState(this.actor, { parryEnabled: parryEnabled.checked });
        });
        const parryRank = root.querySelector("[data-dev-parry-rank]");
        parryRank?.addEventListener("change", async (event) => {
            event.stopPropagation();
            await setDevReactionState(this.actor, { parryRank: readInteger(root, "[data-dev-parry-rank]", 1) });
        });
    }
    static async #rollNarrativeDice(_event, target) {
        const root = target.closest(".genesys-dice-lab");
        if (!root)
            return;
        await rollPoolToChat(parsePoolFromElement(root), this.actor?.name ?? "Genesys Roll", this.actor?.id ?? "", this.actor);
    }
    static async #constructAndRoll(_event, target) {
        const root = target.closest(".genesys-pool-builder");
        if (!root)
            return;
        await constructAndRollToChat(parseStandardPoolInput(root), this.actor?.name ?? "Genesys Check", this.actor?.id ?? "", this.actor);
    }
    static async #rollSkill(_event, target) {
        const row = target.closest("[data-skill-id]");
        const panel = target.closest(".genesys-skills-panel");
        const skillId = row?.dataset.skillId;
        if (!row || !skillId)
            return;
        const mode = panel?.querySelector("[data-check-mode]")?.value ?? "standard";
        const rankOverride = this.actor?.system?.role === "minion" ? undefined : readInteger(row, "[data-skill-rank]", 0);
        const ruleChoice = await promptActorCheckCharacteristicChoice(this.actor, skillId, { tags: ["skill-check"] });
        const prepared = await review(this.actor,skillId,{
            mode,
            rankOverride,
            characteristicOverrideId: ruleChoice?.characteristicId,
            appliedRuleLabel: ruleChoice?.talentLabel,
            difficulty: readInteger(panel, "[data-skill-difficulty]", 2),
            opponentCharacteristic: readInteger(panel, "[data-opponent-characteristic]", 2),
            opponentSkillRank: readInteger(panel, "[data-opponent-skill-rank]", 2),
            assistantCharacteristic: readInteger(panel, "[data-assistant-characteristic]", 2),
            assistantSkillRank: readInteger(panel, "[data-assistant-skill-rank]", 2),
            extraHelpers: readInteger(panel, "[data-extra-helpers]", 0)
        },prepareActorSkillEngineCheck);
        if(!prepared)return;
        await rollPreparedActorCheckToChat(prepared, this.actor?.name ?? "Genesys Skill Check", this.actor?.id ?? "", this.actor);
    }
    static async #createItem(_event, target) {
        const type = String(target.dataset.itemType ?? "gear");
        const allowed = new Set(["weapon", "armor", "gear", "attachment", "talent"]);
        if (!allowed.has(type))
            return;
        const defaults = {
            weapon: { name: "New Weapon", type: "weapon", system: { skillId: "melee", damage: 0, critical: 0, range: "engaged", equipped: true } },
            armor: { name: "New Armor", type: "armor", system: {} },
            gear: { name: "New Gear", type: "gear", system: { quantity: 1 } },
            attachment: { name: "New Attachment", type: "attachment", system: { hardPointCost: 1 } },
            talent: { name: "New Talent", type: "talent", system: { sourceId: `custom-talent:${Date.now()}`, sourceType: "custom", tier: 1, ranked: false, rank: 1, activation: "passive", enabled: true, tags: [], rules: [], notes: "" } }
        };
        const created = await this.actor.createEmbeddedDocuments("Item", [defaults[type]]);
        created?.[0]?.sheet?.render?.(true);
        await this.render({ force: true });
    }
    static async #editItem(_event, target) {
        const row = target.closest("[data-item-id]");
        row?.dataset.itemId && this.actor.items?.get?.(row.dataset.itemId)?.sheet?.render?.(true);
    }
    static async #deleteItem(_event, target) {
        const row = target.closest("[data-item-id]");
        const item = row?.dataset.itemId ? this.actor.items?.get?.(row.dataset.itemId) : null;
        if (item) {
            await item.delete();
            await this.render({ force: true });
        }
    }
    static async #grantParry() {
        const existing = collectActorTalents(this.actor).find((talent) => talent.id === "core-talent:parry");
        await grantCoreParry(this.actor, existing ? Math.min(5, existing.rank + 1) : 1);
        await this.render({ force: true });
    }
    static async #grantFinesse() {
        await grantTerrinothFinesse(this.actor);
        await this.render({ force: true });
    }
    static async #grantSecondWind() {
        const existing = collectActorTalents(this.actor).find((talent) => talent.id === "core-talent:second-wind");
        await grantCoreSecondWind(this.actor, existing ? existing.rank + 1 : 1);
        await this.render({ force: true });
    }
    static async #useTalent(_event, target) {
        const sourceId = String(target.dataset.sourceId ?? "");
        const ruleId = String(target.dataset.ruleId ?? "");
        if (!sourceId || !ruleId)
            return;
        try {
            await executeActorActiveTalent(this.actor, sourceId, ruleId);
            await this.render({ force: true });
        }
        catch (error) {
            ui?.notifications?.warn?.(String(error?.message ?? error));
        }
    }
    static async #rollCombatWeapon(_event, target) {
        const row = target.closest("[data-item-id]");
        const panel = target.closest(".genesys-inventory-panel,[data-npc42]");
        const unarmed=target.dataset.unarmed==='true';
        const item = unarmed?{id:'unarmed',name:'Unarmed',type:'weapon',system:{skillId:'brawl',attackMode:'melee',damageCharacteristic:'brawn',damage:0,critical:5,range:'engaged',equipped:true,qualities:[{id:'knockdown',rank:1},...(panel?.querySelector('[data-unarmed-strain]')?.checked?[{id:'stun-damage',rank:1}]:[])]}}:row?.dataset.itemId ? this.actor.items?.get?.(row.dataset.itemId) : null;
        const targetRef = panel?.querySelector("[data-combat-target]")?.value;
        const targetRange = panel?.querySelector("[data-combat-range]")?.value ?? "engaged";
        const defender = targetRef ? resolveCombatTargetReference(targetRef) : null;
        if (!item)
            return;
        if (!defender) {
            ui?.notifications?.warn?.("Select a combat target Actor first.");
            return;
        }
        try {
            const skillId = String(item?.system?.skillId ?? "melee");
            const ruleChoice = await promptActorCheckCharacteristicChoice(this.actor, skillId, { tags: ["combat", "weapon-attack"] });
            if (ruleChoice)
                ui?.notifications?.info?.(`${ruleChoice.talentLabel}: using ${ruleChoice.characteristicId} for this check. Weapon damage characteristic is unchanged.`);
            const options=ruleChoiceToCheckOptions(ruleChoice);
            const conditional=item.getFlag?.('genesys-vtt','conditionalQualities');
            if(conditional?.length){
                options.sourceVariant=await foundry.applications.api.DialogV2.wait({window:{title:'Elemental variant'},content:'<p>Choose this creature’s source variant. Only its matching weapon quality is enabled.</p>',buttons:[...conditional.map(q=>({action:q.variant,label:q.variant})),{action:'cancel',label:'Cancel'}],rejectClose:false});
                if(!options.sourceVariant||options.sourceVariant==='cancel')return;
            }
            if(panel?.querySelector('[data-two-weapons]')?.checked){
                const others=[...this.actor.items].filter(i=>i.type==='weapon'&&i.id!==item.id&&ready(i,this.actor));
                const second=await foundry.applications.api.DialogV2.wait({window:{title:'Two-weapon attack'},content:'<p>Confirm both weapons can be wielded one-handed. The combined check uses the lower skill and characteristic, and the higher difficulty +1. The second hit costs 2 Advantage or 1 Triumph.</p>',buttons:[...others.map(i=>({action:i.id,label:i.name})),{action:'cancel',label:'Cancel'}],rejectClose:false});
                if(!second||second==='cancel')return;options.secondaryItemId=second;options.oneHandedConfirmed=true;
                const secondItem=this.actor.items.get(second),choice=await promptActorCheckCharacteristicChoice(this.actor,secondItem.system.skillId,{tags:["combat","weapon-attack"]});
                options.secondaryCharacteristicOverrideId=ruleChoiceToCheckOptions(choice).characteristicOverrideId;
            }
            const {listAttackAmmunition}=await import('../item-mechanics-v2052.js');
            const ammo=listAttackAmmunition(this.actor,item,defender);
            if(ammo.length){
                const selected=await foundry.applications.api.DialogV2.wait({window:{title:'Special ammunition'},content:'<p>Choose ammunition for this attack. One unit is used on the roll.</p>',buttons:[{action:'normal',label:'Normal attack',default:true},...ammo.map(a=>({action:'ammo:'+a.id,label:a.name+' ('+a.quantity+')'})),{action:'cancel',label:'Cancel'}],rejectClose:false});
                if(!selected||selected==='cancel')return;
                if(selected.startsWith('ammo:'))options.ammoId=selected.slice(5);
            }
            await rollActorCombatAttackToChat(this.actor, item, defender, targetRange, options);
        }
        catch (error) {
            ui?.notifications?.warn?.(String(error?.message ?? error));
        }
    }
    static async #rollCritical(_event, target) {
        if(!game.user.isGM)return;
        const panel = target.closest(".genesys-critical-lab,.genesys-critical-panel,.genesys-biography-critical-dropdown");
        const result = await inflictCriticalInjury(this.actor, {
            table47:panel?.querySelector("[data-table47]")?.value,viciousRank: readInteger(panel, "[data-critical-vicious]", 0),
            extraActivations: readInteger(panel, "[data-critical-extra-activations]", 0),
            flatModifier: readSignedInteger(panel, "[data-critical-flat-modifier]", 0)
        }, "dev:critical-lab");

        if (result.state.secondaryStatus === "pending")
            scheduleCriticalSecondaryPrompt(this.actor, result.state.id);
    }
    static async #resolveCriticalSecondary(_event, target) {
        const criticalId = target.closest("[data-critical-id]")?.dataset.criticalId;
        if (criticalId)
            await promptCriticalSecondaryResolution(this.actor, criticalId);
    }
    static async #healCritical(_event, target) {
        const criticalId = target.closest("[data-critical-id]")?.dataset.criticalId;
        if (criticalId && game.user.isGM)
            await healCriticalInjury(this.actor, criticalId);
    }
    static async #toggleFear(_event,target) {
        if(!this.actor.isOwner||target.disabled)return;
        target.disabled=true;
        try{
            const active=getActorConditionSummary(this.actor).active.find(c=>c.conditionId==='fear');
            if(active)await removeActorCondition(this.actor,active.id);
            else await addActorCondition(this.actor,'fear',{sourceId:'manual:fear',durationType:'manual',ignoreImmunity:game.user?.isGM===true});
        }finally{target.disabled=false}
    }
    static async #addCondition(_event, target) {
        const conditionId = String(target.dataset.conditionId ?? "");
        if (["staggered", "immobilized", "disoriented","prone"].includes(conditionId))
            await addActorCondition(this.actor, conditionId, { sourceId: "dev:condition-lab", durationType: "manual", ignoreImmunity:game.user?.isGM===true });
    }
    static async #removeCondition(_event, target) {
        const conditionStateId = target.dataset.conditionStateId;
        if (conditionStateId)
            await removeActorCondition(this.actor, conditionStateId);
    }
    static async #rollInitiative(_event, target) {
        const panel = target.closest(".genesys-initiative-panel,.genesys-biography-initiative-status");
        const side = panel?.querySelector("[data-initiative-side]")?.value ?? (this.actor.system.role==="pc"||!game.user.isGM?"pc":"npc");
        const skill = panel?.querySelector("[data-initiative-skill]")?.value ?? "vigilance";
        try {
            await rollActorInitiative(this.actor, side, skill);
        }
        catch (error) {
            ui?.notifications?.warn?.(String(error?.message ?? error));
        }
    }
    static async #startInitiative() {
        try {
            await startSceneInitiative();
            openEncounterTracker();
        }
        catch (error) {
            ui?.notifications?.warn?.(String(error?.message ?? error));
        }
    }
    static async #resetInitiative() {
        await resetSceneInitiative();
    }
    static async #openEncounterTracker() {
        openEncounterTracker();
    }
    _onClose(options) {
        this._dispose42?.();this._dispose42=null;
        this._edit42=false;
        this._paused42=false;
        releaseSheetSize(this);
        unregisterRenderedCharacterSheet(this.actor, this);
        return super._onClose(options);
    }
}
//# sourceMappingURL=character-sheet.js.map
