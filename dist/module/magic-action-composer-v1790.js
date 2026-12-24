import {listSituationalEffects} from './item-runtime-v2052.js';
import {field32} from './visibility32.js';
import {mayUseSpellbook,saveSpell} from './spellbook54.js';
import {openBook54,closeBook54} from './spellbook-ui54.js';
import {getSceneTurnActionEligibility} from './initiative-service.js';
import {magicStrainAmount} from './magic-effect-rules-v1810.js';
import {validateSpellRange} from './magic-target-plan-v2052.js';
import {validateAttackRange} from '../domain/magic/range49.js';
import {evaluateActorVoluntaryStrainCost} from './adversary-service.js';
const SYSTEM_ID = "genesys-vtt";
const VERSION = "0.1.2052-qa.3";
let activeComposer = null;


function esc(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function actorForRoot(root) {
  const uuid=root?.dataset?.walletUuid;
  if(uuid){
    const actor=globalThis.fromUuidSync?.(uuid)??Array.from(globalThis.canvas?.tokens?.placeables??[]).map(t=>t.actor).find(a=>a?.uuid===uuid)??Array.from(game.actors??[]).find(a=>a?.uuid===uuid);
    return mayUseSpellbook(actor)?actor:null;
  }
  const actorId = String(root?.dataset?.actorId ?? "");
  if (actorId && game?.actors?.get?.(actorId)) return game.actors.get(actorId);
  const name = String(root?.dataset?.actorName ?? "").trim();
  const actor = Array.from(game?.actors ?? []).find((entry) => entry?.name === name && (entry?.isOwner || game?.user?.isGM))
    ?? Array.from(globalThis.canvas?.tokens?.placeables ?? []).map((token) => token?.actor).find((entry) => entry?.name === name && (entry?.isOwner || game?.user?.isGM))
    ?? null;
  if (actor && root) root.dataset.actorId = String(actor.id ?? "");
  return actor;
}

function makeMagicSection(actor, state) {
  const section = document.createElement("section");
  section.className = "genesys-fantasy-panel genesys-ornate-panel genesys-actions-section genesys-magic-actions-section";
  section.dataset.genesysMagicActions = "true";
  const castable = state.skills.filter((entry) => entry.canCast && entry.actions.length);
  const rows = castable.map((skill) => `<span class="genesys-magic-skill-chip"><strong>${esc(skill.label)}</strong><small>Rank ${skill.rank} · ${skill.actions.length} actions</small></span>`).join("");
  const minionBlocked = Boolean(state.adversary?.roleMinion);
  section.innerHTML = `
    <div class="genesys-panel-banner genesys-magic-actions-banner">
      <div><h2>Spellbook</h2></div>
      <button type="button" class="genesys-primary-action" data-open-magic-composer ${!castable.length || minionBlocked ? "disabled" : ""}><i class="fa-solid fa-book-open"></i> Open Spellbook</button>
    </div>
    ${rows ? `<div class="genesys-magic-skill-chips">${rows}</div>` : '<p class="genesys-empty-row">No cast-ready magic skill on this Actor.</p>'}
    ${minionBlocked ? '<p class="genesys-magic-inline-warning">Core Minions cannot voluntarily suffer the strain required to perform standard magic actions.</p>' : ""}`;
  return section;
}

function ensureMagicSections() {
  if (!game?.genesysMagic) return;
  for (const root of document.querySelectorAll("[data-genesys-sheet-tabs]")) {
    const column = root.querySelector("[data-genesys-tab-panel='actions'] [data-genesys-magic-column]")
      ?? root.querySelector("[data-genesys-tab-panel='actions'] .genesys-actions-column-right");
    if (!column || column.querySelector("[data-genesys-magic-actions]")) continue;
    const actor = actorForRoot(root);
    if (!mayUseSpellbook(actor)) continue;
    let state;
    try { state = game.genesysMagic.getActorState(actor); }
    catch { continue; }
    if (!state.hasMagicAccess) continue;
    column.prepend(makeMagicSection(actor, state));
  }
}

function compatibleEffects(actionDef, skillId) {
  return (actionDef?.effects ?? []).filter((entry) => !entry.skillIds?.length || entry.skillIds.includes(skillId));
}

function defaultImplementId(state, skillId) {
  const rows = state.implements ?? [];
  if (skillId === "runes") {
    return rows.find((entry) => entry.tags?.includes("runebound-shard"))?.id ?? "";
  }
  return "";
}

function composerMarkup(session) {
  return `<div class="genesys-magic-composer-shell">
    <header class="genesys-magic-composer-header">
      <div><strong>${session.quick?"Cast Spell":"Spell Builder"}</strong><small>${esc(session.actor.name)} · ${esc(session.state.settingId || "Genesys")}</small></div>
      <button type="button" data-magic-close aria-label="Close">×</button>
    </header>
    <div class="genesys-magic-composer-main">
      <section class="genesys-magic-composer-setup">
        <div class="spell54-identity"><label>Spell name<input data-spell54-name maxlength="96" placeholder="Name (required to save)" value="${esc(session.name)}"></label><label>Description<input data-spell54-description maxlength="600" placeholder="Optional narrative description" value="${esc(session.description)}"></label></div>
        <div class="genesys-magic-composer-selects">
          <label>Magic Skill<select data-magic-skill></select></label>
          <label>Magic Action<select data-magic-action></select></label>
          <label>Implement<select data-magic-implement></select></label>
        </div>
        <div class="genesys-magic-action-summary" data-magic-action-summary></div>
        <details class="spell54-effects" ${session.quick?'':'open'}><summary>Additional Effects <span data-spell54-count></span></summary>
        <div class="genesys-magic-effects-heading"><button type="button" data-magic-clear-effects>Clear effects</button></div>
        <div class="genesys-magic-effects-grid" data-magic-effects></div></details>
      </section>
      <aside class="genesys-magic-composer-sidebar">
        <div class="genesys-magic-difficulty-card">
          <span>Final Difficulty</span><strong data-magic-difficulty>—</strong><small data-magic-difficulty-breakdown>Choose a spell.</small>
        </div>
        <div data-magic-situation></div>${field32()}<div class="genesys-magic-roll-preview" data-magic-roll-preview></div>
        <div class="genesys-magic-validation" data-magic-validation></div>
      </aside>
    </div>
    <footer class="genesys-magic-composer-footer">
      <div><strong>Magic Cost</strong><span data-magic-cost>2 strain</span></div>
      <div><button type="button" data-magic-close>Cancel</button><button type="button" data-spell54-save>${session.editId?'Save changes':session.quick&&session.name?'Save as copy':'Save spell'}</button><button type="button" class="genesys-primary-action" data-magic-roll><i class="fa-solid fa-dice"></i> Cast spell</button></div>
    </footer>
  </div>`;
}

function selectedSkill(session) {
  return session.state.skills.find((entry) => entry.id === session.skillId) ?? null;
}

function selectedAction(session) {
  return game.genesysMagic.actionCatalog?.[session.actionId] ?? null;
}

function populateSkillSelect(session) {
  const select = session.dialog.querySelector("[data-magic-skill]");
  const castable = session.state.skills.filter((entry) => entry.canCast && entry.actions.length);
  select.innerHTML = castable.map((skill) => `<option value="${esc(skill.id)}">${esc(skill.label)} · Rank ${skill.rank}</option>`).join("");
  if (!castable.some((entry) => entry.id === session.skillId)) session.skillId = castable[0]?.id ?? "";
  select.value = session.skillId;
}

function populateActionSelect(session) {
  const select = session.dialog.querySelector("[data-magic-action]");
  const skill = selectedSkill(session);
  const ids = skill?.actions ?? [];
  select.innerHTML = ids.map((id) => `<option value="${esc(id)}">${esc(game.genesysMagic.actionCatalog?.[id]?.label ?? id)}</option>`).join("");
  if (!ids.includes(session.actionId)) session.actionId = ids[0] ?? "";
  select.value = session.actionId;
}

function populateImplementSelect(session) {
  const select = session.dialog.querySelector("[data-magic-implement]");
  const rows = (session.state.implements ?? []).filter(entry=>session.skillId==="runes"?entry.tags?.includes("runebound-shard"):!entry.tags?.includes("runebound-shard"));
  select.innerHTML = `<option value="">No implement</option>${rows.map((item) => `<option value="${esc(item.id)}">${esc(item.name)}${item.equipped ? " · Equipped" : ""}</option>`).join("")}`;
  if (session.implementId && !rows.some(entry=>entry.id===session.implementId)) {
    const option=document.createElement("option");option.value=session.implementId;option.textContent="Unavailable implement - choose again";select.append(option);
  }
  select.value = session.implementId;
}

function renderActionSummary(session) {
  const box = session.dialog.querySelector("[data-magic-action-summary]");
  const actionDef = selectedAction(session);
  if (!actionDef) { box.innerHTML = ""; return; }
  box.innerHTML = `<div><strong>${esc(actionDef.label)}</strong><span>Base Difficulty ${actionDef.baseDifficulty}</span><span>${actionDef.concentration ? "Concentration" : "No Concentration"}</span></div><p>${esc(actionDef.summary)}</p>`;
}

function renderEffects(session) {
  const container = session.dialog.querySelector("[data-magic-effects]");
  const actionDef = selectedAction(session);
  const effects = compatibleEffects(actionDef, session.skillId);
  session.dialog.querySelector('[data-spell54-count]').textContent=Object.values(session.effects).filter(n=>n>0).length?'· '+Object.values(session.effects).filter(n=>n>0).length+' selected':'';
  if (!effects.length) {
    container.innerHTML = '<p class="genesys-empty-row">This action has no structured additional-effect list.</p>';
    return;
  }
  container.innerHTML = effects.map((entry) => {
    const count = Number(session.effects[entry.id] ?? 0);
    if (entry.repeatable) {
      return `<article class="genesys-magic-effect-card ${count ? "selected" : ""}" data-magic-effect-card="${esc(entry.id)}" title="${esc(entry.summary)}"><div><strong>${esc(entry.label)}</strong><span>+${entry.difficulty} each</span></div><div class="genesys-magic-effect-stepper"><button type="button" aria-label="Remove ${esc(entry.label)}" data-magic-effect-minus="${esc(entry.id)}" ${count <= 0 ? "disabled" : ""}>-</button><b>${count}</b><button type="button" aria-label="Add ${esc(entry.label)}" data-magic-effect-plus="${esc(entry.id)}" ${count >= entry.maxCount ? "disabled" : ""}>+</button></div></article>`;
    }
    return `<button type="button" class="genesys-magic-effect-card genesys-magic-effect-toggle ${count ? "selected" : ""}" data-magic-effect-toggle="${esc(entry.id)}" aria-pressed="${!!count}" title="${esc(entry.summary)}"><div><strong>${esc(entry.label)}</strong><span>+${entry.difficulty} difficulty</span></div><i class="fa-solid ${count ? "fa-circle-check" : "fa-circle"}"></i></button>`;
  }).join("");
  if(session.state.npcMagic?.elemental&&session.skillId==='arcana'){
    const selected=effects.filter(e=>e.difficulty>0&&Number(session.effects[e.id])>0);
    if(!selected.some(e=>e.id===session.firstEffectId))session.firstEffectId=selected[0]?.id??'';
    if(selected.length)container.insertAdjacentHTML('beforeend',`<label>Elemental Mastery · first added effect<select data-magic-first-effect>${selected.map(e=>`<option value="${esc(e.id)}" ${e.id===session.firstEffectId?'selected':''}>${esc(e.label)}</option>`).join('')}</select></label>`);
  }
}

function renderSituation(session){
 const el=session.dialog.querySelector('[data-magic-situation]');if(!el)return;
 const selected=el.querySelector('[data-magic-context]')?.value??'',setback=Number(el.querySelector('[data-magic-situational-setback]')?.value??0);
 const options=new Map(listSituationalEffects(session.actor,session.skillId,'magic').filter(e=>e.available).map(e=>[e.contextId,e.contextLabel]));
 el.innerHTML=options.size?'<details'+(selected&&options.has(selected)?' open':'')+'><summary>Situational magic modifiers</summary><label>Situation<select data-magic-context><option value="">None</option>'+[...options].map(([id,label])=>'<option value="'+esc(id)+'"'+(id===selected?' selected':'')+'>'+esc(label)+'</option>').join('')+'</select></label><label>Setback from this situation<input data-magic-situational-setback type="number" min="0" max="10" step="1" value="'+(options.has(selected)?setback:0)+'"></label></details>':'';
}
function specification(session) {
  return {
    skillId: session.skillId,
    actionId: session.actionId,
    implementId: session.implementId,
    firstEffectId: session.state.npcMagic?.elemental&&session.skillId==='arcana'?session.firstEffectId:undefined,
    situation:{contextId:session.dialog.querySelector('[data-magic-context]')?.value??'',setback:Number(session.dialog.querySelector('[data-magic-situational-setback]')?.value??0)},
    effects: { ...session.effects }
  };
}

function renderPrepared(session) {
  const save=session.dialog.querySelector('[data-spell54-save]');
  const diff = session.dialog.querySelector("[data-magic-difficulty]");
  const breakdown = session.dialog.querySelector("[data-magic-difficulty-breakdown]");
  const preview = session.dialog.querySelector("[data-magic-roll-preview]");
  const validation = session.dialog.querySelector("[data-magic-validation]");
  const roll = session.dialog.querySelector("[data-magic-roll]");
  try {
    session.dialog.syncMagic52?.();
    const spec=specification(session);
    const targetRef=session.dialog.querySelector('[data-magic-target]')?.value??'';
    const prepared=game.genesysMagicResolution?.prepareTargeted?.(session.actor,{...spec,targetRef})?.prepared??game.genesysMagic.prepare(session.actor,spec);
    session.prepared = prepared;
    session.dialog.querySelector("[data-magic-cost]").textContent=magicStrainAmount(session.actor,prepared.magicCostStrain)+" strain";
    diff.textContent = String(prepared.totalDifficulty);
    const reduction = prepared.implementMods?.difficultyReduction ?? 0;
    const innate=(prepared.npcMods?.effectReduction??0)+(prepared.npcMods?.difficultyReduction??0);
    breakdown.textContent = `Base ${prepared.action.baseDifficulty} + Effects ${prepared.rawEffectDifficulty}${reduction ? ` − Implement ${reduction}` : ""}${innate?` − Innate ${innate}`:""}`;
    const effects = prepared.selected.length ? prepared.selected.map((entry) => `${entry.effect.label}${entry.count > 1 ? ` ×${entry.count}` : ""}`).join(" · ") : "No additional effects";
    preview.innerHTML = `<div><strong>${esc(prepared.skill.label)} · ${esc(prepared.action.label)}</strong><span>${esc(effects)}</span></div><div><strong>Pool</strong><span>${prepared.pool.proficiency ?? 0} Proficiency · ${prepared.pool.ability ?? 0} Ability · ${prepared.pool.difficulty ?? 0} Difficulty · ${prepared.pool.challenge ?? 0} Challenge${prepared.pool.boost ? ` · ${prepared.pool.boost} Boost` : ""}${prepared.pool.setback ? ` / ${prepared.pool.setback} Setback` : ""}</span></div>${prepared.attackBaseDamage !== null ? `<div><strong>Attack Base Damage</strong><span>${prepared.attackBaseDamage} + uncancelled Success</span></div>` : ""}${prepared.implement ? `<div><strong>Implement</strong><span>${esc(prepared.implement.name)}</span></div>` : ""}`;
    validation.innerHTML = prepared.implementMods?.notes?.length ? prepared.implementMods.notes.map((note) => `<span class="genesys-magic-valid"><i class="fa-solid fa-circle-check"></i>${esc(note)}</span>`).join("") : '<span class="genesys-magic-valid"><i class="fa-solid fa-circle-check"></i>Spell is legal and ready to roll.</span>';
    if(prepared.npcMods?.notes?.length)validation.insertAdjacentHTML('beforeend',prepared.npcMods.notes.map(note=>`<span class="genesys-magic-valid">${esc(note)}</span>`).join(''));
    if(prepared.manualNotes?.length)validation.insertAdjacentHTML('beforeend',prepared.manualNotes.map(note=>'<span class="genesys-magic-valid">'+esc(note)+'</span>').join(''));
    const targetMods=prepared.targetModifiers;
    if(targetMods)preview.insertAdjacentHTML('beforeend',`<div><strong>Target modifiers</strong><span>Adversary ${targetMods.adversary} · Ranged Defense ${targetMods.defense}${targetMods.prone?' · Prone':''}</span></div>`);
    const attack=prepared.attackProfile;
    if(attack)preview.insertAdjacentHTML('beforeend',`<div><strong>Damage type</strong><span>${esc(attack.damageType)} · Crit ${attack.critical}${attack.qualities.length?' · '+esc(attack.qualities.map(q=>q.id+' '+q.rank).join(', ')):''}</span></div>`);
    const eligibility=getSceneTurnActionEligibility(session.actor,'action');
    roll.disabled=!eligibility.allowed||!game.genesysMagicResolution;
    save.disabled=false;
    const range=session.dialog.querySelector('[data-magic-range]');
    if(range&&!range.disabled){
      try{validateSpellRange(prepared,range.value);}
      catch(error){roll.disabled=true;validation.insertAdjacentHTML('beforeend','<span class="genesys-magic-invalid">'+esc(error.message)+'</span>');}
    }
    const extra=eligibility.outsideEncounter?0:(game.genesysCriticalLifecycle?.actionStrain?.(session.actor)??0);
    const costCheck=evaluateActorVoluntaryStrainCost(session.actor,prepared.magicCostStrain+(prepared.magicCostStrain>0?magicStrainAmount(session.actor,extra):extra));
    if(!costCheck.allowed){roll.disabled=true;validation.insertAdjacentHTML('beforeend','<span class="genesys-magic-invalid">'+esc(costCheck.reason||'Insufficient Strain capacity')+'</span>');}
    if(!eligibility.allowed)validation.insertAdjacentHTML('beforeend','<span class="genesys-magic-invalid">'+esc(eligibility.reason)+'</span>');
    const dice=Object.entries({proficiency:'yellow',ability:'green',boost:'blue',difficulty:'purple',challenge:'red',setback:'black'}).flatMap(([kind,color])=>Array.from({length:Math.max(0,Number(prepared.pool[kind])||0)},()=>'<i class="spell54-die '+color+'" title="'+kind+'"></i>')).join('');
    preview.insertAdjacentHTML('afterbegin','<div class="spell54-pool" aria-label="Current base dice pool">'+dice+'</div>');
  }
  catch (error) {
    session.prepared = null;
    session.dialog.querySelector("[data-magic-cost]").textContent="-";
    diff.textContent = "—";
    breakdown.textContent = "Spell is not ready.";
    preview.innerHTML = "";
    validation.innerHTML = `<span class="genesys-magic-invalid"><i class="fa-solid fa-triangle-exclamation"></i>${esc(error?.message ?? error)}</span>`;
    roll.disabled = true;
    save.disabled=true;
  }
}

function refreshComposer(session, { resetEffects = false, resetAction = false } = {}) {
  session.state=game.genesysMagic.getActorState(session.actor);
  if (resetAction) session.actionId = "";
  if (resetEffects) session.effects = {};
  populateSkillSelect(session);
  populateActionSelect(session);
  populateImplementSelect(session);
  renderActionSummary(session);
  renderEffects(session);
  renderSituation(session);
  renderPrepared(session);
}

function wireComposer(session) {
  const dialog = session.dialog;
  dialog.addEventListener("change", (event) => {
    if(event.target.matches("[data-magic-context],[data-magic-situational-setback]")){renderPrepared(session);return;}
    if(event.target.matches("[data-magic-first-effect]")){session.firstEffectId=event.target.value;renderPrepared(session);return;}
    if (event.target.matches("[data-magic-skill]")) {
      session.skillId = event.target.value;
      session.implementId = defaultImplementId(session.state, session.skillId);
      refreshComposer(session, { resetEffects: true, resetAction: true });
      return;
    }
    if (event.target.matches("[data-magic-action]")) {
      session.actionId = event.target.value;
      refreshComposer(session, { resetEffects: true });
      return;
    }
    if (event.target.matches("[data-magic-implement]")) {
      session.implementId = event.target.value;
      renderPrepared(session);
    }
  });

  dialog.addEventListener("click", async (event) => {
    const close = event.target.closest?.("[data-magic-close]");
    if (close) { event.preventDefault(); dialog.close(); return; }
    const clear = event.target.closest?.("[data-magic-clear-effects]");
    if (clear) { event.preventDefault(); session.effects = {}; renderEffects(session); renderPrepared(session); return; }
    const toggle = event.target.closest?.("[data-magic-effect-toggle]");
    if (toggle) {
      event.preventDefault();
      const id = toggle.dataset.magicEffectToggle;
      session.effects[id] = session.effects[id] ? 0 : 1;
      renderEffects(session);
      renderPrepared(session);
      return;
    }
    const plus = event.target.closest?.("[data-magic-effect-plus]");
    if (plus) {
      event.preventDefault();
      const id = plus.dataset.magicEffectPlus;
      const effectDef = compatibleEffects(selectedAction(session), session.skillId).find((entry) => entry.id === id);
      session.effects[id] = Math.min(effectDef?.maxCount ?? 4, Number(session.effects[id] ?? 0) + 1);
      renderEffects(session);
      renderPrepared(session);
      return;
    }
    const minus = event.target.closest?.("[data-magic-effect-minus]");
    if (minus) {
      event.preventDefault();
      const id = minus.dataset.magicEffectMinus;
      session.effects[id] = Math.max(0, Number(session.effects[id] ?? 0) - 1);
      renderEffects(session);
      renderPrepared(session);
      return;
    }
    const roll = event.target.closest?.("[data-magic-roll]");
    if (roll) {event.preventDefault();ui.notifications.warn('Magic resolution unavailable. Reopen this window.');}
  });
  dialog.addEventListener("close", () => {
    if (activeComposer === session) activeComposer = null;
    dialog.remove();
  });
}

export function openMagicComposer(actor,{target,check,preset,editId,quick=!!preset}={}) {
  if (!mayUseSpellbook(actor) || !game?.genesysMagic) return null;
  const state = game.genesysMagic.getActorState(actor);
  const firstSkill = state.skills.find((entry) => entry.canCast && entry.actions.length);
  if (!firstSkill) {
    ui?.notifications?.warn?.(`${actor.name} has no cast-ready magic skill.`);
    return null;
  }
  const dialog = document.createElement("dialog");
  dialog.className = "genesys-magic-composer";
  const session = {
    actor,
    state,
    dialog,
    quick,editId,name:preset?.name??'',description:preset?.description??'',source:preset?.source??'Custom',
    skillId: firstSkill.id,
    actionId: firstSkill.actions[0] ?? "",
    implementId: defaultImplementId(state, firstSkill.id),
    effects: {},
    prepared: null
  };
  if(preset){
   if(!state.skills.some(s=>s.id===preset.skillId&&s.canCast&&s.actions.includes(preset.actionId)))throw Error('Spell is no longer available.');
   Object.assign(session,{skillId:preset.skillId,actionId:preset.actionId,effects:{...preset.effects,...(preset.manualEnergy==='acid'||preset.damageType==='acid'?{acid:1}:{})},implementId:preset.implementId??defaultImplementId(state,preset.skillId),firstEffectId:preset.firstEffectId});
  }
  closeBook54();
  if(activeComposer?.dialog?.open)activeComposer.dialog.close();
  dialog.caster26=actor;dialog.target26=target;dialog.check26=check;dialog.refresh54=()=>renderPrepared(session);
  dialog.innerHTML = composerMarkup(session);
  const save=dialog.querySelector('[data-spell54-save]');
  save.onclick=async()=>{
    if(save.disabled)return;
    save.disabled=true;
    try{
     if(!session.prepared)throw Error('Choose a valid spell.');
     const name=dialog.querySelector('[data-spell54-name]').value;
     await saveSpell(actor,{name,description:dialog.querySelector('[data-spell54-description]').value,source:session.source,...specification(session)},{editId});
     ui.notifications.info('Saved '+name);
     dialog.close();openSpellbook(actor,{target,check});
    }catch(err){ui.notifications.warn(err.message);renderPrepared(session);}
  };
  document.body.append(dialog);
  wireComposer(session);
  refreshComposer(session);
  dialog.showModal();
  activeComposer = session;
  return session;
}

export function openSpellbook(actor,options={}){
  if(activeComposer?.dialog?.open)activeComposer.dialog.close();
  return openBook54(actor,openMagicComposer,options);
}
document.addEventListener("click", (event) => {
  const button = event.target.closest?.("[data-open-magic-composer]");
  if (!button) return;
  event.preventDefault();
  event.stopPropagation();
  const root = button.closest("[data-genesys-sheet-tabs]");
  const actor = actorForRoot(root);
  if (actor) openSpellbook(actor);
});

Hooks.once("ready", () => {
  Object.defineProperty(game, "genesysMagicComposer", { configurable: true, value: Object.freeze({ open: openMagicComposer, book:openSpellbook }) });
  ensureMagicSections();
  const refreshActor=(actor)=>{
    if(activeComposer?.dialog?.open&&actor?.uuid===activeComposer.actor.uuid)refreshComposer(activeComposer);
    else if(activeComposer?.dialog?.open){const ref=activeComposer.dialog.querySelector('[data-magic-target]')?.value;const target=game.genesysMagicResolution?.resolveTarget?.(activeComposer.actor,ref);if(target?.uuid===actor?.uuid)renderPrepared(activeComposer);}
  };
  Hooks.on('updateActor',refreshActor);
  for(const name of ['createItem','updateItem','deleteItem'])Hooks.on(name,item=>refreshActor(item.parent));
  const observer = new MutationObserver(() => ensureMagicSections());
  observer.observe(document.body, { childList: true, subtree: true });
  console.log(`${SYSTEM_ID} | ${VERSION} Magic Action Composer ready`);
});
import { GenesysUiObserver as MutationObserver } from "./ui-mount-coordinator-v1812.js";

