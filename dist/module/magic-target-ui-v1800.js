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
  if(rangeWrap){rangeWrap.hidden=action!=="attack";rangeWrap.querySelector("select").disabled=action!=="attack";}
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
    if (!select.value && ["heal", "barrier", "augment"].includes(action) && rows.some((entry) => entry.id === "self")) {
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
  range.innerHTML='Attack range<select data-magic-range><option value="short">Short</option><option value="engaged">Engaged</option><option value="medium">Medium</option><option value="long">Long</option><option value="extreme">Extreme</option></select>';
  selects.append(target,range,dispel);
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
  populateTargetSelect(dialog, { preserve: false });dialog.refresh54?.();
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

function readSpecification(dialog) {
  return {
    skillId: String(dialog.querySelector("[data-magic-skill]")?.value ?? ""),
    actionId: String(dialog.querySelector("[data-magic-action]")?.value ?? ""),
    implementId: String(dialog.querySelector("[data-magic-implement]")?.value ?? ""),
    firstEffectId: String(dialog.querySelector("[data-magic-first-effect]")?.value ?? ""),
    targetRange: actionId(dialog)==="attack"?String(dialog.querySelector("[data-magic-range]")?.value??"short"):"",
    targetRef: String(dialog.querySelector("[data-magic-target]")?.value ?? ""),
    effectId: String(dialog.querySelector("[data-magic-dispel-effect]")?.value ?? ""),
    damageAdjustment:actionId(dialog)==='attack'?Number(dialog.querySelector('[data-magic-damage-adjustment]')?.value??0):0,
    damageImmune:actionId(dialog)==='attack'&&!!dialog.querySelector('[data-magic-damage-immune]')?.checked,
    effects: readEffects(dialog)
  };
}

async function castFromComposer(dialog, button) {
  dialog.check26?.();
  const caster = inferCaster(dialog);
  if (!caster) throw new Error("Could not resolve the caster Actor for this Magic Action.");

  applyFoundryTarget(dialog, { clearStale: true });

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
  if(event.target.matches("[data-magic-range]")){dialog.refresh54?.();return;}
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
  console.log(`${SYSTEM_ID} | ${VERSION} Magic target UI ready`);
});
import { GenesysUiObserver as MutationObserver } from "./ui-mount-coordinator-v1812.js";
