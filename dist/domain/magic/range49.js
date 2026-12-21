// An explicit, GM/player-declared range band, not token-distance measurement.
const bands=['short','medium','long','extreme'];
export function validateAttackRange(prepared,range){
 if(prepared?.action?.id!=='attack')return;
 const selected=prepared.selected??[];
 if(range==='engaged'){
  if(!selected.some(e=>e.effect.id==='close-combat'))throw Error('Engaged magic attacks require Close Combat.');
  return;
 }
 const index=bands.indexOf(range);
 if(index<0)throw Error('Choose a valid magic attack range.');
 const extension=selected.find(e=>e.effect.id==='range')?.count??0;
 if(index>extension)throw Error('Add Range effects to reach '+range+' range.');
}
