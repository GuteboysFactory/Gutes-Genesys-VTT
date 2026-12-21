function createPanelBanner(title, subtitle = "") {
    const banner = document.createElement("div");
    banner.className = "genesys-panel-banner genesys-biography-banner";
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
    return banner;
}

function findField(panel, name) {
    return panel?.querySelector?.(`[name="${name}"]`)?.closest?.("label") ?? null;
}

function actorForRoot(root) {
    const actorId = String(root?.dataset?.actorId ?? "");
    if (actorId && game?.actors?.get?.(actorId))
        return game.actors.get(actorId);
    const name = String(root?.dataset?.actorName ?? "");
    const actor = Array.from(game?.actors ?? []).find((entry) => entry?.name === name && (entry?.isOwner || game?.user?.isGM))
        ?? Array.from(canvas?.tokens?.placeables ?? []).map((token) => token?.actor).find((entry) => entry?.name === name && (entry?.isOwner || game?.user?.isGM))
        ?? null;
    if (actor && root)
        root.dataset.actorId = String(actor.id ?? "");
    return actor;
}

function makeMotivationRow(label, name, value, editable) {
    const row = document.createElement("label");
    row.className = "genesys-v1752-motivation-row";
    const title = document.createElement("span");
    title.textContent = label;
    const input = document.createElement("textarea");
    input.rows = 1;
    input.name = name;
    input.value = String(value ?? "");
    input.placeholder = {"strength": "What personal quality helps you overcome a challenge?", "flaw": "What habit or weakness gets you into trouble?", "desire": "What do you want more than anything, and why?", "fear": "What are you most afraid of losing or facing?", "notes": "Where did you come from? Describe a turning point or someone who matters to you."}[label.toLowerCase()] ?? label;
    input.disabled = !editable;
    row.append(title, input);
    return row;
}

function buildHeroicMotivation(actor) {
    const wrapper = document.createElement("section");
    wrapper.className = "genesys-character-story-integration genesys-v1752-story-integration";
    wrapper.dataset.characterStoryIntegration = "true";

    const stack = document.createElement("div");
    stack.className = "genesys-v1752-story-stack";

    const heroicPanel = document.createElement("section");
    heroicPanel.className = "genesys-fantasy-panel genesys-ornate-panel genesys-v1752-heroic-panel";
    heroicPanel.append(createPanelBanner("Heroic Ability", "Character heroic progression."));
    const heroic = actor?.system?.heroicAbility ?? {};
    if (heroic.selected || heroic.name || heroic.primaryEffectId) {
        const name = document.createElement("div");
        name.className = "genesys-v1752-heroic-name";
        const strong = document.createElement("strong");
        strong.textContent = String(heroic.name || heroic.primaryEffectLabel || heroic.primaryEffectId || "Heroic Ability");
        const effect = document.createElement("span");
        effect.textContent = String(heroic.primaryEffectLabel || heroic.primaryEffectId || "");
        name.append(strong, effect);

        const stats = document.createElement("div");
        stats.className = "genesys-v1752-heroic-stats";
        const entries = [
            ["Power", heroic.powerLevel || "base"],
            ["Activation", heroic.activation || "incidental"],
            ["Story Cost", `${Number(heroic.storyPointCost ?? 0) || 0} SP`],
            ["Uses", Number(heroic.usesThisSession ?? 0) || 0]
        ];
        for (const [label, value] of entries) {
            const cell = document.createElement("div");
            const small = document.createElement("span");
            small.textContent = label;
            const valueNode = document.createElement("strong");
            valueNode.textContent = String(value);
            cell.append(small, valueNode);
            stats.append(cell);
        }
        heroicPanel.append(name, stats);
    }
    else {
        const empty = document.createElement("p");
        empty.className = "genesys-empty-row";
        empty.textContent = "No Heroic Ability selected.";
        heroicPanel.append(empty);
    }

    const motivationPanel = document.createElement("section");
    motivationPanel.className = "genesys-fantasy-panel genesys-ornate-panel genesys-v1752-motivation-panel";
    motivationPanel.append(createPanelBanner("Motivation"));
    const list = document.createElement("div");
    list.className = "genesys-v1752-motivation-list";
    const motivation = actor?.system?.motivations ?? {};
    const editable = Boolean(actor?.isOwner || game?.user?.isGM);
    list.append(
        makeMotivationRow("Strength", "system.motivations.strength", motivation.strength, editable),
        makeMotivationRow("Flaw", "system.motivations.flaw", motivation.flaw, editable),
        makeMotivationRow("Desire", "system.motivations.desire", motivation.desire, editable),
        makeMotivationRow("Fear", "system.motivations.fear", motivation.fear, editable)
    );
    motivationPanel.append(list);

    stack.append(motivationPanel);
    wrapper.append(stack);
    return wrapper;
}

