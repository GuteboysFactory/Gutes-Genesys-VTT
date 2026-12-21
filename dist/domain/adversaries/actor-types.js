export const ranks=Object.freeze(['minion','rival','nemesis']);
export const actorTypes=Object.freeze(['character','npc',...ranks,'monster']);
export const isGenesysActor=a=>actorTypes.includes(a?.type);
export const flexibleType=t=>t==='npc'||t==='monster';
export function actorKind(a){
 const role=a?.system?.role;
 if(a?.type==='character'&&ranks.includes(role)){
  const category=a.flags?.['genesys-vtt']?.adversaryTemplate?.category;
  if(['Dragons','Beasts & mounts','Undead','Plants & forest beings','Elementals','Ynfernael creatures','Constructs','Fae'].includes(category))return 'monster';
  if(category==='Townsfolk')return 'npc';
  return role;
 }
 return a?.type;
}
export function roleFor(type,role){
 if(flexibleType(type))return ranks.includes(role)?role:'rival';
 if(ranks.includes(type))return type;
 return ranks.includes(role)?role:'pc';
}
export function typeLabel(a){
 const kind=actorKind(a);
 const label=t=>t==='character'?'Player Character':t==='npc'?'NPC':t[0].toUpperCase()+t.slice(1);
 if(!actorTypes.includes(kind))return '';
 return label(kind)+(flexibleType(kind)?' · '+label(roleFor(kind,a.system?.role)):'');
}
// Only prepare new documents. Never replace a live Actor or a token delta.
export function creationData(input){
 const raw=typeof input?.toObject==='function'?input.toObject():input;
 if(!raw)return input;
 const declared=raw.actorType==='pc'?'character':raw.actorType;
 const current=raw.type;
 if(current&&!actorTypes.includes(current)&&current!=='actor')return input;
 const role=raw.system?.role??raw['system.role'];
 let type=current;
 if(!type||type==='actor'||type==='character'){
  if(actorTypes.includes(declared))type=declared;
  else if(flexibleType(role))type=role;
  else if(ranks.includes(role))type=actorKind({...raw,type:'character',system:{role}});
  else if(!type||type==='actor')return input;
 }
 if(type==='character'&&!declared&&!role)return input;
 const data={...raw,type,system:{...raw.system,role:type==='character'?'pc':roleFor(type,role)}};
 delete data['system.role'];
 delete data.actorType;
 return data;
}
