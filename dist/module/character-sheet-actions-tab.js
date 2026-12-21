import {review as review28} from './review26.js';
import {ready as weaponReady2014} from './equipment-state.js';
import {ACTION_BINDINGS,installDefaultActions} from './action-defaults.js';
import {prepareActorSkillEngineCheck,promptActorCheckCharacteristicChoice,rollPreparedActorCheckToChat} from './check-ui.js';
import {useSceneTurnManeuver} from './initiative-service.js';
import {listActionTemplateSources,resolveActionTemplateSource} from './action-template-sources.js';
const SYSTEM_ID = "genesys-vtt";
const CUSTOM_ACTIONS_FLAG = "customActions";

function esc(value) {
    return String(value ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");
}

function actionId() {
    return `action:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`;
}

function actorForRoot(root) {
    const actorId = String(root?.dataset?.walletId ?? root?.dataset?.actorId ?? "");
    if (actorId) {
        const direct = game?.actors?.get?.(actorId);
        if (direct)
            return direct;
    }
    const name = String(root?.dataset?.actorName ?? "");
    const worldActor = Array.from(game?.actors ?? []).find((actor) => actor?.name === name && actor?.isOwner);
    if (worldActor) {
        root.dataset.actorId = worldActor.id;
        return worldActor;
    }
    const tokenActor = Array.from(canvas?.tokens?.placeables ?? [])
        .map((token) => token?.actor)
        .find((actor) => actor?.name === name && actor?.isOwner);
    return tokenActor ?? null;
}

function normalizeCustomAction(raw = {}) {
    return {
        id: String(raw.id ?? actionId()),
        name: String(raw.name ?? "Custom Action"),
        binding: ACTION_BINDINGS.includes(raw.binding) ? raw.binding : 'skill-check',
        heroicId: String(raw.heroicId ?? ''),
        sourceUuid: String(raw.sourceUuid ?? ''),
        activation: String(raw.activation ?? "action"),
        skillId: String(raw.skillId ?? ""),
        difficulty: Math.max(0, Math.min(5, Math.trunc(Number(raw.difficulty ?? 2) || 0))),
        notes: String(raw.notes ?? "")
    };
}

function customActions(actor) {
    const raw = actor?.getFlag?.(SYSTEM_ID, CUSTOM_ACTIONS_FLAG) ?? [];
    return Array.isArray(raw) ? raw.map(normalizeCustomAction) : [];
}

async function writeCustomActions(actor, actions) {
    if (!actor?.setFlag)
        throw new Error("Unable to resolve the Actor for this sheet.");
    await actor.setFlag(SYSTEM_ID, CUSTOM_ACTIONS_FLAG, actions.map(normalizeCustomAction));
}

function makeSection(title, subtitle = "") {
    const section = document.createElement("section");
    section.className = "genesys-fantasy-panel genesys-ornate-panel genesys-actions-section";
    const banner = document.createElement("div");
    banner.className = "genesys-panel-banner";
    const copy = document.createElement("div");
    const heading = document.createElement("h2");
    heading.textContent = title;
    copy.append(heading);
    if (subtitle) {
        const text = document.createElement("p");
        text.textContent = subtitle;
        copy.append(text);
    }
    banner.append(copy);
    section.append(banner);
    return section;
}

function buildQuickDicePool() {
    const pool = document.createElement("section");
    pool.className = "genesys-fantasy-panel genesys-ornate-panel genesys-quick-pool genesys-actions-quick-pool";
    pool.dataset.quickDicePool = "true";
    pool.innerHTML = `<div class="genesys-panel-banner"><h2>Quick Dice Pool</h2></div>
      <div class="genesys-quick-dice-row">
        <button type="button" class="genesys-quick-die die-boost" data-quick-die="boost" title="Boost"><span class="die-glyph">◆</span><strong data-quick-count>0</strong></button>
        <button type="button" class="genesys-quick-die die-ability" data-quick-die="ability" title="Ability"><span class="die-glyph">◆</span><strong data-quick-count>0</strong></button>
        <button type="button" class="genesys-quick-die die-proficiency" data-quick-die="proficiency" title="Proficiency"><span class="die-glyph">✦</span><strong data-quick-count>0</strong></button>
        <button type="button" class="genesys-quick-die die-setback" data-quick-die="setback" title="Setback"><span class="die-glyph">●</span><strong data-quick-count>0</strong></button>
        <button type="button" class="genesys-quick-die die-difficulty" data-quick-die="difficulty" title="Difficulty"><span class="die-glyph">⬢</span><strong data-quick-count>0</strong></button>
        <button type="button" class="genesys-quick-die die-challenge" data-quick-die="challenge" title="Challenge"><span class="die-glyph">▼</span><strong data-quick-count>0</strong></button>
      </div>
      <div class="genesys-quick-pool-actions"><button type="button" class="genesys-primary-action" data-quick-roll><i class="fa-solid fa-dice" aria-hidden="true"></i> Roll Dice</button><button type="button" class="genesys-secondary-action" data-quick-clear>Clear</button></div>`;
    return pool;
}

function buildNarrativeDiceTransfer(root) {
    const actor = actorForRoot(root);
    const service = game?.genesysNarrativeDice;
    const inbox = service?.readInbox?.(actor) ?? [];
    const inboxSummary = service?.summarizeInbox?.(inbox) ?? { boost: 0, setback: 0 };
    const inboxCount = inboxSummary.boost + inboxSummary.setback;
    const recipients = service?.listRecipients?.() ?? [];
    const section = document.createElement("section");
    section.className = "genesys-narrative-dice-transfer";

    const inboxRows = inbox.length
        ? `<ul class="genesys-narrative-dice-inbox-list">${inbox.map((entry) => `<li><span class="genesys-transfer-die genesys-transfer-die-${esc(entry.dieType)}">${entry.dieType === "setback" ? "●" : "◆"}</span><strong>${entry.count} ${entry.dieType === "setback" ? "Setback" : "Boost"}</strong><span>from ${esc(entry.sourceActorName)}</span></li>`).join("")}</ul>`
        : '<p class="genesys-narrative-dice-empty">No transferred dice waiting.</p>';
    const options = recipients.map((recipient) => {
        const self = recipient.uuid === actor?.uuid || recipient.id === actor?.id;
        return `<option value="${esc(recipient.uuid)}"${self ? " selected" : ""}>${esc(recipient.name)}${self ? " (self)" : ""}</option>`;
    }).join("");

    section.innerHTML = `<div class="genesys-narrative-dice-heading"><div><strong><i class="fa-solid fa-share-nodes" aria-hidden="true"></i> Narrative Dice Transfer</strong><small>Waiting dice are added to the recipient's next roll and consumed once.</small></div><span class="genesys-narrative-dice-count">${inboxCount}</span></div>
      <div class="genesys-narrative-dice-inbox"><span class="genesys-narrative-dice-label">Incoming</span>${inboxRows}</div>
      <div class="genesys-narrative-dice-send">
        <label>Die<select data-transfer-die><option value="boost">Boost</option><option value="setback">Setback</option></select></label>
        <label>Amount<input type="number" min="1" max="5" value="1" data-transfer-count /></label>
        <label>Recipient<select data-transfer-recipient>${options}</select></label>
        <button type="button" class="genesys-primary-action" data-transfer-send${actor && recipients.length ? "" : " disabled"}><i class="fa-solid fa-paper-plane" aria-hidden="true"></i> Send</button>
      </div>`;
    return section;
}

function buildRollTools(root) {
    const details = document.createElement("details");
    details.className = "genesys-fantasy-panel genesys-ornate-panel genesys-actions-roll-tools genesys-actions-dice-tools";
    details.open = false;
    const summary = document.createElement("summary");
    summary.className = "genesys-actions-dice-tools-summary";
    summary.innerHTML = '<span><i class="fa-solid fa-dice" aria-hidden="true"></i><strong>Dice Tools</strong><small>Quick Dice Pool & Advanced Check Setup</small></span><i class="fa-solid fa-chevron-down" aria-hidden="true"></i>';
    const body = document.createElement("div");
    body.className = "genesys-actions-dice-tools-body";
    body.append(buildQuickDicePool(), buildNarrativeDiceTransfer(root));

    const sourceAdvanced = root.querySelector("[data-genesys-tab-panel='skills'] .genesys-check-engine-lab");
    if (sourceAdvanced) {
        sourceAdvanced.hidden = true;
        sourceAdvanced.classList.add("genesys-check-engine-source");
        const advanced = sourceAdvanced.cloneNode(true);
        advanced.hidden = false;
        advanced.classList.remove("genesys-check-engine-source");
        advanced.classList.add("genesys-actions-check-engine");
        advanced.open = false;
        for (const control of advanced.querySelectorAll("input, select")) {
            control.addEventListener("change", () => {
                const dataKey = Object.keys(control.dataset)[0];
                if (!dataKey)
                    return;
                const source = sourceAdvanced.querySelector(`[data-${dataKey.replace(/[A-Z]/g, (char) => `-${char.toLowerCase()}`)}]`);
                if (!source)
                    return;
                source.value = control.value;
                source.dispatchEvent(new Event("change", { bubbles: true }));
            });
        }
        body.append(advanced);
    }
    details.append(summary, body);
    return details;
}

function addExplicitWeaponEditButtons(section) {
    for (const row of section.querySelectorAll(".genesys-item-row[data-item-id]")) {
        const actions = row.querySelector(".genesys-item-actions");
        if (!actions || actions.querySelector("[data-actions-explicit-edit]"))
            continue;
        const edit = document.createElement("button");
        edit.type = "button";
        edit.dataset.action = "editItem";
        edit.dataset.actionsExplicitEdit = "true";
        edit.title = "Edit this Action's source weapon";
        edit.textContent = "Edit";
        actions.prepend(edit);
    }
}

function buildCombatActions(root) {
    const section = makeSection("Combat Actions", "Attack with the character's current weapons using live Skills, Characteristics, Talents, and target state.");
    const inventory = root.querySelector("[data-genesys-tab-panel='equipment'] .genesys-inventory-panel");
    if (!inventory) {
        section.insertAdjacentHTML("beforeend", '<p class="genesys-empty-row">No combat actions available.</p>');
        return section;
    }
    const combatControls = inventory.querySelector(".genesys-combat-controls")?.cloneNode(true);
    if (combatControls)
        section.append(combatControls);
    const weaponGroup = Array.from(inventory.querySelectorAll(".genesys-item-group"))
        .find((group) => group.querySelector("summary")?.textContent?.trim()?.toLowerCase()?.startsWith("weapons"));
    if (weaponGroup) {
        const clone = weaponGroup.cloneNode(true);
        const actor=actorForRoot(root);
        for(const row of clone.querySelectorAll(".genesys-item-row[data-item-id]")){
            const item=actor?.items?.get?.(row.dataset.itemId);
            if(item&&!weaponReady2014(item,actor))row.remove();
            row.querySelector("[data-ready-item]")?.remove();
        }
        clone.querySelector("summary").textContent="Weapons ("+clone.querySelectorAll(".genesys-item-row").length+")";
        clone.querySelector('.genesys-item-head span')?.remove();
        clone.querySelector('.eq15')?.classList.remove('eq15');
        clone.open = true;
        section.append(clone);
        addExplicitWeaponEditButtons(section);
    }
    else {
        section.insertAdjacentHTML("beforeend", '<p class="genesys-empty-row">No weapons equipped.</p>');
    }
    section.classList.add("genesys-inventory-panel");
    return section;
}

function buildTalentActions(root) {
    const section = makeSection("Talent Actions", "Active Talents appear here when they provide an action the character can currently invoke.");
    const source = root.querySelector("[data-genesys-tab-panel='talents']");
    const activeCards = Array.from(source?.querySelectorAll?.(".genesys-talent-card") ?? [])
        .filter((card) => card.querySelector("[data-action='useTalent']"));
    if (!activeCards.length) {
        section.insertAdjacentHTML("beforeend", '<p class="genesys-empty-row">No active Talent Actions available right now.</p>');
        return section;
    }
    const grid = document.createElement("div");
    grid.className = "genesys-actions-card-grid";
    for (const card of activeCards) {
        const clone = card.cloneNode(true);
        clone.classList.add("genesys-action-card");
        const actions = clone.querySelector(".genesys-talent-card-actions");
        if (actions && !actions.querySelector("[data-actions-explicit-edit]")) {
            const edit = document.createElement("button");
            edit.type = "button";
            edit.dataset.action = "editItem";
            edit.dataset.actionsExplicitEdit = "true";
            edit.title = "Edit this Action's source Talent";
            edit.textContent = "Edit";
            actions.prepend(edit);
        }
        grid.append(clone);
    }
    section.append(grid);
    return section;
}

function buildCustomActions(root) {
    const section = makeSection("Custom Actions", "Actor-specific actions created by the player or GM.");
    const actor = actorForRoot(root);
    const actions = customActions(actor);
    const grid = document.createElement("div");
    grid.className = "genesys-actions-card-grid genesys-custom-actions-grid";
    if (!actions.length) {
        const empty = document.createElement("p");
        empty.className = "genesys-empty-row";
        empty.textContent = "No Custom Actions yet. Use + Custom Action above to create one.";
        section.append(empty);
        return section;
    }
    for (const action of actions) {
        const card = document.createElement("article");
        card.className = "genesys-general-action-card genesys-custom-action-card";
        card.dataset.customActionId = action.id;
        card.innerHTML = `<i class="fa-solid fa-wand-sparkles" aria-hidden="true"></i><div class="genesys-custom-action-copy"><strong>${esc(action.name)}</strong><p>${esc(action.activation)}${action.skillId ? ` · ${esc(action.skillId)}` : ""}${action.binding==='skill-check' ? ` · Difficulty ${action.difficulty}` : ''}</p>${action.notes ? `<small>${esc(action.notes)}</small>` : ""}</div><div class="genesys-custom-action-buttons"><button type="button" data-custom-action-use="${esc(action.id)}">Use</button><button type="button" data-custom-action-edit="${esc(action.id)}">Edit</button><button type="button" data-custom-action-delete="${esc(action.id)}" title="Delete Custom Action">×</button></div>`;
        grid.append(card);
    }
    section.append(grid);
    return section;
}

function buildGeneralActions() {
    const section = makeSection("General Actions", "Encounter maneuvers and check tools. Assist bonuses are resolved by the GM.");
    const grid = document.createElement("div");
    grid.className = "genesys-actions-general-grid";
    const entries = [
        ["fa-solid fa-hand", "Assist", "Assist another character when the fiction and encounter rules allow it."],
        ["fa-solid fa-person-running", "Maneuver", "Movement and other maneuver-based options remain governed by the encounter state."],
        ["fa-solid fa-dice", "Custom Check", "Use Skills or Quick Dice Pool for checks that are not represented by a dedicated Action yet."]
    ];
    for (const [iconClass, label, description] of entries) {
        const card = document.createElement("div");
        card.className = "genesys-general-action-card";
        card.innerHTML = `<i class="${iconClass}" aria-hidden="true"></i><div><strong>${label}</strong><p>${description}</p><button type="button" data-general-action="${label}">${label === "Custom Check" ? "Open Dice Tools" : "Use maneuver"}</button></div>`;
        grid.append(card);
    }
    section.append(grid);
    return section;
}

function buildActionsToolbar() {
    const toolbar = document.createElement("div");
    toolbar.className = "genesys-actions-toolbar";
    toolbar.innerHTML = `<div><strong>Actions</strong><span>Live actions, actor-specific actions, and reusable templates.</span></div><button type="button" data-action-library>Action Library</button><button type="button" class="genesys-primary-action genesys-create-custom-action" data-custom-action-create><i class="fa-solid fa-plus" aria-hidden="true"></i> Custom Action</button>`;
    return toolbar;
}

function buildActionEditor(root) {
    const dialog = document.createElement("dialog");
    dialog.className = "genesys-custom-action-editor";
    dialog.dataset.customActionEditor = "true";
    dialog.innerHTML = `<form method="dialog" class="genesys-custom-action-form"><header><div><strong data-custom-action-editor-title>Custom Action</strong><small>Actor-bound Action</small></div><button type="button" data-custom-action-cancel aria-label="Close">×</button></header><input type="hidden" name="actionId" value="" /><div class="genesys-custom-action-form-grid"><label>Name<input placeholder="Name the action" type="text" name="actionName" value="" required /></label><label>Activation<select name="activation"><option value="action">Action</option><option value="maneuver">Maneuver</option><option value="incidental">Incidental</option><option value="out-of-turn-incidental">Out-of-Turn Incidental</option></select></label><label>Behavior<select name="binding"><option value="skill-check">Skill check (live character values)</option><option value="assist">Assist maneuver</option><option value="maneuver">Maneuver</option><option value="custom-check">Open Dice Tools</option><option value="heroic">Selected Heroic ability</option></select></label><label>Skill<input type="text" name="skillId" value="" placeholder="e.g. athletics, melee-heavy" /></label><label>Difficulty<input type="number" name="difficulty" value="2" min="0" max="5" /></label></div><label class="genesys-custom-action-notes">Description<textarea name="notes" rows="5" placeholder="What does this Action do?"></textarea></label><footer><button type="button" data-custom-action-cancel>Cancel</button><button type="submit" class="genesys-primary-action">Save Action</button></footer></form>`;
    root.append(dialog);
    return dialog;
}

function openActionEditor(root, action = null) {
    const dialog = root.querySelector("[data-custom-action-editor]") ?? buildActionEditor(root);
    const normalized = action ? normalizeCustomAction(action) : normalizeCustomAction({ name: "Custom Action", difficulty: 2 });
    dialog.querySelector("[data-custom-action-editor-title]").textContent = action ? `Edit ${normalized.name}` : "Create Custom Action";
    dialog.querySelector("[name='actionId']").value = action ? normalized.id : "";
    dialog.querySelector("[name='actionName']").value = normalized.name;
    dialog.querySelector("[name='binding']").value = normalized.binding;
    dialog.querySelector("[name='activation']").value = normalized.activation;
    dialog.querySelector("[name='skillId']").value = normalized.skillId;
    dialog.querySelector("[name='difficulty']").value = String(normalized.difficulty);
    dialog.querySelector("[name='notes']").value = normalized.notes;
    dialog.showModal?.();
}

function rebuildActionsPanel(root) {
    root.querySelector("[data-genesys-tab='actions']")?.remove();
    const hero=root.querySelector('[data-heroic-actions-panel]');
    if(hero){const row=hero.closest('.heroRow28');const b=row?.querySelector('[data-action=activateHeroic]');if(b)hero.querySelector('.genesys-heroic-title-row-v1842').append(b);root.prepend(hero)}
    root.querySelector("[data-genesys-tab-panel='actions']")?.remove();
    root.querySelector("[data-custom-action-editor]")?.remove();
    delete root.dataset.genesysActionsTab;
    buildActionsPanel(root);
    root.querySelector("[data-genesys-tab='actions']")?.click?.();
}

function buildActionsPanel(root) {
    if (!root || root.dataset.genesysActionsTab === "true")
        return;
    const tabs = root.querySelector(".genesys-sheet-tabs");
    const equipmentTab = root.querySelector("[data-genesys-tab='equipment']");
    const equipmentPanel = root.querySelector("[data-genesys-tab-panel='equipment']");
    if (!tabs || !equipmentTab || !equipmentPanel)
        return;
    actorForRoot(root);
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.genesysTab = "actions";
    button.textContent = "Actions";
    equipmentTab.before(button);
    const panel = document.createElement("div");
    panel.className = "genesys-tab-panel genesys-actions-panel";
    panel.dataset.genesysTabPanel = "actions";
    panel.hidden = true;

    const a=actorForRoot(root);
    panel.classList.add('layout28');
    const bar=buildActionsToolbar();bar.className='bar28';bar.firstElementChild.remove();
    const tools=buildRollTools(root),popup=document.createElement('dialog');
    popup.className='tools28 genesys-vtt';tools.open=true;tools.querySelector('summary').hidden=true;
    function button28(parent,label,fn){
        const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=fn;parent.append(b);return b;
    }
    button28(bar,'Dice Tools',()=>popup.show()).dataset.tools28='';
    const close=button28(popup,'Close',()=>popup.close());close.style.float='right';popup.append(tools);
    const recovery=document.createElement('div');recovery.className='bar28';recovery.hidden=true;
    button28(bar,'Recovery ▾',()=>{recovery.hidden=!recovery.hidden});
    for(const [op,label] of [['rest','Night’s Rest'],['treat','Medical Treatment'],...(game.user.isGM?[['fear','Request Fear']]:[])]){
        const b=button28(op==='fear'?bar:recovery,label);b.dataset.action='desk20';b.dataset.op=op;
    }
    panel.append(bar,recovery,popup);
    const catalog=[], favorites=makeSection('★ Favorites');
    function register(key,name,host,trigger){
        if(!trigger||!host)return;
        const star=button28(host,'☆',async()=>{
            if(!(a?.isOwner||game.user.isGM)||star.disabled)return;
            star.disabled=true;
            try{
                const f=new Set(a.getFlag(SYSTEM_ID,'favorites28')??[]);
                if(!f.delete(key))f.add(key);
                await a.setFlag(SYSTEM_ID,'favorites28',[...f]);refresh();
            }catch(err){ui.notifications.warn(err.message)}finally{star.disabled=false}
        });
        star.className='star28';star.title='Favorite · '+name;star.setAttribute('aria-label',star.title);
        catalog.push({key,name,star,trigger});
    }
    const pins=document.createElement('div');pins.className='pins28';favorites.append(pins);
    function refresh(){
        const saved=new Set(a?.getFlag?.(SYSTEM_ID,'favorites28')??[]);
        pins.replaceChildren();
        for(const {key,name,star,trigger} of catalog){
            const yes=saved.has(key);star.textContent=yes?'★':'☆';star.setAttribute('aria-pressed',String(yes));
            if(yes)button28(pins,name,()=>trigger.click()).disabled=trigger.disabled;
        }
        favorites.hidden=!pins.childElementCount;
    }
    const hero=root.querySelector('[data-heroic-actions-panel]');
    if(hero){
        const title=hero.querySelector('.genesys-heroic-title-row-v1842');
        const details=document.createElement('details');details.className='hero28';
        const summary=document.createElement('summary');summary.textContent='Heroic Ability';
        if(title){
            const name=title.querySelector('strong').textContent;
            summary.textContent+=' · '+name+' · '+hero.querySelector('.genesys-v1752-heroic-stats div:last-child strong').textContent+' uses';
            const activate=title.querySelector('button');title.hidden=true;
            const row=document.createElement('div');row.className='heroRow28';row.append(details,activate);panel.append(row);
            register('hero:'+a?.system?.heroicAbility?.primaryEffectId,name,row,activate);
        }else panel.append(details);
        hero.hidden=false;details.append(summary,hero);
    }
    panel.append(favorites);
    const combat=buildCombatActions(root),general=buildGeneralActions(),talents=buildTalentActions(root);
    for(const row of combat.querySelectorAll('.genesys-item-row')){
        const host=row.querySelector('.genesys-item-actions');
        host.querySelector('[data-action=deleteItem]')?.remove();
        host.querySelector('[data-actions-explicit-edit]')?.remove();
        register('weapon:'+row.dataset.itemId,row.querySelector('.genesys-item-name').textContent,host,host.querySelector('[data-action=rollCombatWeapon]'));
    }
    if(!combat.querySelector('.genesys-item-row'))combat.querySelector('.genesys-item-group')?.remove();
    const unarmed=equipmentPanel.querySelector('[data-unarmed]');
    if(unarmed){
        const b=unarmed.cloneNode(true);b.textContent='Unarmed';combat.querySelector('.genesys-panel-banner').append(b);
        for(const toggle of equipmentPanel.querySelectorAll('[data-unarmed-strain],[data-two-weapons]'))combat.append(toggle.closest('label').cloneNode(true));
    }
    const magic=document.createElement('div');magic.dataset.genesysMagicColumn='true';magic.className='magic28';
    if(a&&game.genesysMagic?.getActorState?.(a)?.canCastAny){
        for(const spell of a.getFlag?.(SYSTEM_ID,'spells26')??[]){
            const row=document.createElement('div');row.className='bar28';magic.append(row);
            const cast=button28(row,spell.name,()=>game.genesysMagicComposer.open(a,{preset:spell}));
            register('spell:'+spell.name,spell.name,row,cast);
        }
    }
    for(const card of talents.querySelectorAll('article')){
        const use=card.querySelector('[data-action=useTalent]'),name=card.querySelector('.genesys-item-name').textContent;
        const row=document.createElement('div');row.className='bar28';row.append(name,use);card.replaceWith(row);
        register('talent:'+use.dataset.sourceId+':'+use.dataset.ruleId,name,row,use);
    }
    for(const b of general.querySelectorAll('[data-general-action]')){
        const row=b.closest('.genesys-general-action-card'),name=b.dataset.generalAction;
        b.title=row.querySelector('p').textContent;b.textContent=name;row.replaceChildren(b);
        register('general:'+name,name,row,b);
    }
    const actions=customActions(a);
    for(const card of buildCustomActions(root).querySelectorAll('[data-custom-action-id]')){
        const action=actions.find(x=>x.id===card.dataset.customActionId);
        const section=action.binding==='heroic'?talents:/^(melee|brawl|ranged|gunnery)/i.test(action.skillId)?combat:/^(arcana|primal|divine|verse|runes)$/i.test(action.skillId)?magic:general;
        section.append(card);register('action:'+action.id,action.name,card.querySelector('.genesys-custom-action-buttons'),card.querySelector('[data-custom-action-use]'));
    }
    panel.append(combat,magic);
    if(talents.querySelector('button')){talents.querySelector('.genesys-empty-row')?.remove();panel.append(talents)}
    panel.append(general);refresh();
    equipmentPanel.before(panel);
    root.dataset.genesysActionsTab = "true";
}

async function saveEditor(root, form) {
    const actor = actorForRoot(root);
    if (!actor)
        throw new Error("Could not resolve this character Actor.");
    const id = String(form.elements.actionId?.value ?? "");
    const actions = customActions(actor);
    const nextAction = normalizeCustomAction({ heroicId: actions.find(a=>a.id===id)?.heroicId, sourceUuid: actions.find(a=>a.id===id)?.sourceUuid, binding: form.elements.binding?.value, id: id || actionId(), name: form.elements.actionName?.value, activation: form.elements.activation?.value, skillId: form.elements.skillId?.value, difficulty: form.elements.difficulty?.value, notes: form.elements.notes?.value });
    const index = actions.findIndex((entry) => entry.id === id);
    if (index >= 0)
        actions[index] = nextAction;
    else
        actions.push(nextAction);
    await writeCustomActions(actor, actions);
    rebuildActionsPanel(root);
}

async function deleteCustomAction(root, id) {
    const actor = actorForRoot(root);
    if (!actor)
        throw new Error("Could not resolve this character Actor.");
    await writeCustomActions(actor, customActions(actor).filter((action) => action.id !== id));
    rebuildActionsPanel(root);
}

function initializeActionsTabs() {
    for (const root of document.querySelectorAll("[data-genesys-sheet-tabs]"))
        buildActionsPanel(root);
}

document.addEventListener("click", async (event) => {
    const sendTransfer = event.target?.closest?.("[data-transfer-send]");
    if (sendTransfer) {
        event.preventDefault();
        event.stopPropagation();
        const root = sendTransfer.closest("[data-genesys-sheet-tabs]");
        const actor = actorForRoot(root);
        const panel = sendTransfer.closest(".genesys-narrative-dice-transfer");
        const targetUuid = panel?.querySelector?.("[data-transfer-recipient]")?.value;
        const dieType = panel?.querySelector?.("[data-transfer-die]")?.value;
        const count = Number(panel?.querySelector?.("[data-transfer-count]")?.value ?? 1);
        try {
            const recipient = game.genesysNarrativeDice.listRecipients().find((entry) => entry.uuid === targetUuid);
            await game.genesysNarrativeDice.send(actor, targetUuid, dieType, count);
            ui?.notifications?.info?.(`${Math.max(1, Math.min(5, Math.trunc(count) || 1))} ${dieType === "setback" ? "Setback" : "Boost"} sent to ${recipient?.name ?? "the recipient"}.`);
            rebuildActionsPanel(root);
            const rebuiltDiceTools = root.querySelector(".genesys-actions-dice-tools");
            if (rebuiltDiceTools)
                rebuiltDiceTools.open = true;
        }
        catch (error) {
            console.error("genesys-vtt | Narrative Dice Transfer failed", error);
            ui?.notifications?.error?.(String(error?.message ?? error));
        }
        return;
    }
    const use=event.target?.closest?.('[data-custom-action-use]');
    if(use){
        event.preventDefault();if(use.disabled)return;use.disabled=true;
        try{
            const root=use.closest('[data-genesys-sheet-tabs]'),actor=actorForRoot(root);
            if(!actor||!(actor.isOwner||game.user.isGM))throw Error('Character ownership required.');
            const action=customActions(actor).find(a=>a.id===use.dataset.customActionUse);
            if(!action)throw Error('Action no longer exists.');
            if(action.binding==='heroic'){
                if(!action.heroicId||actor.system?.heroicAbility?.primaryEffectId!==action.heroicId)throw Error('This character must select this Heroic ability through character creation first. This shortcut does not grant it.');
                await game.genesysHeroicLive.requestActivation(actor);
            }else if(action.binding!=='skill-check'){
                const label={assist:'Assist',maneuver:'Maneuver','custom-check':'Custom Check'}[action.binding];
                root.querySelector(`[data-general-action="${label}"]`)?.click();
            }else{
                if(!action.skillId)throw Error('Edit this action and choose a Skill ID first.');
                const yes=await foundry.applications.api.DialogV2.confirm({window:{title:action.name},content:`<p>Roll ${esc(action.skillId)} at difficulty ${action.difficulty} using current character values? Resolve activation costs and narrative effects manually.</p>`,rejectClose:false});
                if(!yes)return;
                const choice=await promptActorCheckCharacteristicChoice(actor,action.skillId,{tags:['skill-check']});
                const prepared=await review28(actor,action.skillId,{mode:'standard',difficulty:action.difficulty,characteristicOverrideId:choice?.characteristicId,appliedRuleLabel:choice?.talentLabel},prepareActorSkillEngineCheck);if(!prepared)return;
                await rollPreparedActorCheckToChat(prepared,actor.name,actor.id,actor);
            }
        }catch(error){ui.notifications.warn(error.message);}finally{use.disabled=false;}
        return;
    }
    const general=event.target?.closest?.('[data-general-action]');
    if(general){
        event.preventDefault();const root=general.closest('[data-genesys-sheet-tabs]');
        if(general.dataset.generalAction==='Custom Check'){
            root?.querySelector('[data-tools28]')?.click();return;
        }
        if(general.disabled)return;general.disabled=true;
        try{
            const actor=actorForRoot(root);if(!actor||!(actor.isOwner||game.user.isGM))throw Error('Character ownership required.');
            const scene=globalThis.canvas?.scene;if(!scene)throw Error('Open an encounter scene first.');
            const assist=general.dataset.generalAction==='Assist';
            const yes=await foundry.applications.api.DialogV2.confirm({window:{title:assist?'Assist maneuver':'Use maneuver'},content:assist?'<p>Spend this character’s maneuver to assist an engaged ally? GM confirms the ally and eligibility. Apply skilled assistance or one Boost manually to the appropriate check; assistance lasts until the ally’s next activation.</p>':'<p>Spend this character’s maneuver? Resolve movement or other effects with the normal scene tools.</p>',rejectClose:false});
            if(!yes)return;
            if(canvas.scene?.id!==scene.id)throw Error('Scene changed. Try again.');
            await useSceneTurnManeuver(actor,scene);
            ui.notifications.info(assist?'Assist maneuver spent. GM resolves the assistance bonus.':'Maneuver spent.');
        }catch(error){ui.notifications.warn(error.message);}finally{general.disabled=false;}
        return;
    }
    const library=event.target?.closest?.('[data-action-library]');
    if(library){
        event.preventDefault();const root=library.closest('[data-genesys-sheet-tabs]'),actor=actorForRoot(root);
        try{
            const entries=await listActionTemplateSources();
            const choice=await foundry.applications.api.DialogV2.wait({window:{title:'Action Library'},content:`<p>Choose a world or Compendium Action Template. Adding creates an independent character action.</p><select name="template">${entries.map(i=>`<option value="${esc(i.key)}">${esc(i.label)}</option>`).join('')}</select>`,buttons:[{action:'add',label:'Add to character',callback:(_e,_b,d)=>({id:d.element.querySelector('select').value,kind:'add'})},{action:'source',label:'Open source',callback:(_e,_b,d)=>({id:d.element.querySelector('select').value,kind:'source'})},...(game.user.isGM?[{action:'install',label:'Install missing defaults',callback:()=>({kind:'install'})},{action:'new',label:'Create template',callback:()=>({kind:'new'})}]:[])],rejectClose:false});
            if(!choice)return;
            if(choice.kind==='install'){const count=await installDefaultActions();ui.notifications.info(`${count} default Actions installed in Items → Actions.`);return;}
            if(choice.kind==='new'){
                if(!game.user.isGM)throw Error('GM required.');
                let folder=game.folders.contents.find(f=>f.type==='Item'&&f.name==='Actions'&&!f.folder);
                if(!folder)folder=await foundry.documents.Folder.create({name:'Actions',type:'Item',folder:null});
                const item=await foundry.documents.Item.create({name:'New Action',type:'actionTemplate',folder:folder.id,ownership:{default:0}});await item.sheet.render(true);return;
            }
            const item=await resolveActionTemplateSource(entries.find(row=>row.key===choice.id));
            if(choice.kind==='source'){await item.sheet.render(true);return;}
            if(!actor || !(game.user.isGM||actor.isOwner))throw Error('Character ownership required.');
            await writeCustomActions(actor,[...customActions(actor),normalizeCustomAction({...item.system,sourceUuid:item.uuid,name:item.name,id:actionId()})]);rebuildActionsPanel(root);
        }catch(error){ui.notifications.warn(error.message);}
        return;
    }
    const create = event.target?.closest?.("[data-custom-action-create]");
    if (create) {
        event.preventDefault();
        event.stopPropagation();
        const root = create.closest("[data-genesys-sheet-tabs]");
        if (root)
            openActionEditor(root);
        return;
    }
    const edit = event.target?.closest?.("[data-custom-action-edit]");
    if (edit) {
        event.preventDefault();
        event.stopPropagation();
        const root = edit.closest("[data-genesys-sheet-tabs]");
        const actor = actorForRoot(root);
        const action = customActions(actor).find((entry) => entry.id === edit.dataset.customActionEdit);
        if (root && action)
            openActionEditor(root, action);
        return;
    }
    const remove = event.target?.closest?.("[data-custom-action-delete]");
    if (remove) {
        event.preventDefault();
        event.stopPropagation();
        const root = remove.closest("[data-genesys-sheet-tabs]");
        if (!root)
            return;
        try {
            await deleteCustomAction(root, String(remove.dataset.customActionDelete ?? ""));
        }
        catch (error) {
            ui?.notifications?.warn?.(String(error?.message ?? error));
        }
        return;
    }
    const cancel = event.target?.closest?.("[data-custom-action-cancel]");
    if (cancel) {
        event.preventDefault();
        cancel.closest("dialog")?.close?.();
    }
});

document.addEventListener("submit", async (event) => {
    const form = event.target?.closest?.(".genesys-custom-action-form");
    if (!form)
        return;
    event.preventDefault();
    event.stopPropagation();
    const root = form.closest("[data-genesys-sheet-tabs]");
    if (!root)
        return;
    try {
        await saveEditor(root, form);
    }
    catch (error) {
        ui?.notifications?.warn?.(String(error?.message ?? error));
    }
});

const observer = new MutationObserver(() => initializeActionsTabs());
Hooks.once("ready", () => {
    initializeActionsTabs();
    observer.observe(document.body, { childList: true, subtree: true });
    console.log("genesys-vtt | 0.0.1756 Actions layout ready");
});
import { GenesysUiObserver as MutationObserver } from "./ui-mount-coordinator-v1812.js";

Hooks.once('ready',async()=>{
 if(!game.user?.isGM||game.users?.activeGM?.id!==game.user.id)return;
 try{if(!game.settings.get(SYSTEM_ID,'defaultActionsWithHeroicInstalled')){await installDefaultActions({heroicOnly:game.settings.get(SYSTEM_ID,'defaultActionsInstalled')});await game.settings.set(SYSTEM_ID,'defaultActionsInstalled',true);await game.settings.set(SYSTEM_ID,'defaultActionsWithHeroicInstalled',true);}}catch(error){ui.notifications.warn(`Default Actions: ${error.message}. Retry from Action Library.`);}
});
Hooks.once('init',()=>{for(const key of ['defaultActionsInstalled','defaultActionsWithHeroicInstalled'])game.settings.register(SYSTEM_ID,key,{scope:'world',config:false,type:Boolean,default:false});});

export {customActions};