function parseCriticalCount(panel) {
    const text = panel?.querySelector?.(".genesys-critical-quick")?.textContent ?? "";
    const match = text.match(/Critical Injuries\s*·\s*(\d+)/i);
    return Math.max(0, Number(match?.[1] ?? 0) || 0);
}

function makeStatusDetails({ className, iconClass, label, count, body }) {
    const details = document.createElement("details");
    details.className = `genesys-biography-status-details ${className}`;
    const summary = document.createElement("summary");
    summary.className = "genesys-biography-status-summary";
    const icon = document.createElement("i");
    icon.className = iconClass;
    icon.setAttribute("aria-hidden", "true");
    const title = document.createElement("span");
    title.className = "genesys-biography-status-label";
    title.textContent = label;
    const badge = document.createElement("span");
    badge.className = `genesys-biography-status-badge${count > 0 ? " active" : ""}`;
    badge.textContent = String(count);
    badge.title = `${count} ${label.toLowerCase()}`;
    const chevron = document.createElement("i");
    chevron.className = "fa-solid fa-chevron-down genesys-biography-status-chevron";
    chevron.setAttribute("aria-hidden", "true");
    summary.append(icon, title, badge, chevron);
    const popover = document.createElement("div");
    popover.className = "genesys-biography-status-popover";
    if (body)
        popover.append(body);
    details.append(summary, popover);
    return details;
}

function buildConditionsDropdown(conditionsPanel) {
    const body = document.createElement("div");
    body.className = "genesys-biography-condition-dropdown";
    const activeRows = Array.from(conditionsPanel?.querySelectorAll?.(".genesys-condition-active") ?? []);
    if (activeRows.length) {
        const heading = document.createElement("strong");
        heading.className = "genesys-biography-dropdown-heading";
        heading.textContent = "Active Conditions";
        body.append(heading);
        for (const row of activeRows){
            const entry=document.createElement('div');
            entry.className='condition43';
            const remove=document.createElement('button');
            remove.type='button';remove.dataset.action='removeCondition';remove.dataset.conditionStateId=row.dataset.state43;
            remove.textContent='Remove';
            entry.append(row,remove);body.append(entry);
        }
    }
    else {
        const empty = document.createElement("p");
        empty.className = "genesys-empty-row";
        empty.textContent = "No active conditions.";
        body.append(empty);
    }
    const quickGrid = conditionsPanel?.querySelector?.(".genesys-condition-quick-grid");
    if (quickGrid) {
        const addHeading = document.createElement("strong");
        addHeading.className = "genesys-biography-dropdown-heading";
        addHeading.textContent = "Add Condition";
        body.append(addHeading, quickGrid);
    }
    const hints={prone:'Stand up with a maneuver.',immobilized:'No maneuvers.',staggered:'No actions.',disoriented:'Add a Setback to checks.',fear:'Check the fear effect with your GM.'};
    for(const el of body.querySelectorAll('[data-condition-id],.genesys-condition-active')){
        const key=el.dataset.conditionId||el.textContent.split('·')[0].replace('●','').trim().toLowerCase();
        if(hints[key])el.title=hints[key];
    }
    return { body, count: activeRows.length };
}

