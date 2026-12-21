import {resetPotionDay50} from '../potion-use50.js';
import {isGenesysActor,typeLabel} from '../../domain/adversaries/actor-types.js';
import {createGenesysChat} from '../chat21.js';
import {openGmHealth} from '../gm-health.js';
import {heroicDockControls,runHeroicDockControl} from '../heroic-dock-controls-v1861.js';
import { normalizeActorRole } from "../../domain/adversaries/index.js";

const SYSTEM_ID = "genesys-vtt";
const LAUNCHER_POSITION_SETTING = "gmDockLauncherPosition";
const { HandlebarsApplicationMixin, ApplicationV2 } = foundry.applications.api;
let gmDockApp = null;
const tools19=new Map();
const titles19={health:'Health & Recovery',gear:'Equipment & Crafting',hero:'Heroic Abilities',books:'Rules Library',session:'Session',strain:'Strain Recovery',rest:'Full Night’s Rest',maintenance:'System & Maintenance'};
function openTool19(key){
 if(!requireGm()||!Object.hasOwn(titles19,key))return;
 let app=tools19.get(key);
 if(!app){
  app=new GenesysGmDock({id:'genesys-tools-'+key,window:{title:titles19[key]},position:{width:520,height:'auto'}});
  app.tool19=key;tools19.set(key,app);
 }
 void app.render({force:true});if(app.minimized)void app.maximize?.();if(app.rendered)app.bringToFront?.();
 return app;
}
function compact19(){return game.settings?.get?.(SYSTEM_ID,'compactDock19')===true}

let gmDockLauncher = null;

let encounterAddPending = false;
let recoveryPending = false;

function integer(value, fallback = 0) {
  const number = Number(value ?? fallback);
  return Number.isFinite(number) ? Math.max(0, Math.trunc(number)) : fallback;
}

function escapeHtml(value) {
  const node = document.createElement("div");
  node.textContent = String(value ?? "");
  return node.innerHTML;
}

function requireGm({ notify = true } = {}) {
  const allowed = Boolean(game?.user?.isGM);
  if (!allowed && notify) ui?.notifications?.warn?.("GM Dock is available to the GM only.");
  return allowed;
}

function requireDockWriter() {
  if (!requireGm()) return false;
  if (game.users?.activeGM?.id === game.user.id) return true;
  ui.notifications.warn("Shared controls are managed by the active GM.");
  return false;
}

function characterActors() {
  return Array.from(game?.actors?.contents ?? game?.actors ?? []).filter((actor) => isGenesysActor(actor));
}

function actorXp(actor) {
  const snapshot = game?.genesysAdvancement?.snapshot?.(actor)?.xp ?? actor?.system?.xp ?? {};
  const starting = integer(snapshot.starting);
  const earned = integer(snapshot.earned);
  const spent = integer(snapshot.spent);
  return {
    starting,
    earned,
    spent,
    available: integer(snapshot.available, Math.max(0, starting + earned - spent))
  };
}

function actorSummary(actor) {
  const role = normalizeActorRole(actor?.system?.role ?? (actor?.hasPlayerOwner ? "pc" : "rival"));
  const xp = actorXp(actor);
  return {
    id: String(actor?.id ?? ""),
    name: String(actor?.name ?? "Unnamed Actor"),
    img: String(actor?.img ?? "icons/svg/mystery-man.svg"),
    role,
    roleLabel: typeLabel(actor) || role,
    isPc: role === "pc",
    xp
  };
}

export function encounterSummary() {
  const state = game?.genesysVtt?.initiative?.sceneState?.() ?? {};
  const status = String(state.status ?? "collecting");
  const mode = String(state.mode ?? "side-slots");
  const entries = Array.from(state.entries ?? []);
  const activeRefs = new Set(entries.filter(entry => (entry.encounterStatus ?? "active") === "active").map(entry => entry.actorRef));
  const activations = Array.from(state.activationEntitlements ?? []);
  const regular = activations.filter(row => row.kind !== "gm-override" && activeRefs.has(row.actorRef));
  const current = activations.find(row => row.id === state.activeActivationId);
  const labels = { active: "Active", defeated: "Defeated", "out-of-fight": "Out of Fight", dead: "Dead" };
  return {
    status,
    statusLabel: status === "active" ? "Active" : status === "ended" ? "Ended" : "Preparing",
    active: status === "active",
    mode,
    modeLabel: mode === "popcorn" ? "Popcorn Initiative" : "Core Side Slots",
    round: integer(state.round, 1),
    participantCount: entries.length,
    activeCount: activeRefs.size,
    outCount: entries.length - activeRefs.size,
    usedCount: regular.filter(row => row.used).length,
    totalCount: regular.length,
    endRound: status === "active" && state.roundPhase === "end-round",
    activeActorRef: String(state.activeActorRef ?? ""),
    activeActorLabel: String(state.activeActorLabel || "Awaiting claim"),
    activeSourceLabel: current?.sourceLabel ?? "",
    participants: entries.map(entry => ({
      actorRef: entry.actorRef, name: entry.label || "Unnamed participant",
      sideLabel: entry.side === "pc" ? "PC" : "NPC",
      statusLabel: labels[entry.encounterStatus ?? "active"] ?? "Unknown",
      isOut: !activeRefs.has(entry.actorRef),
      isCurrent: state.activeActorRef === entry.actorRef
    }))
  };
}

