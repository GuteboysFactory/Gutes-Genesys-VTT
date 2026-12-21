import {talent} from './talents26.js';
import {rollNarrativePool,resolveRolledDice} from '../domain/dice/index.js';
export function extraDice(a,id,result,roller=rollNarrativePool){
 const more={};
 if(id.startsWith('knowledge')&&result.net.triumph&&talent(a,'Flash of Insight'))more.boost=2;
 if(id==='alchemy'&&talent(a,'Potent Concoctions')){
  if(result.net.triumph)more.proficiency=1;
  if(result.net.despair)more.challenge=1;
 }
 if(!Object.keys(more).length)return result;
 const pool={...result.pool},dice=[...result.dice,...roller(more).dice];
 for(const [k,n] of Object.entries(more))pool[k]=(pool[k]||0)+n;
 return {...result,pool,dice,...resolveRolledDice(dice)}
}
