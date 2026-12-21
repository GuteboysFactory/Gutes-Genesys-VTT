import {actorTypes,creationData,roleFor,flexibleType,ranks,typeLabel,actorKind,isGenesysActor} from '../domain/adversaries/actor-types.js';
export function installTypes(Base){
 const config=CONFIG.Actor;
 for(const type of actorTypes){
  config.dataModels[type]=type==='character'?Base:class extends Base{
   static defineSchema(){
    const schema=super.defineSchema();
    schema.role=new foundry.data.fields.StringField({required:true,nullable:false,initial:roleFor(type)});
    return schema;
   }
   prepareBaseData(){
    super.prepareBaseData?.();
    this.role=roleFor(type,this.role);
   }
  };
 }
 const Actor=config.documentClass??foundry.documents.Actor;
 config.documentClass=class GenesysActor extends Actor{
  static createDocuments(data=[],options={}){
   return super.createDocuments(data.map(creationData),options);
  }
 };
 game.genesysActorTypes=Object.freeze({types:actorTypes,creationData,actorKind,roleFor});
}
export function guardRole(actor,changes){
 if(!isGenesysActor(actor))return;
 const role=changes['system.role']??changes.system?.role;
 if(role===undefined)return;
 if((flexibleType(actor.type)||actor.type==='character'&&ranks.includes(actor.system?.role))?ranks.includes(role):role===roleFor(actor.type,actor.system?.role))return;
 globalThis.ui?.notifications?.warn?.('Choose the matching Actor type. NPC and Monster allow Minion, Rival or Nemesis rules.');
 return false;
}
export function markDirectory(_app,html){
 if(!game.user?.isGM)return;
 const root=html?.[0]??html;
 for(const row of root?.querySelectorAll?.('[data-document-id]')??[]){
  const a=game.actors.get(row.dataset.documentId);
  const title=row.querySelector('.entry-name,.document-name');
  if(!title||!isGenesysActor(a))continue;
  const badge=title.querySelector('.genesys-type41')??document.createElement('span');
  badge.className='genesys-type41';
  badge.textContent=typeLabel(a);
  if(!badge.parentElement)title.append(badge);
 }
}