function connectedUsers() {
  return Array.from(game?.users ?? []).filter((user) => user?.active).length;
}

export class GenesysGmDock extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: "genesys-gm-dock",
    classes: ["genesys-vtt", "genesys-gm-dock"],
    position: { width: 454, height: 'auto' },
    window: { title: "GM Dock", resizable: true },
    actions: {
      openRuleJournal: async function(_event, target){try{await game.genesysJournals.open(target.dataset.book);}catch(e){ui.notifications.error(e.message);}},
      consumables: async function(){try{await game.genesysConsumables.openConsumables();}catch(e){ui.notifications.warn(e.message);}},
      mountedCombat: async function(){try{await game.genesysMounts.openMountedCombat();}catch(e){ui.notifications.warn(e.message);}},
      itemModifications: async function(){try{await game.genesysItemModifications.openItemModifications();}catch(e){ui.notifications.warn(e.message);}},
      runes: async function(){try{await game.genesysRunes.openRunes();}catch(e){ui.notifications.warn(e.message);}},
      archetypeAbilities: async function(){try{await game.genesysArchetypes.openArchetypeAbilities();}catch(e){ui.notifications.warn(e.message);}},
      socialEncounter: async function(){try{await game.genesysSocial.openSocialEncounter();}catch(e){ui.notifications.warn(e.message);}},
      criticalEffects: async function(){try{await game.genesysCriticalLifecycle.recoverPending();}catch(e){ui.notifications.warn(e.message);}},
      environment: async function(){try{await game.genesysEnvironment.openEnvironment();}catch(e){ui.notifications.warn(e.message);}},
      repairEquipment: async function(){try{await game.genesysRepairs.openRepair();}catch(e){ui.notifications.warn(e.message);}},
      crafting: async function(){try{await game.genesysCrafting.openCrafting();}catch(e){ui.notifications.warn(e.message);}},
      resolveFear: async function(){try{if(!game.genesysFear)throw Error('Fear profiles are not ready.');await game.genesysFear.openFearPanel();}catch(e){ui.notifications.warn(e.message);}},
      criticalRecovery: async function(){try{await game.genesysCriticalRecovery.openCriticalRecovery();}catch(e){ui.notifications.warn(e.message);}},
      medicalCare: async function(){try{await game.genesysMedicalCare.openMedicalCare();}catch(e){ui.notifications.warn(e.message);}},
      painkillers: async function(){try{await game.genesysPainkillers.openPainkillers();}catch(e){ui.notifications.warn(e.message);}},
      openHealth: async function(){await openGmHealth();},
      panel19: (_event,target)=>{openTool19(target.dataset.panel)},
      points19: async function(){if(requireDockWriter())await (await import('../story-point-counter-v1833.js')).edit(game.genesysStoryPoints.snapshot(),true)},
      reset19: async function(){
        if(!requireGm())return;
        await game.settings.set(SYSTEM_ID,LAUNCHER_POSITION_SETTING,{left:12,top:520});
        await game.settings.set(SYSTEM_ID,'storyPointCounterPosition',{});
        window.dispatchEvent(new Event('resize'));ui.notifications.info('GM launcher and Story Points reset.');
      },
      openEncounter: this.#openEncounter,
      openParticipant: this.#openParticipant,
      addEncounterTokens: this.#addEncounterTokens,
      sessionControl: this.#sessionControl,
      activateHeroic: this.#activateHeroic,
      heroicEffect: this.#heroicEffect,
      recoverHeroic: this.#recoverHeroic,
      resetHeroicSession: this.#resetHeroicSession,
      applyNightRest: this.#applyNightRest,
      recoverEncounterStrain: this.#recoverEncounterStrain,
      refresh: this.#refresh,
      unavailable: this.#unavailable
    }
  };

  static PARTS = {
    main: { template: "systems/genesys-vtt/templates/gm/gm-dock-v1830.hbs" }
  };

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    if (!requireGm({ notify: false })) return { ...context, unauthorized: true };

    const key=this.tool19??'home';
    const base={...context,home:key==='home',compact:key==='home'&&compact19(),dockWriter:game.users?.activeGM?.id===game.user.id,dockWriterName:game.users?.activeGM?.name??'None'};
    if(base.home)return base;
    const actors = characterActors().map(actorSummary).sort((a, b) => a.name.localeCompare(b.name));
    const pcs = actors.filter((actor) => actor.isPc);
    const npcs = actors.filter((actor) => !actor.isPc);
    const totalAvailableXp = pcs.reduce((sum, actor) => sum + actor.xp.available, 0);
    const storyPoints = game?.genesysStoryPoints?.snapshot?.() ?? { player: 0, gm: 0, revision: 0, history: [] };

    return {
      ...base,
      [key==='session'?'sessionView':key]:true,
      terrinoth:game.settings.get(SYSTEM_ID,'terrinothTools19')==='on'||(game.settings.get(SYSTEM_ID,'terrinothTools19')!=='off'&&(game.settings.get(SYSTEM_ID,'rulesProfile')==='realms-of-terrinoth'||characterActors().some(a=>a.getFlag?.(SYSTEM_ID,'characterCreationDraft')?.settingId==='realms-of-terrinoth'||a.system?.profile?.settingId==='realms-of-terrinoth'||a.getFlag?.(SYSTEM_ID,'rulesProfile')==='realms-of-terrinoth'))),
      adventure:characterActors().some(a=>game.genesysArchetypes?.hasArchetypeAbility(a,'ready-for-adventure')),
      unauthorized: false,
      systemVersion: String(game?.system?.version ?? "0.0.1830"),
      dockWriter: game.users?.activeGM?.id === game.user.id,
      dockWriterName: game.users?.activeGM?.name ?? "No active GM",
      worldName: String(game?.world?.title ?? "Current World"),
      sceneName: String(canvas?.scene?.name ?? "No active Scene"),
      connectedUserCount: connectedUsers(),
      actorCount: actors.length,
      pcCount: pcs.length,
      npcCount: npcs.length,
      totalAvailableXp,
      session: game.genesysSession?.snapshot() ?? {},
      sessionHistory: (game.genesysSession?.snapshot().history ?? []).slice(0, 6).map(entry => ({ ...entry, label: entry.action === "start" ? "Started" : "Ended", timeLabel: new Date(entry.timestamp).toLocaleString() })),
      storyPoints,
      heroicRows: (key==='hero'?characterActors():[]).map(actor => ({...game.genesysHeroic?.liveSummary?.(actor),...heroicDockControls(actor,game.genesysHeroic?.secondaryOptions?.(actor)??[])})).filter(row => row?.selected),
      encounterRecovery: game.genesysEncounterRecovery?.recoveryRoster() ?? { ready: false },
      apothecaries: game.genesysRecovery?.listApothecaries?.() ?? [],
      recoveryRows: (key==='rest'?characterActors():[]).filter(actor => ["pc","rival","nemesis"].includes(actor.system?.role)).map(actor => {
        try { return game.genesysRecovery.nightRestPreview(actor); }
        catch (error) { return { id: actor.id, name: actor.name, blocked: true, reason: error.message }; }
      }),
      encounter: encounterSummary(),
      advancementReady: Boolean(game?.genesysAdvancement),
      encounterReady: Boolean(game?.genesysVtt?.encounter?.open)
    };
  }

  async _onRender(context, options) {
    await super._onRender(context, options);
    if(context.home){
      this.writer19=game.users?.activeGM?.id;
      const header=this.element.querySelector('.window-header');
      if(header){
        let toggle=header.querySelector('.fold19');
        if(!toggle){
          toggle=document.createElement('button');toggle.type='button';toggle.className='header-control icon fa-solid fold19';
          header.querySelector('.window-title')?.after(toggle);
          if(!toggle.parentNode)header.prepend(toggle);
          toggle.addEventListener('pointerdown',e=>e.stopPropagation());
          toggle.addEventListener('click',async e=>{
            e.stopPropagation();toggle.disabled=true;
            try{
              const short=!compact19();
              if(short)this.wide19=this.position.width;
              await game.settings.set(SYSTEM_ID,'compactDock19',short);
              await this.render({force:true});
              this.setPosition({width:short?382:this.wide19||454,height:'auto'});
            }finally{toggle.disabled=false}
          });
        }
        toggle.title=context.compact?'Expand GM Dock':'Collapse GM Dock';
        toggle.setAttribute('aria-label',toggle.title);
        toggle.setAttribute('aria-expanded',String(!context.compact));
        toggle.classList.toggle('fa-angles-up',!context.compact);
        toggle.classList.toggle('fa-angles-down',context.compact);
      }
    }
    if (!context.dockWriter) {
      const mutations = ["sessionControl", "applyNightRest", "recoverEncounterStrain", "addEncounterTokens", "resetHeroicSession", "activateHeroic", "heroicEffect", "recoverHeroic"];
      for (const action of mutations) for (const button of this.element.querySelectorAll(`[data-action="${action}"]`)) button.disabled = true;
    }
    if (context.unauthorized) {
      ui?.notifications?.warn?.("GM Dock is available to the GM only.");
      void this.close();
    }
  }

  _onClose(options) {
    if(tools19.get(this.tool19)===this)tools19.delete(this.tool19);
    if (gmDockApp === this) gmDockApp = null;
    return super._onClose(options);
  }

  static async #openParticipant(_event, target) {
    if (!requireGm()) return;
    const actor = game.genesysVtt?.initiative?.resolveActorRef?.(target.dataset.actorRef);
    if (!actor?.sheet) return ui.notifications.warn("Participant is no longer available in this scene.");
    actor.sheet.render(true);
  }

  static async #addEncounterTokens(_event, target) {
    if (!requireDockWriter() || encounterAddPending) return;
    const scene = canvas?.scene;
    const service = game.genesysVtt?.initiative;
    if (!scene || !service?.addSceneParticipant) return ui.notifications.warn("Open a scene before adding participants.");
    if (service.sceneState(scene).status !== "collecting") return ui.notifications.warn("Use Encounter Tracker to change participants after encounter start.");
    const selected = [...(canvas?.tokens?.controlled ?? [])];
    if (!selected.length) return ui.notifications.warn("Select one or more tokens on the canvas first.");
    encounterAddPending = true;
    target.disabled = true;
    let added = 0;
    try {
      for (const token of selected) {
        const actor = token.actor;
        if (!actor?.uuid) continue;
        const state = service.sceneState(scene);
        if (state.status !== "collecting") throw new Error("Encounter started. Remaining tokens were not added.");
        if (state.entries.some(entry => entry.actorRef === actor.uuid)) continue;
        await service.addSceneParticipant(actor, undefined, "vigilance", scene);
        added++;
      }
      ui.notifications.info(`Added ${added} participant${added === 1 ? "" : "s"} for initiative.`);
    } catch (error) { ui.notifications.warn(`${error.message} (${added} added.)`); }
    finally { encounterAddPending = false; target.disabled = false; refreshOpenDock(); }
  }

  static async #openEncounter() {
    if (!requireGm()) return;
    const open = game?.genesysVtt?.encounter?.open;
    if (!open) return ui?.notifications?.warn?.("Encounter Tracker is not ready.");
    open();
  }

  static async #recoverEncounterStrain(_event, target) {
    if (!requireDockWriter() || target.disabled) return;
    const row = target.closest("[data-encounter-recovery-row]");
    target.disabled = true;
    try {
      await game.genesysEncounterRecovery.recover(target.dataset.actorRef, row.querySelector("select").value, Number(row.querySelector("input").value));
    } catch (error) { ui.notifications.warn(error.message); }
    finally { target.disabled = false; refreshOpenDock(); if(this.rendered)void this.render({force:true}); }
  }

  static async #applyNightRest(_event, target) {
    if (!requireDockWriter() || recoveryPending) return;
    const panel = target.closest("[data-night-rest]");
    const confirmed = panel?.querySelector("[data-rest-confirmed]")?.checked === true;
    const rows = Array.from(panel?.querySelectorAll("[data-rest-actor]:checked") ?? []).map(input => ({ id: input.value, wounds: Number(input.dataset.wounds), strain: Number(input.dataset.strain) }));
    recoveryPending = true;
    target.disabled = true;
    try {
      if (!game.genesysRecovery) throw new Error("Recovery service unavailable.");
      const caregiverId=panel?.querySelector('[data-rest-caregiver]')?.value || '';
      let care=null;
      if(caregiverId){
        if(!confirmed)throw Error('Confirm a full night of rest first.');
        care=game.genesysRecovery.carePreview(caregiverId);
        if(!await foundry.applications.api.DialogV2.confirm({window:{title:'Apothecary care'},content:`<p>Confirm that all selected patients rested under this caregiver. Each heals ${1+care.bonus} wounds total, up to their current wounds; all strain is recovered. Other recovery effects remain GM-managed.</p>`,rejectClose:false}))return;
      }
      const result = await game.genesysRecovery.applyNightRest(rows, confirmed, care);
      if (result.applied.length) ui.notifications.info(`Full night of rest applied to ${result.applied.length} character(s).`);
      for (const failure of result.failed) ui.notifications.warn(`${failure.name}: ${failure.reason}`);
    } catch (error) { ui.notifications.warn(error.message); }
    finally { recoveryPending = false; target.disabled = false; refreshOpenDock(); if(this.rendered)void this.render({force:true}); }
  }

  static async #heroicEffect(_event,target) {
    if(!requireDockWriter() || target.disabled)return;
    target.disabled=true;
    try {await runHeroicDockControl(game.actors.get(target.dataset.actorId),target.dataset.effect);}
    catch(error){ui.notifications.warn(error.message);}
    finally{target.disabled=false;refreshOpenDock();}
  }
  static async #activateHeroic(_event, target) {
    if (!requireDockWriter() || target.disabled) return;
    target.disabled = true;
    try { await game.genesysHeroicLive.activate(game.actors.get(target.dataset.actorId)); }
    catch (error) { ui.notifications.warn(error.message); }
    finally { target.disabled = false; refreshOpenDock(); }
  }
  static async #recoverHeroic() {
    if (!requireDockWriter()) return;
    try { await game.genesysHeroicLive.recover(); ui.notifications.info("Interrupted activation restored."); }
    catch (error) { ui.notifications.warn(error.message); }
    finally { refreshOpenDock(); }
  }
  static async #resetHeroicSession(_event, target) {
    if (!requireDockWriter() || target.disabled) return;
    target.disabled = true;
    try {
      const actor = game.actors.get(target.dataset.actorId);
      const confirmed = target.closest("[data-heroic-row]")?.querySelector("input")?.checked === true;
      await game.genesysHeroic.resetActorSession(actor, confirmed);
      ui.notifications.info("Heroic uses reset and active duration cleared.");
    } catch (error) { ui.notifications.warn(error.message); }
    finally { target.disabled = false; refreshOpenDock(); }
  }

  static async #sessionControl(_event, target) {
    if (!requireDockWriter() || target.disabled) return;
    target.disabled = true;
    try {
      if (!game.genesysSession) throw new Error("Session service unavailable.");
      if(target.dataset.sessionAction==='end'){
        if(endPending) return;
        endPending=true;
        try { await openEndSession(); } finally { endPending=false; }
        return;
      }
      const options={};
      if(target.dataset.sessionAction==='start'){
        const pools=game.genesysStoryPoints.snapshot(),start=pools.useOpening&&pools.opening?pools.opening:pools;
        if(!await foundry.applications.api.DialogV2.confirm({window:{title:'Start Session'},content:'<section class="gr-window"><div class="gr-balance">Players '+start.player+' · GM '+start.gm+'</div><p>'+(pools.useOpening?'Saved opening split':'Current Story Points carry over')+'</p><small>Reset Heroic uses and end active Heroic effects for world characters.</small></section>',rejectClose:false}))return;
      }
      await game.genesysSession.transition(target.dataset.sessionAction,options);
    } catch (error) { ui.notifications.warn(error.message); }
    finally { target.disabled = false; }
  }

  static async #refresh() {
    if (!requireGm()) return;
    if (gmDockApp?.rendered) await gmDockApp.render({ force: true });
  }

  static async #unavailable(_event, target) {
    if (!requireGm()) return;
    const feature = String(target?.dataset?.feature ?? "This feature");
    ui?.notifications?.info?.(`${feature} is scheduled for a later GM Dock QA gate.`);
  }
}

