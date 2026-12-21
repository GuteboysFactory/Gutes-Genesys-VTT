// QA.23 compatibility: approved attack stats omit initiative ranks.
// Read the importer's structured private source, review the missing initiative
// fields once, and save that narrow review through Tome's GM Vault API.
// No source profile or review is ever projected onto an Actor or Scene.
import {protectedActor50} from './protected50.js';
import {prepareStandardCheck} from '../domain/checks/index.js';
const SID='genesys-vtt',TOME='adventurers-tome',KEY='genesysInitiativeReview51';
const CHAR=['brawn','agility','intellect','cunning','willpower','presence'];
const SKILL=['melee','melee-light','melee-heavy','brawl','ranged','ranged-light','ranged-heavy','gunnery'];
const slug=v=>String(v).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const integer=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
const active=()=>game.user?.isGM===true&&game.users?.activeGM?.id===game.user.id;
const err=()=>Error('Protected initiative: unlock the GM Vault, enable QA, and approve the current starting profile in Adventures.');
export function initiativeSource51(notes,sourceUuid){
 try{
  const rows=notes.filter(n=>n.gapTrueblood?.stats&&n.gapTrueblood.actorUuid===sourceUuid);
  if(rows.length!==1)return null;
  const n=rows[0],m=n.gapTrueblood,s=m.stats,p=s.profile,r=n.gapTruebloodStatsReview;
  if(m.kind!=='reference'||s.phase!=='starting-profile'||r?.basis!==JSON.stringify(s)||typeof r.revision!=='string'||!r.revision||!['rival','nemesis'].includes(p?.role)||!CHAR.every(k=>integer(p.characteristics?.[k],1,6)))return null;
  // sourceBody is immutable import metadata, NOT the editable note.body.
  const src=JSON.parse(m.sourceBody);
  if(src.id!==m.sourceId||src.visibility!=='gm-private'||src.genesysRole!==p.role||src.silhouette!==p.silhouette||!CHAR.every(k=>src.characteristics?.[k]===p.characteristics[k])||!src.skills||Array.isArray(src.skills)||typeof src.skills!=='object')return null;
  const ranks=new Map();
  for(const [label,rank] of Object.entries(src.skills)){
   const k=slug(label);
   if(!k||ranks.has(k)||!integer(rank,0,5))return null;
   ranks.set(k,rank);
  }
  if(!SKILL.every(k=>integer(p.skills?.[k],0,5)&&p.skills[k]===(ranks.get(k)??0)))return null;
  if(!integer(src.extraActivations,0,1)||p.role==='rival'&&src.extraActivations!==0)return null;
  const ratings={cool:{characteristic:p.characteristics.presence,skillRank:ranks.get('cool')??0},vigilance:{characteristic:p.characteristics.willpower,skillRank:ranks.get('vigilance')??0}};
  const basis=JSON.stringify([sourceUuid,m.sourceId,r.revision,p.role,src.extraActivations,ratings]);
  // Never reuse an earlier initiative approval after a changed stats review or
  // changed initiative ratings, including an unlisted rank becoming trained.
  return {noteId:n.id,basis,revision:r.revision,ratings,role:p.role,extraActivations:src.extraActivations,
   label:typeof src.name==='string'?src.name:'Private NPC',approved:n[KEY]?.basis===basis,reviewedBy:n[KEY]?.reviewedBy};
 }catch{return null}
}
function context51(a,scene){
 if(!active()||!game.world?.id||!scene||globalThis.canvas?.scene!==scene||!protectedActor50(a))throw err();
 const m=game.modules?.get(TOME),api=m?.api,v=api?.privateVault;
 if(!m?.active||m.version!=='2.1.34-qa.23'||game.settings.get(SID,'pilot45')!==true||api.genesys?.hasCapability?.('privateAttackV2')!==true||v?.allowed?.()!==true||v.owner?.()!==game.world.id+'|'+game.user.id||typeof v.record!=='function'||typeof v.saveNotes!=='function')throw err();
 const base=a.isToken?a.token?.baseActor??game.actors?.get(a.token?.actorId):a;
 if(!base||game.actors?.get(base.id)!==base||base.uuid!=='Actor.'+base.id||base.getFlag?.(TOME,'gapProtectedNpc')!==true)throw err();
 if(a.isToken&&(a.token?.parent?.id!==scene.id||scene.tokens?.get(a.token.id)?.actor!==a))throw err();
 if(v.canonical?.(base)!==base)throw err();
 return {v,base,actor:a,scene,userId:game.user.id,worldId:game.world.id};
}
export function candidate51(a,scene){
 const context=context51(a,scene),record=context.v.record(context.base),profile=initiativeSource51(record?.notes??[],context.base.uuid);
 if(!profile||typeof record?.revision!=='string'||!active()||context.v.allowed()!==true)throw err();
 return {...context,...profile,approved:profile.approved&&profile.reviewedBy===context.userId,recordRevision:record.revision};
}
export function sameCandidate51(a,b){
 return !!a&&!!b&&a.actor===b.actor&&a.base===b.base&&a.scene===b.scene&&a.v===b.v&&a.userId===b.userId&&a.worldId===b.worldId&&a.noteId===b.noteId&&a.basis===b.basis;
}
export async function approveInitiative51(a,scene,candidate){
 const fresh=candidate51(a,scene);
 if(!sameCandidate51(fresh,candidate))throw Error('Private initiative values changed. Reopen the initiative prompt.');
 if(!fresh.approved){
  await fresh.v.saveNotes(fresh.base,notes=>{
   const live=initiativeSource51(notes,fresh.base.uuid);
   if(!active()||!live||live.noteId!==fresh.noteId||live.basis!==fresh.basis)throw Error('Private initiative review changed.');
   return notes.map(n=>n.id===fresh.noteId?{...n,[KEY]:{basis:fresh.basis,reviewedBy:fresh.userId}}:n);
  },{expectedRevision:fresh.recordRevision});
 }
 const after=candidate51(a,scene);
 if(!after.approved||!sameCandidate51(fresh,after))throw Error('Private initiative review was not confirmed.');
 return after;
}
export function preparedInitiative51(a,scene,skill){
 const {recordRevision,...profile}=candidate51(a,scene);
 if(!profile.approved)throw Error('Review the private initiative values by clicking the waiting participant.');
 if(!['cool','vigilance'].includes(skill))throw Error('Choose Cool or Vigilance.');
 const rating=profile.ratings[skill];
 return {profile,check:prepareStandardCheck({actor:{...rating,label:skill==='cool'?'Cool':'Vigilance'},difficulty:0})};
}
export function verifyInitiative51(profile,a,scene){
 const fresh=candidate51(a,scene);
 if(!fresh.approved||!sameCandidate51(fresh,profile))throw Error('Private initiative approval changed. Review before rolling.');
 return fresh;
}
// GM-only encounter hydration; this is presentation/role bookkeeping, not
// a grant to roll. Authoritative execution always re-reads the live Vault.
let roleCache=new WeakMap();
for(const h of ['adventurersTomePrivateNotesChanged','adventurersTomeVaultContentChanged','adventurersTomeVaultLockChanged','updateUser','deleteUser','updateWorld','updateSetting','canvasTearDown','closeGame'])Hooks.on(h,()=>{roleCache=new WeakMap()});
export function privateInitiativeRole51(a,scene){
 try{
  const c=context51(a,scene),old=roleCache.get(a);
  if(old&&old.v===c.v&&old.userId===c.userId&&old.worldId===c.worldId&&old.scene===scene)return old.role;
  const p=candidate51(a,scene),role=p.approved?{actorRole:p.role,extraActivations:p.extraActivations}:null;
  roleCache.set(a,{...c,role});return role;
 }catch{return null}
}
