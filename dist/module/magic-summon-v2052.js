// Native Conjure creature fulfillment. GM selects an existing creature template; world Actor is never modified.
// This is distinct from campaign-specific, manually controlled summon procedures.
import {protectedActor50} from './protected50.js';
import {hasMagicEffect} from './magic-target-plan-v2052.js';
const SID='genesys-vtt',FLAG='magicSummon2052';
const ref=a=>a?.uuid??a?.id;
const tokens=s=>Array.from(s?.tokens?.contents??s?.tokens?.values?.()??[]);
const tag=t=>t?.getFlag?.(SID,FLAG)??t?.flags?.[SID]?.[FLAG];
export function legalSummonTemplate(actor,prepared){
 if(!actor||protectedActor50(actor)||actor.isToken||!['npc','monster','minion','rival'].includes(actor.type))return false;
 const role=actor.system?.role,silhouette=Number(actor.system?.silhouette??1);
 return Number.isFinite(silhouette)&&silhouette>=0&&((role==='minion'&&silhouette<=1)||(role==='rival'&&((hasMagicEffect(prepared,'grand-summon')&&silhouette<=3)||(hasMagicEffect(prepared,'medium-summon')&&silhouette<=1))));
}
export function prepareSummon(caster,prepared,input={},scene=globalThis.canvas?.scene){
 if(!input.summonTemplateId)return null;
 if(prepared.action.id!=='conjure'||!game.user?.isGM)throw Error('Creature placement is a GM Conjure option.');
 const template=game.actors?.get?.(input.summonTemplateId);
 if(!legalSummonTemplate(template,prepared))throw Error('Select a creature within the spell’s summon size and role limits.');
 const origin=tokens(scene).find(t=>ref(t.actor)===ref(caster));
 if(!scene||!origin||!template.getTokenDocument||!scene.createEmbeddedDocuments)throw Error('Place the caster on the current scene to create a summon, or resolve Conjure narratively.');
 return {scene,template,origin};
}
export async function spawnConjuredCreature(caster,record,plan){
 const {scene,template,origin}=plan;
 const marker={castId:record.id,casterRef:ref(caster),templateId:template.id};
 const existing=tokens(scene).find(t=>tag(t)?.castId===record.id&&tag(t)?.casterRef===ref(caster));
 if(existing)return {sceneId:scene.id,tokenId:existing.id,templateId:template.id};
 const draft=await template.getTokenDocument({actorLink:false,x:origin.x,y:origin.y,hidden:false,flags:{[SID]:{[FLAG]:marker}}},{parent:scene});
 const data=draft.toObject();delete data._id;data.actorLink=false;data.flags={...data.flags,[SID]:{...data.flags?.[SID],[FLAG]:marker}};
 const [token]=await scene.createEmbeddedDocuments('Token',[data]);
 if(!token||token.actorLink||!token.actor?.isToken||tag(token)?.castId!==record.id){
  if(token&&tag(token)?.castId===record.id)await scene.deleteEmbeddedDocuments('Token',[token.id]);
  throw Error('Could not create an isolated summoned creature.');
 }
 try{
  const patch={'system.wounds.value':0,'system.strain.value':0,'system.conditions':[],'system.criticalInjuries':[],[`flags.${SID}.activeMagicEffectsV1800`]:[]};
  if(template.system.role==='minion'){patch['system.minionGroup.members']=1;patch['system.minionGroup.casualties']=0;}
  await token.actor.update(patch);
 }catch(error){await scene.deleteEmbeddedDocuments('Token',[token.id]);throw error;}
 return {sceneId:scene.id,tokenId:token.id,templateId:template.id,ally:record.effects.some(e=>e.id==='summon-ally')};
}
// Never delete an Actor or unrelated token; only match the exact generated token + marker.
export async function retireConjuredCreature(caster,record){
 const binding=record.summon;if(!binding)return false;
 const scene=game.scenes?.get?.(binding.sceneId)??(globalThis.canvas?.scene?.id===binding.sceneId?canvas.scene:null);
 const token=scene?.tokens?.get?.(binding.tokenId)??tokens(scene).find(t=>t.id===binding.tokenId);
 const saved=tag(token);
 if(!token||token.actorLink||saved?.castId!==record.id||saved?.casterRef!==ref(caster)||saved?.templateId!==binding.templateId)return false;
 if(!game.user?.isGM)throw Error('GM must remove the summoned creature.');
 await scene.deleteEmbeddedDocuments('Token',[token.id]);return true;
}
export async function retireRemovedSummons(actor,before,next){
 const remain=new Set(next.map(e=>e.id));
 for(const row of before)if(row.summon&&!remain.has(row.id))await retireConjuredCreature(actor,row);
}