export function openGmDock() {
  if (!requireGm()) return null;
  installGmDockLauncher();
  return gmDockLauncher;
}

export function getGmDock() {
  return gmDockLauncher;
}

function clampLauncherPosition(position, launcher = gmDockLauncher) {
  const width = launcher?.offsetWidth || 112;
  const height = launcher?.offsetHeight || 34;
  return {
    left: Math.max(8, Math.min(integer(position?.left, 12), Math.max(8, window.innerWidth - width - 8))),
    top: Math.max(8, Math.min(integer(position?.top, 520), Math.max(8, window.innerHeight - height - 8)))
  };
}

function applyLauncherPosition(position) {
  if (!gmDockLauncher) return;
  const next = clampLauncherPosition(position);
  gmDockLauncher.style.left = `${next.left}px`;
  gmDockLauncher.style.top = `${next.top}px`;
}

async function saveLauncherPosition() {
  if (!gmDockLauncher) return;
  const position = clampLauncherPosition({
    left: Number.parseFloat(gmDockLauncher.style.left),
    top: Number.parseFloat(gmDockLauncher.style.top)
  });
  applyLauncherPosition(position);
  await game.settings.set(SYSTEM_ID, LAUNCHER_POSITION_SETTING, position);
}

function installGmDockLauncher() {
  if (!requireGm({ notify: false }) || gmDockLauncher?.isConnected) return;
  const launcher = document.createElement("div");

  launcher.className='dock20';
  launcher.setAttribute('aria-label','GM Dock');
  const buttons=[['bolt','Encounter',()=>game.desk20.encounter()],['dice','Request Roll',()=>game.desk20.request()],['users','Party Overview',()=>game.desk20.overview()],['calendar-days','Session',()=>openTool19('session')]];
  launcher.innerHTML='<i class="fa-solid fa-grip-vertical gv-dock16" title="Drag GM Dock"></i>';
  const buttonsOnly=()=>{launcher.classList.toggle('icons20',compact19());fold.title=compact19()?'Expand':'Collapse';fold.setAttribute('aria-label',fold.title);fold.innerHTML='<i class="fa-solid fa-angles-'+(compact19()?'down':'up')+'"></i>'};
  for(const [icon,label,fn]of buttons){
    const b=document.createElement('button');b.type='button';b.title=label;b.setAttribute('aria-label',label);
    b.innerHTML='<i class="fa-solid fa-'+icon+'"></i><span>'+label+'</span>';b.onclick=()=>Promise.resolve().then(fn).catch(e=>ui.notifications.warn(e.message));launcher.append(b)
  }
  const fold=document.createElement('button');fold.className='fold20';fold.type='button';
  fold.onclick=async()=>{await game.settings.set(SYSTEM_ID,'compactDock19',!compact19());buttonsOnly();applyLauncherPosition(game.settings.get(SYSTEM_ID,LAUNCHER_POSITION_SETTING))};
  launcher.append(fold);buttonsOnly();

  document.body.append(launcher);
  gmDockLauncher = launcher;
  applyLauncherPosition(game.settings.get(SYSTEM_ID, LAUNCHER_POSITION_SETTING));

  let drag = null;
  let dragFrame = 0;
  const paintDrag = () => {
    dragFrame = 0;
    if (!drag) return;
    launcher.style.transform = `translate3d(${drag.dx}px, ${drag.dy}px, 0)`;
  };
  launcher.addEventListener("pointerdown", (event) => {
    if (event.button !== 0||!event.target.closest('.gv-dock16')) return;
    drag = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, left: Number.parseFloat(launcher.style.left) || 12, top: Number.parseFloat(launcher.style.top) || 520, dx: 0, dy: 0, moved: false };
    launcher.setPointerCapture?.(event.pointerId);
    launcher.classList.add("is-dragging");
  });
  launcher.addEventListener("pointermove", (event) => {
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true;
    const next = clampLauncherPosition({ left: drag.left + dx, top: drag.top + dy });
    drag.dx = next.left - drag.left;
    drag.dy = next.top - drag.top;
    if (!dragFrame) dragFrame = requestAnimationFrame(paintDrag);
    event.preventDefault();
  });
  launcher.addEventListener("pointerup", (event) => {
    if (!drag || drag.pointerId !== event.pointerId) return;
    const moved = drag.moved;
    const position = { left: drag.left + drag.dx, top: drag.top + drag.dy };
    if (dragFrame) cancelAnimationFrame(dragFrame);
    dragFrame = 0;
    drag = null;
    launcher.style.transform = "none";
    applyLauncherPosition(position);
    launcher.classList.remove("is-dragging");
    launcher.releasePointerCapture?.(event.pointerId);
    if (moved) void saveLauncherPosition();

  });
  launcher.addEventListener("pointercancel", () => {
    if (dragFrame) cancelAnimationFrame(dragFrame);
    dragFrame = 0;
    drag = null;
    launcher.style.transform = "none";
    launcher.classList.remove("is-dragging");
    void saveLauncherPosition();
  });
}

