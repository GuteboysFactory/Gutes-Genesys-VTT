const system = "genesys-vtt";
const setting = "characterSheetTheme";
function applyTheme(value) {
  document.documentElement.dataset.genesysActorTheme = ["parchment","dusk"].includes(value)?value:"royal";
}
Hooks.once("init", () => {
  const sv = game.i18n?.lang?.startsWith("sv");
  game.settings.register(system, setting, {
    name: sv ? "Karaktärsbladets tema" : "Character Sheet Theme",
    hint: sv ? "Gäller dina PC- och NPC-blad på denna enhet." : "Applies to PC and NPC sheets on this client.",
    scope: "client", config: true, type: String, default: "royal",
    choices: sv ? {royal:"Royal Fantasy",parchment:"Classic Parchment",dusk:"Dusk · Mörkt trä"} : {royal:"Royal Fantasy",parchment:"Classic Parchment",dusk:"Dusk · Dark Walnut"},
    onChange: applyTheme
  });
  applyTheme(game.settings.get(system, setting));
});
