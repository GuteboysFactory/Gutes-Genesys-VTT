import {heatPhase49} from './heat-turn49.js';
import {allDice44} from './narrative-dice-transfer-v1818.js';
import {suppressedCriticals} from '../domain/heroic/primary-effects.js';
const icons={prone:'person-falling',immobilized:'link',fear:'ghost',staggered:'hand',disoriented:'dizzy'};
const hints={prone:'Stand up with a maneuver or remain prone.',immobilized:'No maneuvers.',staggered:'No actions.',disoriented:'Add a Setback to checks.',fear:'Check the fear effect with your GM.'};
export const escape18=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const active=a=>(a.system?.conditions??[]).filter(c=>c.active!==false);
export function phase(a,i){
 const n=i.total,r=a.getFlag?.('genesys-vtt','criticalRuntime')?.[i.id];
 if(suppressedCriticals(a).some(x=>x.id===i.id))return 'Suppressed';
 const heat=heatPhase49(a,i);if(heat)return heat;
 if(i.table47&&i.table47!=='core')return 'Expanded · GM review';
 if(i.runtimePending)return 'Pending';
 if(n<=5||n>=11&&n<=15||n>=26&&n<=30||n>=76&&n<=80)return 'Immediate effect';
 if(n<=10&&r)return r.nextSlot?'Next slot':'Expired';
 if(n>=16&&n<=20&&r)return r.nextTurn?'Next turn':r.distractedTurn?'This turn':'Expired';
 if((n>=21&&n<=25||n>=36&&n<=40)&&r)return r.nextCheck?'Next check':'Expired';
 if(n>=31&&n<=35||n>=41&&n<=45)return active(a).some(c=>c.sourceId==='critical:'+i.id)?'Active':'Expired';
 return 'Ongoing';
}
export function statuses(a){
 if(!a?.system)return [];
 const ignored=new Set(suppressedCriticals(a).map(i=>'critical:'+i.id)),seen=new Set(),out=[];
 if(a.getFlag?.('genesys-vtt','aversion20')&&globalThis.game?.desk20?.fearDelta(a,globalThis.canvas?.scene)){
 seen.add('fear');out.push({k:'fear',icon:'ghost',name:'Fear',detail:'Disoriented · +1 Setback',prompt:true})}
 for(const c of active(a)){
  const k=c.conditionId;
  if(!k||seen.has(k)||ignored.has(c.sourceId))continue;
  seen.add(k);
  const duration=c.durationType==='turns'?c.remaining+' turn(s)':c.durationType==='until-healed'?'Until healed':'Active';
  out.push({k,icon:icons[k]||'circle-exclamation',name:k[0].toUpperCase()+k.slice(1),detail:duration+' · '+(hints[k]||''),prompt:true});
 }
 const burn=a.getFlag?.("genesys-vtt","burn47");if(burn?.remaining)out.push({k:"condition",icon:"fire",name:"Burn",detail:burn.remaining+" round(s) left - Damage "+burn.base+" before soak; extinguish with Coordination (1 action). GM confirms actual combustion.",prompt:true});
 for(const i of a.system.criticalInjuries??[]){
  if(i.active===false||i.healed)continue;
  const state=phase(a,i);
  out.push({k:'critical',icon:'heart-crack',name:i.name,detail:state+' · Unhealed'+(state==='Suppressed'?'':' +10')+' · '+(i.effect||''),prompt:!['Expired','Immediate effect','Suppressed','Fire effect resolved; Critical Injury remains'].includes(state)});
 }
 return out;
}
export function badges(a){
 const all=statuses(a).filter(x=>globalThis.game?.settings?.get?.('genesys-vtt',x.k==='critical'?'critIcons19':'conditions19')!==false),crits=all.filter(x=>x.k==='critical');
 const items=all.filter(x=>x.k!=='critical').concat(crits.slice(0,1));
 if(game.user?.isGM||a?.isOwner)for(const die of ['boost','setback']){
  const rows=allDice44(a).filter(d=>d.dieType===die);
  if(rows.length)items.push({k:die,icon:'dice-d6',name:die,detail:rows.map(d=>d.count+' · '+(d.reserve44?(d.armed44?'armed · ':'saved · ')+(d.reserve44==='session'?'session':'any time'):d.attackOnly?'attack':'next check')).join(', ')+' · Shift+B',amount:rows.reduce((n,d)=>n+d.count,0)});
 }
 if(!items.length)return '';
 return '<span class="badges18">'+items.map(x=>{
  const critical=x.k==='critical';
  const label=(critical?crits:[x]).map(y=>y.name+' · '+y.detail).join('\n');
  return '<span class="'+(critical?'inj18':x.amount!=null?'gift44 '+x.k:'cond18')+'" title="'+escape18(label)+'" aria-label="'+escape18(label)+'"><i class="fa-solid fa-'+x.icon+'"></i>'+(x.amount!=null?' '+x.amount:critical&&crits.length>1?' ×'+crits.length:'')+'</span>';
 }).join('')+'</span>';
}