function refreshOpenDock() {
  for(const [key,app]of tools19)if(app.rendered&&['session','maintenance','hero'].includes(key))void app.render({force:true});
  if (gmDockApp?.rendered && gmDockApp.writer19!==game.users?.activeGM?.id) void gmDockApp.render({ force: true });
}

Hooks.on("updateActor", refreshOpenDock);
Hooks.on("createActor", refreshOpenDock);
Hooks.on("deleteActor", refreshOpenDock);
Hooks.on("updateScene", refreshOpenDock);
Hooks.on("updateUser", refreshOpenDock);
Hooks.on("genesysStoryPointsChanged", refreshOpenDock);

Hooks.once("init", () => {
  game.settings.register(SYSTEM_ID, LAUNCHER_POSITION_SETTING, {
    name: "GM Dock Launcher Position",
    scope: "client",
    config: false,
    type: Object,
    default: { left: 12, top: 520 }
  });
});

Hooks.once("ready", () => {
  const api = Object.freeze({ open: openGmDock, get: getGmDock, tool:openTool19 });
  Object.defineProperty(game, "genesysGmDock", { configurable: true, value: api });
  installGmDockLauncher();
  window.addEventListener("resize", () => applyLauncherPosition(game.settings.get(SYSTEM_ID, LAUNCHER_POSITION_SETTING)));
  console.log(`${SYSTEM_ID} | GM Dock shell ready`);
});

