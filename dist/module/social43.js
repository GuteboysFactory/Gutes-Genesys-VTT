import {proper48} from './skill48.js';
// Only the active GM calls these routines. Resolve never trusts a client-supplied pool or outcome.
import {SOCIAL_OPPOSITION} from '../domain/social/social.js';
import {influentialValues} from '../domain/heroic/primary-effects.js';
import {prepareActorSkillCheck} from './skill-ui.js';
const SID='genesys-vtt';
const key=a=>'gv43:'+JSON.stringify([game.world.id,game.user.id,canvas.scene.id,a.uuid]);
const jobs=new Map();
export function record43(a){
 if(!a||!game.user.isGM)return;
 const k=key(a);
 if(jobs.has(k))return jobs.get(k);
 try{const j=JSON.parse(sessionStorage.getItem(k));if(j)return j}catch{}
 return a.getFlag(SID,'socialCheck');
}
export function store43(a,j){
 if(!game.user.isGM||game.users.activeGM?.id!==game.user.id)throw Error('GM changed');
 const k=key(a);
 jobs.set(k,j);
 try{sessionStorage.setItem(k,JSON.stringify(j.stage==='complete'?{id:j.id,stage:j.stage}:j))}catch{}
}
export function validate43(s,a,u,d){
 if(!s?.active||s.phase==='prepare'||s.speaker!==a.uuid||!s.ids.includes(a.uuid)||s.id!==d.id||s.version!==d.version||
    !game.user.isGM||game.users.activeGM?.id!==game.user.id||
    !u.active||(!u.isGM&&(a.system.role!=='pc'||u.viewedScene!==canvas.scene.id||!a.testUserPermission(u,'OWNER'))))
    throw Error('Speaker, scene or ownership changed.');
 const v=d.input;
 if(!v||!Object.hasOwn(SOCIAL_OPPOSITION,v.skillId)||!Number.isSafeInteger(v.index)||!s.ids[v.index]||s.ids[v.index]===a.uuid||
    ![v.boost,v.setback].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=2))throw Error('Invalid social check.');
 return {skillId:v.skillId,proper48:proper48(a,v.skillId,v.proper48),targetRef:s.ids[v.index],boost:v.boost,setback:v.setback,saved44:v.saved44,story:v.story===true,notes:typeof v.notes==='string'?v.notes.slice(0,240):'',visibility32:['secret','details'].includes(v.visibility32)?v.visibility32:'public'};
}
// Critical remarks use the same symbol budget as all other positive choices.
// Apply only the incremental cost after Influential mitigation. Keep a receipt with the damage.
export async function remark43(r,state,target){
 if(!game.user.isGM||game.users.activeGM?.id!==game.user.id||!r.hit||!r.social43||target?.uuid!==r.target)throw Error('Invalid critical remark');
 const {id,base}=r.social43;
 const step=(state.remarks43||0)+1,receipt=id+'-r'+step;
 const old=target.getFlag(SID,'socialReceipts')??[];
 if(!old.includes(receipt)){
  const cool=prepareActorSkillCheck(target,'cool').skillRank;
  const reduced=n=>influentialValues(target.system.heroicAbility,{social:true,strain:n,presence:Number(target.system.characteristics.presence),cool}).strain;
  const track=['minion','rival'].includes(target.system.role)?'wounds':'strain';
  const value=Number(target.system[track].value)+reduced(base+5*step)-reduced(base+5*(step-1));
  if(!Number.isSafeInteger(value)||value<0)throw Error('Check strain track.');
  await target.update({['system.'+track+'.value']:value,['flags.'+SID+'.socialReceipts']:[...old,receipt]});
 }
 state.remarks43=step;
}