function buildCriticalDropdown(conditionsPanel) {
    const count = parseCriticalCount(conditionsPanel);
    const body = document.createElement("div");
    body.className = "genesys-biography-critical-dropdown";
    const summary = document.createElement("p");
    summary.className = "genesys-biography-critical-summary";
    summary.textContent = count > 0 ? `${count} unresolved Critical ${count === 1 ? "Injury" : "Injuries"}.` : "No unresolved Critical Injuries.";
    body.append(summary);
    const sheet=conditionsPanel?.closest('[data-genesys-sheet-tabs]');
    for(const entry of sheet?.querySelectorAll('.genesys-critical-list [data-critical-id]')??[]){
        const detail=document.createElement('details'),head=document.createElement('summary');
        detail.className='injury43';
        detail.dataset.criticalId=entry.dataset.criticalId;
        head.textContent=entry.querySelector('strong')?.textContent+' '+(entry.querySelector('span')?.textContent??'');
        detail.append(head);
        for(const row of entry.querySelectorAll('small,button[data-action]'))detail.append(row.cloneNode(true));
        body.append(detail);
    }
    const panel=sheet?.querySelector('.genesys-critical-panel');
    const burn=panel?.querySelector('.burn47');if(burn)body.prepend(burn.cloneNode(true));
    const mod=panel?.querySelector('.genesys-sheet-chip');
    if(mod)body.prepend(mod.cloneNode(true));
    const controls=panel?.querySelector('.genesys-v15-advanced');
    if(game.user.isGM&&controls){const copy=controls.cloneNode(true);copy.className='manual44';body.append(copy)}
    return { body, count };
}

function buildInitiativeStatus(initiativePanel) {
    const status = document.createElement("div");
    status.className = "genesys-biography-initiative-status";
    const icon = document.createElement("i");
    icon.className = "fa-solid fa-bolt";
    icon.setAttribute("aria-hidden", "true");
    const label = document.createElement("span");
    label.className = "genesys-biography-status-label";
    label.textContent = "Initiative";
    const skillSelect = initiativePanel?.querySelector?.("[data-initiative-skill]");
    if (skillSelect) {
        skillSelect.closest("label")?.replaceWith(skillSelect);
        skillSelect.classList.add("genesys-biography-initiative-select");
    }
    initiativePanel?.querySelector?.("[data-initiative-side]")?.closest?.("label")?.remove();
    const rollButton = initiativePanel?.querySelector?.("[data-action='rollInitiative']");
    if (rollButton) {
        rollButton.textContent = "Roll Initiative";
        rollButton.classList.add("genesys-biography-initiative-roll");
    }
    const controls = document.createElement("div");
    controls.className = "genesys-biography-initiative-controls";
    if (skillSelect)
        controls.append(skillSelect);
    if (rollButton)
        controls.append(rollButton);
    status.append(icon, label, controls);
    if(!game.user?.isGM){
        skillSelect?.remove();
        if (rollButton) {
            rollButton.textContent = "Join";
            rollButton.dataset.action = "joinPopcorn";
            rollButton.style.gridColumn = "1 / -1";
        } else {
            const info = document.createElement("small");
            info.style.gridColumn = "1 / -1";
            info.textContent = initiativePanel?.querySelector("p strong")?.textContent || "No active encounter";
            controls.append(info);
        }
    }
    if (game?.user?.isGM) {
        const gmDetails = document.createElement("details");
        gmDetails.className = "genesys-biography-gm-initiative";
        const gmSummary = document.createElement("summary");
        gmSummary.title = "GM Encounter Controls";
        gmSummary.innerHTML = '<i class="fa-solid fa-gear" aria-hidden="true"></i>';
        const gmMenu = document.createElement("div");
        gmMenu.className = "genesys-biography-gm-menu";
        for (const selector of ["[data-action='startInitiative']", "[data-action='openEncounterTracker']", "[data-action='resetInitiative']"]) {
            for (const button of initiativePanel?.querySelectorAll?.(selector) ?? []) {
                button.classList.add("genesys-gm-initiative-action");
                gmMenu.append(button);
            }
        }
        gmDetails.append(gmSummary, gmMenu);
        status.append(gmDetails);
    }
    return status;
}