Hooks.on("genesysSessionChanged", refreshOpenDock);

Hooks.on("canvasReady", refreshOpenDock);
Hooks.on("updateToken", refreshOpenDock);
Hooks.on("deleteToken", refreshOpenDock);

Hooks.on("userConnected", refreshOpenDock);
Hooks.on("genesysGmDockResync", refreshOpenDock);
Hooks.once("ready", () => {
  const resync = () => Hooks.callAll("genesysGmDockResync");
  game.socket?.on?.("connect", resync);
  window.addEventListener("focus", resync);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) resync(); });
});
function syncDockAccess() {
  if (!game.user?.isGM) {
    for(const app of tools19.values())void app.close();
    gmDockLauncher?.remove();
    gmDockLauncher = null;
    if (gmDockApp?.rendered) void gmDockApp.close();
  } else installGmDockLauncher();
}
Hooks.on("updateUser", syncDockAccess);
Hooks.on("genesysGmDockResync", syncDockAccess);

let endPending = false;
function sessionSource(session) { return 'gm-dock:party-xp:'+session.number+':'+session.startedAt; }
function credited(actor,session) {
  return Array.from(actor.system.xp?.ledger ?? []).some(row=>row.sourceId===sessionSource(session));
}
function currentSession(session) {
  const now=game.genesysSession.snapshot();
  if (!requireDockWriter() || !now.active || sessionSource(session)!==sessionSource(now))
    throw Error('Session or active GM changed. Reopen End Session.');
}
function checkAwards(session,rows) {
  currentSession(session);
  const seen=new Set();
  for (const row of rows) {
    const actor=game.actors.get(row.id);
    if (!actor || !isGenesysActor(actor) || !actorSummary(actor).isPc || seen.has(row.id) || actor.name!==row.name)
      throw Error('Participants changed. Reopen End Session.');
    if (!Number.isSafeInteger(row.amount) || row.amount<0 || row.amount>999) throw Error('Use whole XP amounts from 0 to 999.');
    seen.add(row.id);
  }
}
export async function finalizeSession(session,rows,note,newDay=false) {
  checkAwards(session,rows);
  const awarded=[];
  for(const row of rows) {
    checkAwards(session,[row]);
    const actor=game.actors.get(row.id);
    if (!row.amount || credited(actor,session)) continue;
    await game.genesysAdvancement.awardXp(actor,row.amount,{
      kind:"party-award", sourceId:sessionSource(session),
      label:'Session '+session.number+(note?' · '+note:'')
    });
    awarded.push(row);
  }
  currentSession(session);
  if(newDay){
    const pcs=characterActors().filter(a=>actorSummary(a).isPc);
    if(pcs.some(a=>a.getFlag('genesys-vtt','pendingPotion50')))throw Error('Resolve pending potion uses before ending the session with a new day.');
    for(const actor of pcs){currentSession(session);await resetPotionDay50(actor,sessionSource(session)+':new-day');}
  }
  await game.genesysSession.transition('end');
  if (awarded.length) {
    try {
      await createGenesysChat({speaker:{alias:game.user.name},
        content:'<strong>Session '+session.number+' · XP</strong><ul>'+awarded.map(row=>'<li>'+escapeHtml(row.name)+' +'+row.amount+' XP</li>').join('')+'</ul>'});
    } catch { ui.notifications.warn('Session ended. XP recorded, but the chat summary could not be posted.'); }
  }
  ui.notifications.info('Session '+session.number+' ended.');
}
export async function openEndSession() {
  const session=game.genesysSession.snapshot();
  currentSession(session);
  const pcs=characterActors().filter(a=>actorSummary(a).isPc).sort((a,b)=>a.name.localeCompare(b.name));
  let draft=pcs.map(a=>({...actorSummary(a),selected:!credited(a,session),paid:credited(a,session),amount:0}));
  let note='',base=0;
  const dialog=(stage,body,buttons)=>foundry.applications.api.DialogV2.wait({
    classes:['gm19dialog'],window:{title:'End Session · '+session.number},position:{width:580},rejectClose:false,
    content:'<section class="gv-session"><header>'+stage+'</header>'+body+'</section>',buttons
  });
  const cancel={action:'cancel',label:'Cancel',callback:()=>null};
  while(true){
    currentSession(session);
    const roster=draft.map((row,i)=>`<label class="gv-participant">
      <input type="checkbox" data-party-xp-actor value="${i}" ${row.selected?'checked':''} ${row.paid?'disabled':''}>
      <img src="${escapeHtml(row.img).replaceAll('"','&quot;')}" alt="">
      <span>${escapeHtml(row.name)}<small>${row.xp.available} available XP · ${escapeHtml(row.id)}</small></span>
      ${row.paid?'<strong>XP recorded</strong>':'<input aria-label="Bonus XP" type="number" min="0" max="999" step="1" value="'+row.amount+'" data-bonus>'}
      </label>`).join('');
    const result=await dialog('1 / 2 · Participants & rewards',
      `<div class="gv-award"><label>Base XP each<input type="number" min="0" max="999" step="1" data-base value="${base}"></label>
      <label>XP ledger note<input placeholder="What earned the party this XP?" maxlength="100" data-party-xp-note value="${escapeHtml(note).replaceAll('"','&quot;')}"></label></div>
      <p>Check attendees and enter individual bonus XP on the right. Leave XP at zero to close without awards.</p>
      <div class="gv-roster">${roster||'No player characters in this world.'}</div>
      <p>Recovery and ability resets remain separate.</p>`,
      [cancel,{action:'review',label:'Review XP',callback:(_e,_b,d)=>{
        const root=d.element;
        base=root.querySelector('[data-base]').valueAsNumber;
        note=root.querySelector('[data-party-xp-note]').value.trim();
        for(const box of root.querySelectorAll('[data-party-xp-actor]')){
          const row=draft[Number(box.value)];
          row.selected=box.checked&&!row.paid;
          row.amount=box.closest('.gv-participant').querySelector('[data-bonus]')?.valueAsNumber??0;
        }
        return 'review';
      }}]);
    if(result!=='review')return;
    if(!Number.isInteger(base)||base<0||base>999||draft.some(r=>r.selected&&(!Number.isInteger(r.amount)||r.amount<0||r.amount+base>999))){
      ui.notifications.warn('Enter whole XP values. Total per character must be 0–999.');
      if(!Number.isFinite(base))base=0;
      for(const row of draft)if(!Number.isFinite(row.amount))row.amount=0;
      continue;
    }
    const rows=draft.filter(r=>r.selected).map(r=>({...r,amount:base+r.amount}));
    checkAwards(session,rows);
    const total=rows.reduce((n,r)=>n+r.amount,0);
    const review=rows.map(r=>'<div class="gv-review"><span>'+escapeHtml(r.name)+'<small>'+escapeHtml(r.id)+'</small></span><b>+'+r.amount+' XP</b></div>').join('');
    const choice=await dialog('2 / 2 · Confirm session '+session.number,
      '<p>'+rows.length+' participants · '+total+' XP to award</p><div class="gv-roster">'+(review||'No awards selected.')+'</div><p>'+escapeHtml(note)+'</p><label><input type="checkbox" data-new-day> A new in-world day has begun: reset Health Elixir / Painkiller daily counters for all PCs.</label>',
      [cancel,{action:'back',label:'Back',callback:()=>'back'},{action:'finish',label:total?'Award XP & end session':'End without XP',callback:(_e,_b,d)=>({finish:true,newDay:d.element.querySelector('[data-new-day]').checked})}]);
    if(choice==='back')continue;
    if(choice?.finish){
      try { await finalizeSession(session,rows,note,choice.newDay); }
      catch(error){throw Error(error.message+' Check the XP ledgers before retrying. Recorded awards are skipped.');}
    }
    return;
  }
}

