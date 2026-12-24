import { documentClass } from "./m1-platform.js";

const SYSTEM_ID = "genesys-vtt";
export const PC_FOLDER_PLACEMENT = "pcFolderPlacement2052";
const pendingActors = new Map();
let folderCreation = null;

const activeGM = () => game.user?.isGM && game.users?.activeGM?.id === game.user.id;

export function findPCFolder() {
    return Array.from(game.folders?.contents ?? game.folders ?? []).find(folder => folder.type === "Actor" && folder.name === "PC" && !folder.folder) ?? null;
}

function eligible(actor) {
    const draft = actor?.getFlag?.(SYSTEM_ID, "characterCreationDraft");
    return Boolean(actor?.id && game.actors?.get?.(actor.id) === actor && actor.type === "character" && actor.system?.role === "pc"
        && draft?.status === "complete" && draft?.wizard?.version === 1 && actor.getFlag(SYSTEM_ID, PC_FOLDER_PLACEMENT) === "pending");
}

async function ensurePCFolder() {
    const existing = findPCFolder();
    if (existing) return existing;
    if (!activeGM()) return null;
    if (!folderCreation) {
        folderCreation = Promise.resolve().then(async () => {
            if (!activeGM()) return null;
            return findPCFolder() ?? await documentClass("Folder").create({ name: "PC", type: "Actor", folder: null, sorting: "a" });
        }).finally(() => { folderCreation = null; });
    }
    return folderCreation;
}

export function placeFinishedPC(actor) {
    if (!eligible(actor)) return Promise.resolve(false);
    // When a GM is connected, only the elected active GM handles placement. A
    // player with an existing visible folder may organize their own actor while
    // no GM is connected; never grant a player folder-creation privileges.
    if (!activeGM() && (game.users?.activeGM || !actor.isOwner)) return Promise.resolve(false);
    if (pendingActors.has(actor.id)) return pendingActors.get(actor.id);
    const work = Promise.resolve().then(async () => {
        const folder = await ensurePCFolder();
        if (!folder?.id || !eligible(actor)) return false;
        if (!activeGM() && (game.users?.activeGM || !actor.isOwner)) return false;
        await actor.update({ folder: folder.id, [`flags.${SYSTEM_ID}.${PC_FOLDER_PLACEMENT}`]: "done" });
        return true;
    }).finally(() => pendingActors.delete(actor.id));
    pendingActors.set(actor.id, work);
    return work;
}

function deferPlacement(actor) {
    if (!activeGM() || !eligible(actor)) return;
    void placeFinishedPC(actor).catch(error => console.warn(`${SYSTEM_ID} | PC folder placement pending`, error));
}

function resumePendingPlacement() {
    if (!activeGM()) return;
    for (const actor of game.actors?.contents ?? []) deferPlacement(actor);
}

// Foundry's authenticated Actor update is the handoff; no custom privileged
// player socket command. This also covers a player finishing with no GM online.
Hooks.on("updateActor", (actor, changes) => {
    const marker = changes?.flags?.[SYSTEM_ID]?.[PC_FOLDER_PLACEMENT] ?? changes?.[`flags.${SYSTEM_ID}.${PC_FOLDER_PLACEMENT}`];
    if (marker === "pending") deferPlacement(actor);
});
Hooks.once("ready", resumePendingPlacement);
Hooks.on("userConnected", resumePendingPlacement);
