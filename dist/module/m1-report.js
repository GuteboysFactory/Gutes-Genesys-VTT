import { inspectRuntime } from "./compat.js";
import { documentClass, uuidResolver, uploadPicker } from "./m1-platform.js";

export function reportM1() {
    const runtime = inspectRuntime();
    const target = ["13.351", "14.371"].includes(runtime.foundryVersion);
    const tome = game.modules?.get("adventurers-tome");
    const checks = {
        ...runtime.requiredApis,
        manifestVersion: game.system?.version === runtime.systemVersion,
        systemReady: game.genesysVtt?.version === runtime.systemVersion,
        actorModel: !!globalThis.CONFIG?.Actor?.dataModels?.character,
        dice: typeof game.genesysVtt?.dice?.roll === "function",
        dialog: typeof foundry.applications?.api?.DialogV2?.wait === "function",
        uuid: typeof uuidResolver() === "function",
        fileUpload: !!uploadPicker()
    };
    for (const name of ["Actor","Item","Folder","JournalEntry","ChatMessage"]) {
        checks[name+".create"] = typeof documentClass(name)?.create === "function";
    }
    const missing = Object.keys(checks).filter(key => !checks[key]);
    const lines = [
        "Genesys VTT   /   M2 Local",
        "Foundry " + runtime.foundryVersion + (target ? "  ·  målversion" : "  ·  utanför testmålen"),
        "Manifest " + game.system?.version + "  ·  Kod " + runtime.systemVersion,
        "Klient " + (game.user?.isGM ? "GM" : "spelare"),
        "Tome " + (!tome ? "saknas" : (tome.active ? "aktiv " : "avstängd ") + tome.version),
        "Kontroller " + (Object.keys(checks).length - missing.length) + "/" + Object.keys(checks).length,
        missing.length ? "Kontrollera " + missing.join(", ") : "Alla kontroller uppfyllda",
        "Speltest och layout bedöms separat.",
        "", ...Object.entries(checks).map(([k,v]) => (v ? "OK     " : "OBS    ")+k)
    ];
    return { target, checks, missing, summary: lines.join("\n") };
}
Hooks.once("init", () => {
    const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;
    class M1Report extends HandlebarsApplicationMixin(ApplicationV2) {
        static DEFAULT_OPTIONS = {id:"genesys-m1-report", window:{title:"Genesys VTT · M1"}, position:{width:520}};
        static PARTS = {main:{template:"systems/genesys-vtt/templates/m1-report.hbs"}};
        async _prepareContext() { return reportM1(); }
    }
    game.settings.registerMenu("genesys-vtt","m1Report", {
        name:"M1 · Kompatibilitet", label:"Öppna M1-rapport", icon:"fa-solid fa-clipboard-check",
        hint:"Kontrollerar den här klienten utan att ändra speldata.", type:M1Report, restricted:false
    });
});