class Maintenance19 extends GenesysGmDock {
 static DEFAULT_OPTIONS={id:'genesys-maintenance19',position:{width:490,height:'auto'},window:{title:'Genesys · System & Maintenance'}};
 tool19='maintenance';
}
Hooks.once('init',()=>{
 const register=(key,name,scope='world',value=true,choices=null,hint='')=>game.settings.register(SYSTEM_ID,key,{
   name,scope,hint,config:key!=='compactDock19',type:choices?String:Boolean,default:value,...(choices?{choices}:{}),
   onChange:()=>{if(key!=='compactDock19')Hooks.callAll('genesysOptions19',key);if(key==='terrinothTools19')for(const app of tools19.values())if(app.rendered)void app.render({force:true});refreshOpenDock()}
 });
 register('compactDock19','Compact GM Dock','client',true);
 register('initiative19','Encounter · Default initiative','world','popcorn',{popcorn:'Popcorn','side-slots':'Core side slots'},'Applies to new encounters.');
 register('autoOpen19','Encounter · Automatically open','client');
 register('spectators19','Encounter · Allow spectators','world',true,null,'Show the encounter to players before they join. Join stays available.');
 register('reminders19','Encounter · Turn reminders','client');
 register('conditions19','Encounter · Condition icons','client');
 register('critIcons19','Critical Injury · Injury icons','client');
 register('critReminders19','Critical Injury · Turn reminders','client');
 register('critChat19','Critical Injury · Result visibility','world','inherit',{inherit:'Follow attack visibility',owners:'GM & involved owners',gm:'GM only',public:'Public'},'Follow attack visibility uses the attack audience. GM only and involved owners restrict sharing.');
 register('terrinothTools19','Rules & Content · Terrinoth tools','world','auto',{auto:'Automatic by profile',on:'Always show',off:'Hide'},'Controls the Terrinoth journal, shards and consumables in GM Dock.');
 game.settings.registerMenu?.(SYSTEM_ID,'maintenance19',{name:'Genesys · System & Maintenance',label:'Story Points & maintenance',icon:'fa-solid fa-gears',type:Maintenance19,restricted:true});
});
