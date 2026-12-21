const SYSTEM_ID = "genesys-vtt";
export const CURRENCY_SOURCE_SETTING = "currencySource";
export const CURRENCY_NAME_SETTING = "currencyName";
export const CURRENCY_SHORT_SETTING = "currencyShort";

function text(value, fallback = "") {
    const out = String(value ?? fallback).trim();
    return out || fallback;
}

function settingValue(key, fallback = "") {
    try {
        return game.settings.get(SYSTEM_ID, key) ?? fallback;
    }
    catch {
        return fallback;
    }
}

export function registerCurrencySettings() {
    for (const [key, name] of [["goldPerPlatinum","Gold per Platinum"],["silverPerGold","Silver per Gold"],["copperPerSilver","Copper per Silver"]]) {
        game.settings.register(SYSTEM_ID,key,{name:"Exchange · "+name, type:Number, scope:"world",config:true,
            default:10,range:{min:1,max:100,step:1},requiresReload:true,
            hint:"Used for totals and Exchange. Stored coin counts stay unchanged."});
    }
    game.settings.register(SYSTEM_ID, CURRENCY_SOURCE_SETTING, {
        name: "Currency Source",
        hint: "Four coins use Silver for starting funds and listed prices. Single currency modes keep other coins in reserve.",
        scope: "world",
        config: true,
        type: String,
        choices: {
            coins: "Platinum / Gold / Silver / Copper",
            "setting-default": "Setting default (single)",
            custom: "Custom"
        },
        default: "coins", requiresReload:true
    });
    game.settings.register(SYSTEM_ID, CURRENCY_NAME_SETTING, {
        name: "Custom Currency Name",
        hint: "Used when Currency Source is Custom, for example Gold Crowns or Credits.",
        scope: "world",
        config: true,
        type: String,
        default: "Funds", requiresReload:true
    });
    game.settings.register(SYSTEM_ID, CURRENCY_SHORT_SETTING, {
        name: "Custom Currency Short",
        hint: "Optional short label or symbol, for example GC, cr, or sp.",
        scope: "world",
        config: true,
        type: String,
        default: "", requiresReload:true
    });
}

export function resolveCurrencyDisplay(settingId = "") {
    const source = text(settingValue(CURRENCY_SOURCE_SETTING, "coins"), "coins");
    if (source === "coins") return Object.freeze({source,label:"Silver",short:"S"});
    if (source === "custom") {
        return Object.freeze({
            source,
            label: text(settingValue(CURRENCY_NAME_SETTING, "Funds"), "Funds"),
            short: text(settingValue(CURRENCY_SHORT_SETTING, ""), "")
        });
    }
    const currency = game?.genesysContent?.getCurrency?.(settingId) ?? {};
    const primary = Array.isArray(currency.denominations) ? currency.denominations[0] : null;
    return Object.freeze({
        source: "setting-default",
        label: text(currency.label ?? primary?.label, "Funds"),
        short: text(primary?.abbreviation, "")
    });
}

Hooks.once("init", () => registerCurrencySettings());
Hooks.once("ready", () => {
    Object.defineProperty(game, "genesysCurrency", {
        configurable: true,
        value: Object.freeze({
            resolve: resolveCurrencyDisplay,
            settings: Object.freeze({
                source: CURRENCY_SOURCE_SETTING,
                name: CURRENCY_NAME_SETTING,
                short: CURRENCY_SHORT_SETTING
            })
        })
    });
});
