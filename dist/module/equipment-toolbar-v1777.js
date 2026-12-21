const SYSTEM_ID = "genesys-vtt";
const TOOLBAR_SELECTOR = "[data-genesys-equipment-toolbar]";
const CUSTOM_TYPES = Object.freeze([
    ["weapon", "Custom Weapon"],
    ["armor", "Custom Armor"],
    ["gear", "Custom Gear"],
    ["attachment", "Custom Attachment"],
    ["implement", "Magic Implement"]
]);

function equipmentPanel(root) {
    return root?.querySelector?.("[data-genesys-tab-panel='equipment'] .genesys-inventory-panel") ?? null;
}

function sourceCreatebar(panel) {
    return panel?.querySelector?.(":scope > .genesys-item-createbar") ?? panel?.querySelector?.(".genesys-item-createbar") ?? null;
}

function sourceCreateButton(panel, type) {
    return sourceCreatebar(panel)?.querySelector?.(`[data-action='createItem'][data-item-type='${type}']`) ?? null;
}

function buildCustomMenu() {
    const details = document.createElement("details");
    details.className = "genesys-equipment-create-custom";
    details.dataset.equipmentCreateCustom = "true";

    const summary = document.createElement("summary");
    summary.innerHTML = '<i class="fa-solid fa-plus" aria-hidden="true"></i><span>Create Custom</span><i class="fa-solid fa-chevron-down genesys-equipment-create-chevron" aria-hidden="true"></i>';

    const menu = document.createElement("div");
    menu.className = "genesys-equipment-create-menu";
    for (const [type, label] of CUSTOM_TYPES) {
        const button = document.createElement("button");
        button.type = "button";
        button.dataset.equipmentCustomType = type;
        button.textContent = label;
        menu.append(button);
    }

    details.append(summary, menu);
    return details;
}

function ensureToolbar(root) {
    const panel = equipmentPanel(root);
    if (!panel) return;
    const load=panel.querySelector('.load38');
    if(load&&!load.dataset.bound){
        load.dataset.bound='1';
        const bar=load.querySelector('.load38bar'), info=load.querySelector('.load38info');
        let timer;
        const show=(open,pinned=false)=>{
            clearTimeout(timer);
            info.hidden=!open;
            load.classList.toggle('pinned',pinned);
            bar.setAttribute('aria-expanded',String(open));
        };
        load.onpointerenter=e=>{
            if(e.pointerType==='mouse'&&info.hidden)timer=setTimeout(()=>show(true),250);
        };
        load.onpointerleave=()=>{clearTimeout(timer);if(!load.classList.contains('pinned')&&!info.matches(':focus'))show(false)};
        bar.onclick=()=>{const pin=!load.classList.contains('pinned');show(pin,pin)};
        load.onkeydown=e=>{if(e.key==='Escape'&&!info.hidden){e.stopPropagation();bar.focus();show(false)}};
        info.onblur=()=>{if(!load.matches(':hover')&&!load.classList.contains('pinned'))show(false)};
    }
    const banner = panel.querySelector(":scope > .genesys-panel-banner") ?? panel.querySelector(".genesys-panel-banner");
    const createbar = sourceCreatebar(panel);
    if (!banner || !createbar) return;

    const search=panel.querySelector('[data-find29]'),toggle=panel.querySelector('[data-equipped29]');
    if(search&&toggle&&!panel.dataset.filters29){
        panel.dataset.filters29='1';
        const prev=new Map();
        function filter(){
            const text=search.value.toLowerCase().trim(),only=toggle.getAttribute('aria-pressed')==='true';
            let count=0;
            for(const group of panel.querySelectorAll('details.genesys-item-group')){
                let matches=0;
                for(const row of group.querySelectorAll('.genesys-item-row')){
                    const equipped=row.querySelector('input[type=checkbox]')?.checked||!!row.querySelector('[data-ready-item][title=Natural]');
                    const visible=(!only||equipped)&&(!text||row.textContent.toLowerCase().includes(text));
                    row.hidden=!visible;
                    if(visible)matches++;
                }
                group.hidden=!matches;count+=matches;
                if(text||only){
                    if(!prev.has(group))prev.set(group,group.open);
                    group.open=!!matches;
                }else if(prev.has(group)){group.open=prev.get(group);prev.delete(group)}
            }
            panel.querySelector('.empty29').hidden=!!count;
        }
        search.oninput=filter;
        toggle.onclick=()=>{toggle.setAttribute('aria-pressed',String(toggle.getAttribute('aria-pressed')!=='true'));filter()};
        panel.addEventListener('change',e=>{if(e.target.type==='checkbox')filter()});
        panel.addEventListener('click',e=>{
            if(e.target.closest('[data-action=rollCombatWeapon]')&&!panel.querySelector('[data-combat-target]')?.value){
                e.stopPropagation();e.preventDefault();
                panel.querySelector('.attack29').open=true;panel.querySelector('[data-combat-target]')?.focus();
            }
        },true);
        requestAnimationFrame(filter);
    }
    createbar.classList.add("genesys-equipment-createbar-source-v1777");

    let toolbar = banner.querySelector(TOOLBAR_SELECTOR);
    if (!toolbar) {
        toolbar = document.createElement("div");
        toolbar.className = "genesys-equipment-toolbar-v1777";
        toolbar.dataset.genesysEquipmentToolbar = "true";
        toolbar.append(buildCustomMenu());
        banner.append(toolbar);
    }

    const library = panel.querySelector("[data-open-equipment-library]");
    if (library && library.parentElement !== toolbar) {
        library.classList.add("genesys-equipment-library-top-button");
        toolbar.prepend(library);
    }

    const customMenu = toolbar.querySelector("[data-equipment-create-custom]");
    if (customMenu) {
        for (const [type] of CUSTOM_TYPES) {
            const menuButton = customMenu.querySelector(`[data-equipment-custom-type='${type}']`);
            if (!menuButton) continue;
            menuButton.disabled = !sourceCreateButton(panel, type);
        }
    }
}

function initializeEquipmentToolbars() {
    for (const root of document.querySelectorAll("[data-genesys-sheet-tabs]")) ensureToolbar(root);
}

function relayCustomCreate(button) {
    const type = String(button?.dataset?.equipmentCustomType ?? "");
    if (!type) return;
    const root = button.closest("[data-genesys-sheet-tabs]");
    const panel = equipmentPanel(root);
    const source = sourceCreateButton(panel, type);
    if (!source) {
        ui?.notifications?.warn?.(`Custom ${type} creation is not available on this sheet.`);
        return;
    }
    button.closest("details")?.removeAttribute("open");
    source.click();
}

document.addEventListener("click", (event) => {
    const custom = event.target?.closest?.("[data-equipment-custom-type]");
    if (custom) {
        event.preventDefault();
        event.stopPropagation();
        relayCustomCreate(custom);
        return;
    }

    if (!event.target?.closest?.("[data-equipment-create-custom]")) {
        for (const details of document.querySelectorAll("[data-equipment-create-custom][open]")) details.removeAttribute("open");
    }
});

Hooks.once("ready", () => {
    initializeEquipmentToolbars();
    const observer = new MutationObserver(() => initializeEquipmentToolbars());
    observer.observe(document.body, { childList: true, subtree: true });
    console.log(`${SYSTEM_ID} | 0.0.1777 Equipment toolbar polish ready`);
});
import { GenesysUiObserver as MutationObserver } from "./ui-mount-coordinator-v1812.js";
