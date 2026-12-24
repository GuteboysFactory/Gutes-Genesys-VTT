import {legalSummonTemplate} from './magic-summon-v2052.js';
import {activeHealingChoices} from './magic-target-plan-v2052.js';
const SYSTEM_ID = "genesys-vtt";
const VERSION = "0.0.1801";
let pendingCasterId = "";

function esc(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function actorForRoot(root) {
  const id = String(root?.dataset?.actorId ?? "");
  if (id && game?.actors?.get?.(id)) return game.actors.get(id);
  const name = String(root?.dataset?.actorName ?? "").trim();
  return Array.from(game?.actors ?? []).find((actor) => actor?.name === name && (actor?.isOwner || game?.user?.isGM)) ?? null;
}

function inferCaster(dialog) {
  if(dialog.caster26)return dialog.caster26;
  const id = String(dialog?.dataset?.magicCasterId ?? pendingCasterId);
  if (id && game?.actors?.get?.(id)) return game.actors.get(id);
  const header = String(dialog?.querySelector?.(".genesys-magic-composer-header small")?.textContent ?? "");
  const name = header.split("·")[0]?.trim();
  return Array.from(game?.actors ?? []).find((actor) => actor?.name === name && (actor?.isOwner || game?.user?.isGM)) ?? null;
}

function currentTargetState() {
  const targets = Array.from(game?.user?.targets ?? []);
  const token = targets.length === 1 ? targets[0] : null;
  const id = String(token?.id ?? token?.document?.id ?? "");
  return {
    count: targets.length,
    ref: id ? `token:${id}` : ""
  };
}

function actionId(dialog) {
  return String(dialog.querySelector("[data-magic-action]")?.value ?? "");
}

function targetRows(caster, action) {
  const all = game?.genesysMagicResolution?.listTargets?.(caster) ?? [];
  const selfAllowed = ["heal", "barrier", "augment"].includes(action);
  return all.filter((entry) => selfAllowed || entry.id !== "self");
}

function applyFoundryTarget(dialog, { clearStale = true } = {}) {
  const caster = inferCaster(dialog);
  const select = dialog.querySelector("[data-magic-target]");
  const wrap = dialog.querySelector("[data-magic-target-wrap]");
  if (!caster || !select || !wrap) return false;
  const action = actionId(dialog);
  const required = game?.genesysMagicResolution?.actionNeedsTarget?.(action) ?? false;
  if (!required) return false;

  const rows = targetRows(caster, action);
  if(dialog.target26){
    const row=rows.find(x=>x.actorUuid===dialog.target26.uuid);
    if(row&&select.dataset.magicTargetSource!=='manual'){select.value=row.id;select.dataset.magicTargetSource='encounter';populateDispelSelect(dialog);return true}
    return false;
  }
  if(select.dataset.magicTargetSource==="manual"&&rows.some(entry=>entry.id===select.value))return false;
  const state = currentTargetState();
  if (state.count === 1 && rows.some((entry) => entry.id === state.ref)) {
    select.value = state.ref;
    select.dataset.magicTargetSource = "foundry";
    populateDispelSelect(dialog);
    return true;
  }

  if (clearStale && select.dataset.magicTargetSource === "foundry") {
    select.value = "";
    select.dataset.magicTargetSource = "";
    populateDispelSelect(dialog);
  }
  return false;
}

function populateTargetSelect(dialog, { preserve = true } = {}) {
  const caster = inferCaster(dialog);
  const select = dialog.querySelector("[data-magic-target]");
  const wrap = dialog.querySelector("[data-magic-target-wrap]");
  if (!caster || !select || !wrap) return;
  const action = actionId(dialog);
  const rangeWrap=dialog.querySelector("[data-magic-range-wrap]");
  if(rangeWrap){
   const ranged=['attack','augment','barrier','curse','heal','dispel','conjure'].includes(action);
   rangeWrap.hidden=!ranged;const select=rangeWrap.querySelector('select');select.disabled=!ranged;
   if(rangeWrap.dataset.action!==action){rangeWrap.dataset.action=action;select.value=['attack','curse','dispel'].includes(action)?'short':'engaged';}
  }
  const typed=dialog.querySelector('[data-magic-adjustment-wrap]');if(typed)typed.hidden=action!=='attack';
  const required = game?.genesysMagicResolution?.actionNeedsTarget?.(action) ?? false;
  wrap.hidden = !required;
  select.disabled = !required;
  if (!required) {
    select.innerHTML = '<option value="">No target required</option>';
    select.dataset.magicTargetSource = "";
    populateDispelSelect(dialog);
    return;
  }

  const previous = preserve ? select.value : "";
  const previousSource = preserve ? String(select.dataset.magicTargetSource ?? "") : "";
  const rows = targetRows(caster, action);
  select.innerHTML = `<option value="">Choose target…</option>${rows.map((entry) => `<option value="${esc(entry.id)}">${esc(entry.name)}</option>`).join("")}`;

  const validPrevious = rows.some((entry) => entry.id === previous);
  if (validPrevious) {
    select.value = previous;
    select.dataset.magicTargetSource = previousSource;
  } else {
    select.value = "";
    select.dataset.magicTargetSource = "";
  }

  if (!applyFoundryTarget(dialog, { clearStale: false })) {
    if (!previous && !select.value && ["heal", "barrier", "augment"].includes(action) && rows.some((entry) => entry.id === "self")) {
      select.value = "self";
      select.dataset.magicTargetSource = "self";
    }
  }
  populateDispelSelect(dialog);
}

function populateDispelSelect(dialog) {
  const caster = inferCaster(dialog);
  const wrap = dialog.querySelector("[data-magic-dispel-wrap]");
  const select = dialog.querySelector("[data-magic-dispel-effect]");
  const targetSelect = dialog.querySelector("[data-magic-target]");
  if (!caster || !wrap || !select || !targetSelect) return;
  const adjustmentKey=actionId(dialog)+'|'+targetSelect.value;
  if(dialog.dataset.magicAdjustmentTarget!==adjustmentKey){
    dialog.dataset.magicAdjustmentTarget=adjustmentKey;
    const amount=dialog.querySelector('[data-magic-damage-adjustment]'),immune=dialog.querySelector('[data-magic-damage-immune]');
    if(amount)amount.value='0';if(immune)immune.checked=false;
  }
  const isDispel = actionId(dialog) === "dispel";
  const target = isDispel ? game?.genesysMagicResolution?.resolveTarget?.(caster, targetSelect.value) : null;
  const effects = target ? (game?.genesysMagicResolution?.getActiveEffects?.(target) ?? []) : [];
  wrap.hidden = !isDispel;
  select.disabled = !isDispel;
  if (!isDispel) {
    select.innerHTML = '<option value="">Not applicable</option>';
    return;
  }
  const previous=select.value;
  select.innerHTML = effects.length
    ? effects.map((entry) => `<option value="${esc(entry.id)}">${esc(entry.actionLabel ?? entry.actionId ?? "Magic Effect")} · ${esc(entry.casterName ?? "Caster")}</option>`).join("")
    : '<option value="">No tracked magic effects</option>';
  if(effects.some(entry=>entry.id===previous))select.value=previous;
}

function ensureTargetControls(dialog) {
  if (!dialog || dialog.dataset.magicTargetsV1800 === "true") return;
  const caster = inferCaster(dialog);
  const selects = dialog.querySelector(".genesys-magic-composer-selects");
  if (!caster || !selects) return;
  dialog.dataset.magicCasterId = String(caster.id ?? "");
  const target = document.createElement("label");
  target.dataset.magicTargetWrap = "true";
  target.innerHTML = 'Target<select data-magic-target><option value="">Choose target…</option></select>';
  const dispel = document.createElement("label");
  dispel.dataset.magicDispelWrap = "true";
  dispel.hidden = true;
  dispel.innerHTML = 'Dispel Effect<select data-magic-dispel-effect><option value="">No tracked magic effects</option></select>';
  const range=document.createElement("label");
  range.dataset.magicRangeWrap="true";
  range.innerHTML='Range (furthest selected target)<select data-magic-range><option value="short">Short</option><option value="engaged">Engaged</option><option value="medium">Medium</option><option value="long">Long</option><option value="extreme">Extreme</option></select>';
  selects.append(target,range,dispel);
  const extra=document.createElement('label');extra.dataset.magicExtraWrap='true';extra.hidden=true;
  extra.innerHTML='Additional targets <small>First included; each further selected target spends 1 Advantage. Choose in priority order.</small><select multiple size="4" data-magic-extra></select>';
  const choices=document.createElement('div');choices.dataset.magicChoices='true';
  selects.append(extra,choices);
  if(game.user?.isGM){const summon=document.createElement('label');summon.dataset.magicSummonWrap='true';summon.hidden=true;summon.innerHTML='Conjure creature (optional)<select data-magic-summon></select><small>Creates an isolated token beside the caster on success. GM selects placement and handles its turn.</small>';selects.append(summon);}
  dialog.syncMagic52=()=>syncExtraTargets(dialog);
  dialog.readMagic52=()=>readTargetPlan(dialog);
  if(game.user?.isGM){
    const adjustment=document.createElement('details');adjustment.dataset.magicAdjustmentWrap='true';
    adjustment.innerHTML='<summary>Situational damage (GM)</summary><label>Before Soak adjustment<input data-magic-damage-adjustment type="number" min="-1000" max="1000" step="1" value="0"></label><label><input data-magic-damage-immune type="checkbox"> Target immune to this damage</label>';
    selects.append(adjustment);
  }
  const hint = document.createElement("div");
  hint.className = "genesys-magic-target-hint-v1800";
  hint.innerHTML = '<i class="fa-solid fa-crosshairs"></i><span>Target-aware casting is active. A single current Foundry target stays synchronized live; a manual dropdown choice takes priority until the action or target selection changes.</span>';
  selects.after(hint);
  dialog.dataset.magicTargetsV1800 = "true";
  populateTargetSelect(dialog, { preserve: false });syncExtraTargets(dialog);dialog.refresh54?.();
}

function ensureOpenComposers() {
  if (!game?.genesysMagicResolution) return;
  for (const dialog of document.querySelectorAll("dialog.genesys-magic-composer")) ensureTargetControls(dialog);
}

function syncOpenComposersFromFoundryTarget() {
  if (!game?.genesysMagicResolution) return;
  for (const dialog of document.querySelectorAll("dialog.genesys-magic-composer")) {
    ensureTargetControls(dialog);
    applyFoundryTarget(dialog, { clearStale: true });dialog.refresh54?.();
  }
}

let visibilityRefreshPending = false;
function refreshOpenMagicTargets() {
  if (visibilityRefreshPending) return;
  visibilityRefreshPending = true;
  queueMicrotask(() => {
    visibilityRefreshPending = false;
    for (const dialog of document.querySelectorAll('dialog.genesys-magic-composer')) {
      const caster = inferCaster(dialog), select = dialog.querySelector('[data-magic-target]');
      if (!caster || !select || !game.genesysMagicResolution?.actionNeedsTarget?.(actionId(dialog))) continue;
      const rows = targetRows(caster, actionId(dialog));
      // Avoid replacing a native dropdown or resetting a selected legal target
      // when the canvas sends frequent vision-update events.
      if (select.options.length === rows.length + 1 && rows.every((row, i) => select.options[i+1].value === row.id && select.options[i+1].textContent === row.name)) continue;
      populateTargetSelect(dialog); syncExtraTargets(dialog); dialog.refresh54?.();
    }
  });
}

function readEffects(dialog) {
  const effects = {};
  for (const toggle of dialog.querySelectorAll("[data-magic-effect-toggle].selected")) {
    const id = String(toggle.dataset.magicEffectToggle ?? "");
    if (id) effects[id] = 1;
  }
  for (const card of dialog.querySelectorAll("[data-magic-effect-card]")) {
    const id = String(card.dataset.magicEffectCard ?? "");
    const count = Math.max(0, Math.trunc(Number(card.querySelector(".genesys-magic-effect-stepper b")?.textContent ?? 0) || 0));
    if (id && count > 0) effects[id] = count;
  }
  return effects;
}

function syncExtraTargets(dialog){
 const action=actionId(dialog),effects=readEffects(dialog),primary=dialog.querySelector('[data-magic-target]')?.value??'';
 const extra=dialog.querySelector('[data-magic-extra]'),wrap=dialog.querySelector('[data-magic-extra-wrap]'),choices=dialog.querySelector('[data-magic-choices]');
 const caster=inferCaster(dialog);if(!extra||!choices||!caster)return;
 const summon=dialog.querySelector('[data-magic-summon]');if(summon){const w=summon.closest('[data-magic-summon-wrap]');w.hidden=action!=='conjure';summon.disabled=w.hidden;const p={selected:Object.keys(effects).map(id=>({effect:{id},count:effects[id]}))};const list=action==='conjure'?Array.from(game.actors.contents??[]).filter(a=>legalSummonTemplate(a,p)):[];const sig=JSON.stringify(list.map(a=>a.id));if(summon.dataset.signature!==sig){const old=summon.value;summon.dataset.signature=sig;summon.innerHTML='<option value="">GM narrative conjuration</option>'+list.map(a=>'<option value="'+esc(a.id)+'">'+esc(a.name)+'</option>').join('');if(list.some(a=>a.id===old))summon.value=old;}}
 const enabled=Boolean(effects['additional-target'])&&['heal','augment','barrier','curse','dispel'].includes(action);
 const previous=Array.from(extra.selectedOptions).map(o=>o.value);
 const selectedOrder=(dialog.magicExtraOrder52??[]).filter(v=>previous.includes(v));
 for(const v of previous)if(!selectedOrder.includes(v))selectedOrder.push(v);
 const primaryActor=game.genesysMagicResolution.resolveTarget(caster,primary);
 const rows=enabled?targetRows(caster,action).filter(e=>e.id!==primary&&(!primaryActor||e.actorUuid!==primaryActor.uuid)):[];
 const signature=JSON.stringify([action,primary,rows.map(e=>[e.id,e.name]),enabled]);
 if(extra.dataset.signature!==signature){extra.dataset.signature=signature;extra.innerHTML=rows.map(e=>'<option value="'+esc(e.id)+'" '+(previous.includes(e.id)?'selected':'')+'>'+esc(e.name)+'</option>').join('');}
 wrap.hidden=!enabled;extra.disabled=!enabled;
 if(!enabled)for(const o of extra.options)o.selected=false;
 const valid=Array.from(extra.selectedOptions).map(o=>o.value);
 dialog.magicExtraOrder52=enabled?selectedOrder.filter(v=>valid.includes(v)):[];
 const refs=[primary,...dialog.magicExtraOrder52].filter(Boolean);
 const prior=Object.fromEntries(Array.from(choices.querySelectorAll('select')).map(s=>[s.dataset.ref+'|'+s.dataset.kind,s.value]));
 const entries=refs.flatMap((ref,i)=>{
  const t=game.genesysMagicResolution.resolveTarget(caster,ref);if(!t)return [];
  const {conditions,criticals}=activeHealingChoices(t);const fields=[];
  if(action==='heal'&&effects.restoration)fields.push(['conditionId','Restoration',conditions.map(c=>({id:c.id,label:c.conditionId}))]);
  if(action==='heal'&&effects['heal-critical'])fields.push(['criticalId','Heal Critical',criticals.map(c=>({id:c.id,label:c.name??'Critical Injury'}))]);
  if(action==='dispel'&&i>0)fields.push(['effectId','Dispel',game.genesysMagicResolution.getActiveEffects(t).map(c=>({id:c.id,label:c.actionLabel??c.actionId}))]);
  return fields.map(([kind,label,opts])=>({ref,name:targetRows(caster,action).find(row=>row.id===ref)?.name??'Target',kind,label,opts}));
 });
 const key=JSON.stringify(entries);if(choices.dataset.signature===key)return;choices.dataset.signature=key;
 choices.innerHTML=entries.map(e=>'<label>'+esc(e.name)+' · '+esc(e.label)+'<select data-ref="'+esc(e.ref)+'" data-kind="'+esc(e.kind)+'"><option value="">'+(e.kind==='effectId'?'Choose effect':'No selection')+'</option>'+e.opts.map(o=>'<option value="'+esc(o.id)+'" '+(prior[e.ref+'|'+e.kind]===o.id?'selected':'')+'>'+esc(o.label)+'</option>').join('')+'</select></label>').join('');
}
function readTargetPlan(dialog){
 const primary=dialog.querySelector('[data-magic-target]')?.value??'';
 const selections=Array.from(dialog.querySelectorAll('[data-magic-choices] select'));
 const row=ref=>Object.fromEntries(selections.filter(s=>s.dataset.ref===ref).map(s=>[s.dataset.kind,s.value]));
 return {...row(primary),extraTargets:(dialog.magicExtraOrder52??[]).map(ref=>({targetRef:ref,...row(ref)}))};
}
function readSpecification(dialog) {
  return {
    skillId: String(dialog.querySelector("[data-magic-skill]")?.value ?? ""),
    actionId: String(dialog.querySelector("[data-magic-action]")?.value ?? ""),
    implementId: String(dialog.querySelector("[data-magic-implement]")?.value ?? ""),
    firstEffectId: String(dialog.querySelector("[data-magic-first-effect]")?.value ?? ""),
    targetRange: dialog.querySelector("[data-magic-range]")?.disabled?"":String(dialog.querySelector("[data-magic-range]")?.value??""),
    targetRef: String(dialog.querySelector("[data-magic-target]")?.value ?? ""),
    effectId: String(dialog.querySelector("[data-magic-dispel-effect]")?.value ?? ""),
    damageAdjustment:actionId(dialog)==='attack'?Number(dialog.querySelector('[data-magic-damage-adjustment]')?.value??0):0,
    damageImmune:actionId(dialog)==='attack'&&!!dialog.querySelector('[data-magic-damage-immune]')?.checked,
    summonTemplateId:dialog.querySelector('[data-magic-summon]')?.disabled?'':dialog.querySelector('[data-magic-summon]')?.value??'',
    ...readTargetPlan(dialog),
    situation:{contextId:dialog.querySelector('[data-magic-context]')?.value??'',setback:Number(dialog.querySelector('[data-magic-situational-setback]')?.value??0)},
    effects: readEffects(dialog)
  };
}

async function castFromComposer(dialog, button) {
  dialog.check26?.();
  const caster = inferCaster(dialog);
  if (!caster) throw new Error("Could not resolve the caster Actor for this Magic Action.");

  applyFoundryTarget(dialog, { clearStale: true });

  syncExtraTargets(dialog);
  const input = {...readSpecification(dialog),visibility32:dialog.querySelector('[name=visibility32]')?.value,spellName:dialog.querySelector('[data-spell54-name]')?.value?.trim().slice(0,96)};
  if (game.genesysMagicResolution.actionNeedsTarget(input.actionId) && !input.targetRef) throw new Error("Choose a target before rolling this spell.");
  const original = button.innerHTML;
  button.disabled = true;
  button.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Casting…';
  try {
    const outcome = await game.genesysMagicResolution.cast(caster, input);
    const targetName = outcome?.target?.name ? ` on ${outcome.target.name}` : "";
    ui?.notifications?.info?.(`${outcome.prepared.action.label}${targetName}: ${outcome.result.succeeded ? "SUCCESS" : "FAILURE"}.`);
    dialog.close?.();
    return outcome;
  }
  finally {
    button.disabled = false;
    button.innerHTML = original;
  }
}

document.addEventListener("click", (event) => {
  const open = event.target?.closest?.("[data-open-magic-composer]");
  if (!open) return;
  const root = open.closest("[data-genesys-sheet-tabs]");
  const actor = actorForRoot(root);
  pendingCasterId = String(actor?.id ?? "");
}, true);

document.addEventListener("change", (event) => {
  const dialog = event.target?.closest?.("dialog.genesys-magic-composer");
  if (!dialog) return;
  if (event.target.matches("[data-magic-action], [data-magic-skill]")) {
    queueMicrotask(() => {populateTargetSelect(dialog, { preserve: false });dialog.refresh54?.();});
    return;
  }
  if(event.target.matches("[data-magic-range], [data-magic-extra], [data-magic-choices] select")){syncExtraTargets(dialog);dialog.refresh54?.();return;}
  if (event.target.matches("[data-magic-target]")) {
    event.target.dataset.magicTargetSource = event.isTrusted ? "manual" : String(event.target.dataset.magicTargetSource ?? "");
    populateDispelSelect(dialog);dialog.refresh54?.();
  }
}, true);

document.addEventListener("click", async (event) => {
  const button = event.target?.closest?.("[data-magic-roll]");
  const dialog = button?.closest?.("dialog.genesys-magic-composer");
  if (!button || !dialog || !game?.genesysMagicResolution) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  if(button.disabled)return;
  try {
    await castFromComposer(dialog, button);
  }
  catch (error) {
    console.error(`${SYSTEM_ID} | ${VERSION} Magic cast failed`, error);
    ui?.notifications?.warn?.(String(error?.message ?? error));
  }
}, true);

const observer = new MutationObserver(() => ensureOpenComposers());
Hooks.once("ready", () => {
  ensureOpenComposers();
  observer.observe(document.body, { childList: true, subtree: true });
  Hooks.on("targetToken", (user) => {
    if (user?.id !== game?.user?.id) return;
    queueMicrotask(() => syncOpenComposersFromFoundryTarget());
  });
  for (const hook of ['updateActor', 'createActor', 'deleteActor', 'updateToken', 'createToken', 'deleteToken', 'canvasReady', 'canvasTearDown', 'sightRefresh', 'genesysPresentationChanged']) Hooks.on(hook, refreshOpenMagicTargets);
  console.log(`${SYSTEM_ID} | ${VERSION} Magic target UI ready`);
});
import { GenesysUiObserver as MutationObserver } from "./ui-mount-coordinator-v1812.js";