function buildBiographyStatusBar(conditionsPanel, initiativePanel) {
    const bar = document.createElement("div");
    bar.className = "genesys-biography-statusbar";
    const conditions = buildConditionsDropdown(conditionsPanel);
    const criticals = buildCriticalDropdown(conditionsPanel);
    bar.append(
        makeStatusDetails({ className: "genesys-biography-conditions-status", iconClass: "fa-solid fa-circle-exclamation", label: "Conditions", count: conditions.count, body: conditions.body }),
        makeStatusDetails({ className: "genesys-biography-criticals-status", iconClass: "fa-solid fa-heart-crack", label: "Criticals", count: criticals.count, body: criticals.body }),
        buildInitiativeStatus(initiativePanel)
    );
    return bar;
}

function buildBiographyLayout(root) {
    // Tome can mount after the first render. Reparent its controls, preserving all listeners.
    const host = root?.closest(".window-content");
    const storage = host?.querySelector(":scope > [data-at-sheet-storage]");
    const equipment = root?.querySelector("[data-genesys-tab-panel='equipment']");
    if (storage && equipment && !equipment.querySelector("[data-at-sheet-storage]")) equipment.prepend(storage);
    if (!root || root.dataset.genesysBiographyLayout === "true")
        return;
    const summaryPanel = root.querySelector("[data-genesys-tab-panel='summary']");
    const notesPanel = root.querySelector("[data-genesys-tab-panel='notes']");
    if (!summaryPanel || !notesPanel)
        return;
    const actor = actorForRoot(root);
    const summaryTab = root.querySelector("[data-genesys-tab='summary']");
    if (summaryTab)
        summaryTab.textContent = "Biography";
    const notesTab = root.querySelector("[data-genesys-tab='notes']");
    if (notesTab)
        notesTab.textContent = "Configure";
    root.querySelector(".genesys-character-quote")?.remove();

    const conditionsPanel = summaryPanel.querySelector(".genesys-summary-effects");
    const initiativePanel = summaryPanel.querySelector(".genesys-summary-encounter");
    const backgroundField = findField(notesPanel, "system.profile.background");
    const notesField = findField(notesPanel, "system.profile.notes");
    const statusBar = buildBiographyStatusBar(conditionsPanel, initiativePanel);

    const storyPanel = document.createElement("section");
    storyPanel.className = "genesys-fantasy-panel genesys-ornate-panel genesys-biography-story";
    storyPanel.append(createPanelBanner("Biography & Backstory"));
    const storyFields = document.createElement("div");
    storyFields.className = "genesys-biography-fields";
    if (backgroundField) {
        backgroundField.classList.add("genesys-biography-field", "genesys-biography-background");
        storyFields.append(backgroundField);
    }
    if (notesField) {
        notesField.classList.add("genesys-biography-field", "genesys-biography-notes");
        storyFields.append(notesField);
    }
    if (!backgroundField && !notesField) {
        const empty = document.createElement("p");
        empty.className = "genesys-empty-row";
        empty.textContent = "Biography fields are unavailable for this actor.";
        storyFields.append(empty);
    }
    storyPanel.append(storyFields);

    const layout = document.createElement("div");
    layout.className = "genesys-biography-layout genesys-biography-layout-wide";
    root.prepend(statusBar);
    if (actor)
        layout.append(buildHeroicMotivation(actor));
    layout.append(storyPanel);
    summaryPanel.replaceChildren(layout);
    root.dataset.genesysBiographyLayout = "true";
}

function initializeBiographyLayouts() {
    for (const root of document.querySelectorAll("[data-genesys-sheet-tabs]"))
        buildBiographyLayout(root);
}

const observer = new MutationObserver(() => initializeBiographyLayouts());
Hooks.once("ready", () => {
    initializeBiographyLayouts();
    observer.observe(document.body, { childList: true, subtree: true });
});
import { GenesysUiObserver as MutationObserver } from "./ui-mount-coordinator-v1812.js";
