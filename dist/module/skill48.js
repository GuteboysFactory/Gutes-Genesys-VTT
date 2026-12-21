import {talent,picks,rule,esc} from './talents26.js';
const SID='genesys-vtt';
function ranks(a,name,id){
 const t=talent(a,name);
 if(!t||id&&!rule(t).skills.includes(id))return 0;
 const n=Number(t.system.rank??1);
 return Number.isSafeInteger(n)&&n>=1&&n<=30?n:0;
}
export function proper48(a,id,n=0){
 if(!Number.isSafeInteger(n)||n<0||n>0&&(!id||n>ranks(a,'Proper Upbringing',id)))throw Error('Check Proper Upbringing rank and skill.');
 return n;
}
export function polite48(a,id){
 const max=a.system.role==='minion'?0:ranks(a,'Proper Upbringing',id);
 return max?'<label>Proper Upbringing · polite company (GM discretion)<select name="proper48">'+Array.from({length:max+1},(_,n)=>'<option value="'+n+'">'+(n?n+' Strain → +'+n+' Boost':'Off')+'</option>').join('')+'</select></label>':'';
}
export const inventor48=(a,id)=>ranks(a,'Inventor',id);
function round48(){
 const scene=globalThis.canvas?.scene;
 if(!scene)return '';
 const combat=game.genesysVtt?.initiative?.sceneState?.(scene);
 const social=scene.getFlag?.(SID,'social20');
 const key=combat?.status==='active'?['combat',scene.getFlag(SID,'ruleEncounterId'),combat.round]:
 social?.active&&social.phase==='live'?['social',social.id,social.round]:null;
 return key?.[1]&&Number.isInteger(key[2])?[scene.id,...key].join(':'):'';
}
export function master48(a,id,mode){
 if(a.system.role==='minion'||mode==='opposed'||!picks(talent(a,'Master')).flat().includes(id))return '';
 const key=round48();
 return key&&key!==a.getFlag?.(SID,'master48')?key:'';
}
export function controls48(a,id,mode){
 const inv=inventor48(a,id);
 return polite48(a,id)+(inv?'<label><input type="checkbox" name="invent48"> Inventor · build or modify an item · +'+inv+' Boost</label>':'')+
 (master48(a,id,mode)?'<label><input type="checkbox" name="master48"> Master · 2 Strain · reduce difficulty by 2 (min. Easy)</label>':'');
}
export function plan48(a,id,mode,f){
 const proper=proper48(a,id,Number(f.proper48?.value??0));
 const inv=f.invent48?.checked?inventor48(a,id):0;
 const key=f.master48?.checked?master48(a,id,mode):'';
 if(f.master48?.checked&&!key||f.invent48?.checked&&!inv)throw Error('Talents changed. Reopen this check.');
 return {id,mode,proper,inv,key,cost:proper+(key?2:0)};
}
export function modify48(pool,p,labels){
 pool.boost+=p.proper+p.inv;
 if(p.proper)labels.push('Proper Upbringing · '+p.proper+' Strain → +'+p.proper+' Boost');
 if(p.inv)labels.push('Inventor · +'+p.inv+' Boost');
 if(p.key){
  const n=Math.max(0,Math.min(2,pool.difficulty,pool.difficulty+pool.challenge-1));
  pool.difficulty-=n;
  p.reduced=n;
  labels.push(n?'Master · 2 Strain → −'+n+' Difficulty':'Master · requires difficulty above Easy before upgrades');
 }
 return pool;
}
export function strain48(a,n){
 if(!n)return {};
 const track=['minion','rival'].includes(a.system.role)?'wounds':'strain';
 const before=a.system[track]?.value,limit=a.system[track]?.threshold;
 if(!Number.isSafeInteger(before)||!Number.isSafeInteger(n)||n<0||a.system.role==='minion'||Number.isFinite(limit)&&before+n>limit)throw Error('Insufficient capacity for this talent cost.');
 return {['system.'+track+'.value']:before+n};
}
export function validate48(a,p){
 if(!p)return {};
 proper48(a,p.id,p.proper);
 if(p.inv&&p.inv!==inventor48(a,p.id)||p.key&&(p.key!==master48(a,p.id,p.mode)||!p.reduced))throw Error('Review talent selection and round.');
 const patch=strain48(a,p.proper+(p.key?2:0));
 if(p.key)patch['flags.'+SID+'.master48']=p.key;
 return patch;
}
const pending=new Set(),paid=new WeakSet();
export async function pay48(a,p){
 if(!p)return;
 if(!p.cost){validate48(a,p);return;}
 if(pending.has(a.uuid)||paid.has(p))throw Error('Talent cost already submitted.');
 pending.add(a.uuid);
 try{
  const patch=validate48(a,p);
  const saved=await a.update(patch);
  if(saved===false||saved===null)throw Error('Talent payment rejected.');
  paid.add(p);
 }finally{pending.delete(a.uuid)}
}
function session48(a,id){
 if(!a||!picks(talent(a,'Natural')).flat().includes(id))return;
 const s=game.settings.get(SID,'sessionState');
 if(s?.active&&Number.isInteger(s.number)&&a.getFlag?.(SID,'natural48')!==s.number)return s.number;
}
const asking=new Set();
export async function natural48(a,id,result,visibility,labels,roll){
 const session=session48(a,id);
 if(session===undefined||asking.has(a.uuid)||!['public',undefined].includes(visibility)||game.settings.get('core','rollMode')!=='publicroll')return result;
 asking.add(a.uuid);
 try{
  const summary=Object.entries(result.net).filter(([,n])=>n>0).map(([k,n])=>n+' '+k).join(' · ')||'No symbols';
  const yes=await foundry.applications.api.DialogV2.wait({window:{title:'Natural · Once per session'},content:'<p>'+esc(summary)+'</p><p>Reroll the entire pool and keep the new result? Costs and saved dice are used only once.</p>',rejectClose:false,buttons:[
   {action:'keep',label:'Keep result',default:true,callback:()=>false},{action:'reroll',label:'Use Natural',callback:()=>true}]});
  if(yes!==true||session48(a,id)!==session)return result;
  const saved=await a.update({'flags.genesys-vtt.natural48':session});
  if(saved===false||a.getFlag(SID,'natural48')!==session)return result;
  labels.push('Natural · rerolled once this session');
  return roll(result.pool);
 }catch{ui.notifications.warn('Natural unavailable. Keeping original result.');return result}
 finally{asking.delete(a.uuid)}
}
