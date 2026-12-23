import { equippedField, nonNegativeIntegerField, notesField, provenanceField, qualitiesField } from "./item-fields.js";
const { StringField } = foundry.data.fields;
export class GenesysWeaponData extends foundry.abstract.TypeDataModel {
    static defineSchema() {
        return {
            damageType47: new StringField({initial:"core"}),
            skillId: new StringField({ required: true, nullable: false, blank: false, initial: "melee" }),
            attackMode: new StringField({ required: true, nullable: false, blank: false, initial: "auto" }),
            engagedProfile: new StringField({ required: true, nullable: false, blank: false, initial: "auto" }),
            damageCharacteristic: new StringField({ required: true, nullable: false, blank: false, initial: "auto" }),
            damage: nonNegativeIntegerField(0),
            critical: nonNegativeIntegerField(0),
            range: new StringField({ required: true, nullable: false, blank: false, initial: "engaged" }),
            minRange: new StringField({ required: true, nullable: false, blank: false, initial: "engaged", choices: ["engaged","short","medium","long","extreme"] }),
            encumbrance: nonNegativeIntegerField(0),
            hardPoints: nonNegativeIntegerField(0),
            price: nonNegativeIntegerField(0),
            rarity: nonNegativeIntegerField(0, 15),
            craftsmanshipId: new StringField({ required: true, nullable: false, initial: "" }),
            craftsmanshipSourceId: new StringField({ required: true, nullable: false, initial: "" }),
            equipped: equippedField(true),
            qualities: qualitiesField(),
            provenance: provenanceField(),
            notes: notesField()
        };
    }
}
//# sourceMappingURL=weapon.js.map
