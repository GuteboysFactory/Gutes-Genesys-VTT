import {listSituationalEffects,planSituationalCheck,commitSituationalUses} from './item-runtime-v2052.js';
import {polite48} from './skill48.js';
import {labels47} from './rules47.js';
import {totals44,offer44,readSelection44,diceSelection44} from './narrative-dice-transfer-v1818.js';
import {socialPlan44} from './social-encounter-v1888.js';
import {linked as linked44} from './talents26.js';
import {record43,validate43} from './social43.js';
import {isGenesysActor} from '../domain/adversaries/actor-types.js';
import {discoverableTargetActors} from './target-visibility-v2052.js';
import {field32} from './visibility32.js';
import {label27,localLabel,privateActor,postProtected} from './privacy27.js';
import {bars} from './enc26.js';
import {talent as talent26,picks as picks26} from './talents26.js';
import {createGenesysChat} from './chat21.js';
import {participants} from './picker21.js';
import {picture} from './apps/popcorn.js';
import {badges} from './status-2018.js';
import {getActorSkillDefinitions} from './skills-service.js';
import {CHARACTERISTIC_CHECKS,prepareActorCharacteristicEngineCheck} from './check-ui.js';
import {resultToChatHtml} from './dice-ui.js';
import {terrifyingProfile} from './fear-service-v1883.js';
import {inflictCriticalInjury} from './critical-service.js';
import {applyCriticalRecovery} from './critical-recovery-v1886.js';
import {applyMedicalCare} from './medical-care-v1884.js';
import {nightRestPreview} from './recovery-service-v1837.js';
import {SOCIAL_OPPOSITION} from '../domain/social/social.js';
import {influentialValues} from '../domain/heroic/primary-effects.js';
import {FALLS} from '../domain/environment/environment.js';
const S='genesys-vtt', gm=()=>game.user.isGM&&game.user.id===game.users.activeGM?.id, warn=e=>ui.notifications.warn(e.message??String(e)), run=f=>Promise.resolve().then(f).catch(warn);
const guard=(ok,msg='Active GM required')=>{if(!ok)throw Error(msg)};
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const get=k=>game.settings.get(S,k),state=()=>game.genesysVtt.initiative.sceneState(canvas.scene), resolve=id=>game.genesysVtt.initiative.resolveActorRef(id);
const users=()=>Array.from(game.users.contents??game.users);
const owner=a=>users().filter(u=>u.active&&!u.isGM&&a.testUserPermission?.(u,'OWNER')).sort((b,c)=>Number(c.character?.uuid===a.uuid)-Number(b.character?.uuid===a.uuid))[0];
const roster=()=>discoverableTargetActors();
const party=()=>roster().filter(a=>a.system.role==='pc');
const select=(key,label,rows,selected)=>'<label>'+esc(label)+'<select name="'+key+'">'+rows.map(([id,n])=>'<option value="'+esc(id)+'" '+(id===selected?'selected':'')+'>'+esc(n)+'</option>').join('')+'</select></label>';
export function requestedSkillGroups(checks,query=''){
 const match=(id,name,group='')=>`${id} ${name} ${group}`.toLowerCase().includes(String(query).trim().toLowerCase());
 const skills=checks.filter(([id,label])=>match(id,label));
 const characteristics=CHARACTERISTIC_CHECKS.filter(c=>match(c.id,c.label,'Characteristics')).map(c=>[c.id,c.label]);
 return [['Skills',skills],['Characteristics',characteristics]];
}
export function chooseRequestedSkill(checks,preferred='perception',query=''){
 const rows=requestedSkillGroups(checks,query).flatMap(([,rows])=>rows);
 return rows.some(([id])=>id===preferred)?preferred:(rows[0]?.[0]??'');
}
export function requestedSkillOptions(checks,selected='perception',query=''){
 selected=chooseRequestedSkill(checks,selected,query);
 const group=(name,rows)=>rows.length?'<optgroup label="'+name+'">'+rows.map(([id,label])=>'<option value="'+esc(id)+'" '+(id===selected?'selected':'')+'>'+esc(label)+'</option>').join('')+'</optgroup>':'';
 return requestedSkillGroups(checks,query).map(([name,rows])=>group(name,rows)).join('')||'<option value="" disabled selected>No matching skills or characteristics</option>';
}
function requestedSkillSelect(checks,selected){
 return '<label>Search skills or characteristics<input type="search" data-request-skill-search placeholder="Search…" autocomplete="off"></label><label>Skill<select name="skill" data-request-skill required>'+requestedSkillOptions(checks,selected)+'</select></label>';
}
export function bindRequestedSkillSearch(root,checks,selected='perception'){
 const input=root?.querySelector('[data-request-skill-search]'),field=root?.querySelector('[data-request-skill]');
 if(!input||!field)return;
 const send=root.querySelector('button[data-action="confirm"]');
 let preferred=field.value||selected;
 const valid=()=>requestedSkillGroups(checks,input.value).some(([,rows])=>rows.some(([id])=>id===field.value));
 const update=()=>{if(send)send.disabled=!valid();};
 input.addEventListener('input',()=>{
  field.innerHTML=requestedSkillOptions(checks,preferred,input.value);
  field.value=chooseRequestedSkill(checks,preferred,input.value);
  update();
 });
 field.addEventListener('change',()=>{if(valid())preferred=field.value;update();});
 input.addEventListener('keydown',e=>{if(e.key==='Enter')e.preventDefault();});
 update();
}
const num=(key,label,value=0,max=10)=>'<label>'+label+'<input name="'+key+'" type="number" step="1" min="0" max="'+max+'" value="'+value+'"></label>';
const tick=(key,label,yes=false)=>'<label><input type="checkbox" name="'+key+'" '+(yes?'checked':'')+'>'+esc(label)+'</label>';
const names=arr=>arr.map(a=>[a.uuid,a.name]);
const port=a=>'<img alt="" src="'+esc(a.img||'icons/svg/mystery-man.svg')+'">';
const pick=(arr,selected)=>'<div class="list20">'+arr.map(a=>'<label><input type="checkbox" name="who" value="'+esc(a.uuid)+'" '+(selected.includes(a.uuid)?'checked':'')+'>'+port(a)+esc(a.name)+'</label>').join('')+'</div>';
const gmReceipt37=async content=>(await import('./visibility32.js')).secret32(content,'Gamemaster');
const msg=(content,whisper=[],alias='Genesys')=>createGenesysChat({content,whisper,speaker:{alias}});
const wrap=html=>'<section class="gr-window desk20">'+html+'</section>';
const dialog=()=>foundry.applications.api.DialogV2;
export function normalizeDeskFormResult(result){
 if(!result||result==='cancel'||result.cancelled)return null;
 guard(typeof result==='object'&&!result.invalid,'Check the form values.');
 return result;
}
export async function form(title,html,label='Continue',width=448,modal=false,skillChecks=null){
 const result=await dialog().wait({window:{title},position:{width},content:wrap(title.startsWith('Social Encounter · ')?'<div class="socialForm43">'+html+'</div>':html),modal,rejectClose:false,...(skillChecks?{render:(_e,d)=>bindRequestedSkillSearch(d?.element??_e?.element,skillChecks)}:{}),buttons:[{action:'cancel',label:'Cancel',callback:()=>({cancelled:true})},{action:'confirm',label,default:!!skillChecks,callback:(_e,_b,d)=>{
 const values={who:[]};
 if(title.startsWith('Social Encounter · '))values.saved44=readSelection44(d.element);
 for(const el of d.element.querySelectorAll('.desk20 [name]')){
 if(!el.checkValidity())return {invalid:true};
 if(el.name==='who'){if(el.checked)values.who.push(el.value)}
 else values[el.name]=el.type==='checkbox'?el.checked:el.type==='number'?el.valueAsNumber:el.value;
 }
 if(skillChecks){
  const field=d.element.querySelector('[data-request-skill]');
  if(!field||!requestedSkillGroups(skillChecks).some(([,rows])=>rows.some(([id])=>id===field.value)))return {invalid:true};
  values.skill=field.value;
 }
 return values;
 }}]});
 return normalizeDeskFormResult(result);
}
// Older clients can exchange an invitation and a bounded response via whispers.
const outstanding=new Map();
async function invitation(user,config){
 const id=foundry.utils.randomID(),until=Date.now()+90000;
 return new Promise((ok,fail)=>{
   const finish=(answer,error)=>{clearTimeout(timer);outstanding.delete(id);error?fail(error):ok(answer)};
   const timer=setTimeout(()=>finish(null),90000);
   outstanding.set(id,{uid:user.id,finish});
   createGenesysChat({whisper:[user.id,game.user.id],content:'Genesys · '+esc(config.window.title),flags:{[S]:{prompt20:{id,to:user.id,until,config}}}}).catch(e=>finish(null,e));
 });
}
Hooks.on('createChatMessage',(m,_opts,uid)=>run(async()=>{
 const p=m.flags?.[S]?.prompt20;
 if(!p||p.to!==game.user.id||m.author?.id!==uid||!m.whisper?.includes(game.user.id))return;
 if(p.reply){
   const job=outstanding.get(p.reply);if(gm()&&job?.uid===uid)job.finish(p.value);return;
 }
 if(game.users.activeGM?.id!==uid||p.until<Date.now())return;
 const value=await dialog().wait(p.config);
 if(Date.now()<=p.until)await createGenesysChat({whisper:[uid,game.user.id],content:'Genesys · response',flags:{[S]:{prompt20:{reply:p.id,to:uid,value:value||null}}}});
}));
async function choose(title,html,options,user=null){
 const config={window:{title},position:{width:442},content:wrap(html),buttons:options.map(([action,label])=>({action,label})),rejectClose:false};
 const result=user&&user.id!==game.user.id?(typeof dialog().query==='function'?await dialog().query(user,'wait',config):await invitation(user,config)):await dialog().wait(config);
 return options.some(([id])=>id===result)?result:null;
}
async function ask(a,title,text,choices,u=owner(a)){
 guard(!u||(u.active&&!u.isGM&&a.testUserPermission(u,'OWNER')),'Recipient unavailable.');
 const reply=await choose(title,'<div class="gr-heading">'+port(a)+'<div><b>'+esc(a.name)+'</b><small>'+esc(text)+'</small></div></div>',[...choices,['skip','Skip']],u);
 guard(gm()&&(!u||a.testUserPermission(u,'OWNER')),'Authority changed.');
 return reply==='skip'?null:reply;
}
const sceneKey=()=>canvas.scene.id+':'+(canvas.scene.getFlag(S,'ruleEncounterId')||'');
const checkSkills=a=>getActorSkillDefinitions(a).map(s=>[s.id,s.label]).sort((a,b)=>a[1].localeCompare(b[1]));
const hazard={fall:'Falling',fire:'Fire',acid:'Acid',suffocation:'Suffocation',vacuum:'Vacuum'};
const kinds={skill:'Skill check',fear:'Fear',...hazard,critical:'Critical Injury · d100',table:'Foundry RollTable'};
const levels=['Simple','Easy','Average','Hard','Daunting','Formidable'].map((l,i)=>[String(i),l+' · '+i]);
const diceMod=()=>'<div class="pair20">'+num('boost','Boost')+num('setback','Setback')+'</div>';
const alreadyDisoriented=a=>(a.system.conditions??[]).some(c=>c.active!==false&&c.conditionId==='disoriented');
export function fearDelta(a,scene){
 const row=a?.getFlag?.(S,'situational20');
 return row?.setback===1&&fearInScope(row.encounter,scene)&&!alreadyDisoriented(a)?1:0;
}
async function clear(a){await a.unsetFlag(S,'situational20');await a.unsetFlag(S,'aversion20')}
const locks=new Set();
async function once(key,work){guard(!locks.has(key),'Already in progress');locks.add(key);try{return await work()}finally{locks.delete(key)}}
async function roll(a,id,o){
 const engine=game.genesysVtt.checks;
 const characteristic=o.kind==='skill'&&!o.effectId&&CHARACTERISTIC_CHECKS.some(c=>c.id===id);
 const p=characteristic?prepareActorCharacteristicEngineCheck(a,id,{difficulty:Number(o.difficulty)}):engine.prepareActorSkill(a,id,{mode:'standard',difficulty:Number(o.difficulty),skipKnack:true});
 if(o.note)p.skillLabel+=' · '+String(o.note).slice(0,160);
 const pool={...p.check.construction.pool};for(const k of ['boost','setback'])pool[k]=(pool[k]||0)+(o[k]||0);
 const [scope,contextId]=String(o.contextOption??'').split('|');
 const situation=!characteristic&&o.kind==='skill'&&['skill','resistance'].includes(scope)?planSituationalCheck(a,id,scope,{contextId,setback:Number(o.situationalSetback??0)}):null;
 if(situation){pool.boost=(pool.boost||0)+situation.boost;pool.setback=(pool.setback||0)+situation.remaining;p.modifierLabels=[...(p.modifierLabels??[]),...situation.labels];}
 if(!characteristic&&picks26(talent26(a,'Knack for It')).flat().includes(id))pool.setback=Math.max(0,pool.setback-2);
 p.check.construction.pool=pool;
 if(o.kind==='skill'){await commitSituationalUses(a,situation);return (await engine.rollPreparedActorSkillToChat(p,a.name,a.id,a)).result;}
 let result=game.genesysVtt.dice.roll(pool);
 const completed=game.genesysCriticalLifecycle?.prepareRuleCheckResult?.(a,result);
 if(completed){result=completed.result;if(Object.keys(completed.patch).length)await a.update(completed.patch)}
 const title=kinds[o.kind]+' · '+p.skillLabel;
 if(privateActor(a))await (await import('./tome-roll.js')).postRollChat({content:resultToChatHtml(result,{actor:a,title}),blind:o.hidden},result,false,{actor:a,kind:'check',title:kinds[o.kind],visibility32:o.hidden?'secret':'public'});
 else await msg(resultToChatHtml(result,{actor:a,title}),o.hidden?[game.user.id]:[],a.name);
 return result;
}
function eligible(a,sources){
 const dwarf=/dwarf/i.test(a.system.profile?.archetype??'');
 return sources.filter(s=>!s.profile.exception||!dwarf);
}
export async function processRequestedRoll(a,o,scene,user){
 guard(gm()&&canvas.scene===scene,'Scene or GM changed.');
 const {kind,hidden}=o,env=Object.hasOwn(hazard,kind);
 const options={...o};
 if(o.effectId&&!pendingFor(a,o))return 'No longer pending';
 if(kind==='fear'){
  if(game.genesysRunes?.terrorRuneImmune?.(a))return 'Immune';
  if(o.sources?.length){
   const list=eligible(a,o.sources);
   if(!list.length)return 'Exempt';
   if(o.difficulty==='auto')options.difficulty=Math.max(...list.map(s=>s.profile.difficulty));
   if(!pendingFor(a,o))return 'No longer pending';
  }
 }
 if(env&&a.system.role==='minion')return 'Handle minion group manually';
 if(kind==='critical'&&a.system.role==='minion')return 'Use minion group rules';
 if(kind==='fear'&&a.getFlag(S,'situational20')?.encounter&&!fearInScope(a.getFlag(S,'situational20').encounter,scene))await clear(a);
 const skills=kind==='fall'?['athletics','coordination']:kind==='skill'||kind==='fear'?[o.skill]:o.test?[o.test]:[];
 const characteristic=kind==='skill'&&!o.effectId?CHARACTERISTIC_CHECKS.find(c=>c.id===o.skill):null;
 const choices=skills.length?skills.map(k=>[k,'Roll '+(characteristic?characteristic.label:checkSkills(a).find(([id])=>id===k)?.[1]??k)]):[['apply',kind==='critical'?'Roll d100':kind==='table'?'Roll':'Acknowledge']];
 const id=kind==='critical'||env&&!skills.length?'apply':hidden&&!characteristic?skills[0]:await ask(a,characteristic?'Characteristic check':kinds[kind],[o.note,kind==='fall'?o.range:'',skills.length?'Difficulty '+options.difficulty:''].filter(Boolean).join(' · '),choices,user);
 if(!id)return 'Skipped';
 guard(scene===canvas.scene&&(!o.key||pendingFor(a,o)),'Encounter changed.');
 if(kind==='table'){
  const table=game.tables.get(o.table);guard(table,'Table unavailable');
  const draw=await table.draw({displayChat:!privateActor(a),messageOptions:{speaker:{alias:a.name}}});
  if(privateActor(a))await gmReceipt37(wrap('<b>'+esc(a.name)+' · '+esc(table.name)+'</b><p>'+esc((draw?.results??[]).map(r=>r.name||r.text||r.description||'Result').join(' · '))+'</p>'));
  return table.name;
 }
 if(kind==='critical'){
  const injury=await inflictCriticalInjury(a,{table47:o.table47,flatModifier:o.mod},'request:critical',Math.random);
  return injury.state.name;
 }
 const r=skills.length?await roll(a,id,options):null;
 if(o.effectId&&kind==='skill'){
  const prev=a.getFlag(S,o.marker);
  await a.setFlag(S,o.marker,{key:o.key,ids:[...(prev?.key===o.key?prev.ids:[]),o.effectId]});
 }
 if(kind==='fear'){
  if(o.sources?.length)await a.setFlag(S,o.marker,o.key);
  if(!(r.net.success>0)&&o.effect==='aversion'){
    const encounter=o.key||(state().status==='active'?sceneKey():'');
    await a.setFlag(S,'situational20',{setback:1,encounter});
    if(!hidden)await a.setFlag(S,'aversion20',true);else if(a.getFlag(S,'aversion20'))await a.unsetFlag(S,'aversion20');
        if(privateActor(a))await gmReceipt37(wrap(esc(a.name)+' · Fear · Disoriented'));
    else await msg(wrap('<b>'+esc(a.name)+'</b> · Fear · Disoriented '+(encounter?'until encounter ends':'until cleared by GM')),hidden?[game.user.id]:[]);
  }
 }
 if(env){
  let range=o.range;
  if(kind==='fall'&&r.net.triumph>0){
    const lower=['short','medium','long','extreme'].indexOf(range)-1;
    if(lower>=0&&await form('Triumph',esc(a.name)+' · Reduce fall by one range band?','Reduce'))range=Object.keys(FALLS)[lower];
  }
  if(kind!=='fall'&&o.test&&r.net.success>0&&o.escape){if(privateActor(a))await gmReceipt37(wrap(esc(a.name)+' · Hazard avoided'));else await msg(wrap(esc(a.name)+' · Hazard avoided'));return 'Avoided'}
  guard(gm()&&canvas.scene===scene);
  const job=await game.genesysEnvironment.applyEnvironment(a,{kind,range,rating:o.rating??1,success:Math.max(0,r?.net.success??0),advantage:Math.max(0,r?.net.advantage??0),confirmed:true});
    await (privateActor(a)?gmReceipt37:msg)(wrap('<b>'+esc(a.name)+' · '+kinds[kind]+'</b><p>Wounds '+job.outcome.wounds+' · Strain '+job.outcome.strain+'</p>'));
 }
 return r?(r.net.success>0?'Success':'Failure'):'Applied';
}
async function request(kind='',focus=null,sources=[],targets=null,effect=null){
 guard(gm());
 const scene=canvas.scene,originalKey=sceneKey();guard(scene,'Open a scene first.');
 const arr=targets??roster(),initial=focus?[focus.uuid]:targets?.map(a=>a.uuid);
 const first=await participants(arr,{title:'Request Roll',request:true,initial,header:effect?'<b>'+esc(effect.name)+'</b><small>Only affected participants with pending checks</small>':select('kind','Check or consequence',Object.entries(kinds),kind)});
 if(!first)return;
 const chosen=arr.filter(a=>first.who.includes(a.uuid));guard(chosen.length,'Select participants.');
 kind=effect?.kind??first.kind;
 const checks=checkSkills(chosen[0]).filter(([id])=>chosen.every(a=>checkSkills(a).some(([k])=>k===id)));
 const difficulty=n=>select('difficulty','Difficulty',levels,String(n));
 const auto=kind==='fear'&&sources.length>0;
 let html='<b>'+esc(effect?.name??kinds[kind])+' · '+chosen.length+'</b>';
 if(kind==='fear'||kind==='skill'){
  if(auto){
   sources=sources.filter(x=>chosen.some(a=>eligible(a,[x]).length));
   html+=chosen.map(a=>'<div>'+esc(a.name)+' · Difficulty '+Math.max(...eligible(a,sources).map(x=>x.profile.difficulty))+'</div>').join('');
 }
 if(auto)html+='<p>'+sources.map(s=>esc(s.actor.name)+' · '+s.profile.difficulty+' '+esc(s.profile.exception)).join('<br>')+'</p>';
  html+=(kind==='skill'&&!effect?requestedSkillSelect(checks,'perception'):select('skill','Skill',checks,effect?.skill??(kind==='fear'?'discipline':'perception')))+(auto?select('difficulty','Difficulty',[['auto','Automatic · strongest per character'],...levels],'auto'):difficulty(effect?.difficulty??2))+diceMod();
  if(kind==='skill'&&!effect){const situations=new Map(chosen.flatMap(a=>['skill','resistance'].flatMap(scope=>listSituationalEffects(a,null,scope).filter(e=>e.available).map(e=>[scope+'|'+e.contextId,e.contextLabel]))));if(situations.size)html+='<details><summary>Situational item modifiers</summary>'+select('contextOption','Situation',[['','None'],...situations])+num('situationalSetback','Setback due to this situation')+'</details>'; }
  if(kind==='fear')html+=select('effect','On failure',[['aversion','Disoriented · +1 Setback'],['manual','GM resolves manually']])+tick('hidden','Secret GM roll · no player prompt')+'<small>Outside encounters, clear the effect in Party Overview. Extra dice remain visible on later rolls.</small>';
 }else if(kind==='fall'){
  html+=select('range','Fall distance',Object.entries(FALLS).map(([k,v])=>[k,k+' · '+(v.threshold?'Threshold + 1 · Critical +'+v.criticalModifier:v.damage+' damage')+' · '+v.strain+' strain']))+'<p>Average Athletics or Coordination · Core p.112</p>'+diceMod();
 }else if(kind==='critical')html+=select('table47','Critical table',Object.entries(labels47))+num('mod','Additional critical modifier',0,200);
 else if(kind==='table')html+=select('table','World table',game.tables.contents.map(t=>[t.id,t.name]));
 else html+=(['fire','acid'].includes(kind)?num('rating','Rating',1,99):'')+select('test','Optional mitigation',[['','Apply without check'],...checks])+difficulty(2)+tick('escape','Success avoids this exposure (GM ruling)');
 html+='<label>Context<input name="note" maxlength="160" placeholder="What should the players roll for?"></label>';
 if(Object.hasOwn(hazard,kind))html+='<small>Send applies one exposure. Check protection and timing before sending.</small>';
 const o=await form(kinds[kind],html,'Send',448,true,kind==='skill'&&!effect?checks:null);if(!o)return;

 if(kind==='skill'||kind==='fear')guard(checks.some(([id])=>id===o.skill)||(kind==='skill'&&!effect&&CHARACTERISTIC_CHECKS.some(c=>c.id===o.skill)),'Choose a skill or characteristic.');
 if(kind==='skill'&&!effect){
  guard(!o.contextOption||!CHARACTERISTIC_CHECKS.some(c=>c.id===o.skill),'Situational item modifiers apply to skill checks, not characteristics.');
  guard(!o.situationalSetback||o.contextOption,'Choose the situation responsible for the extra Setback.');
 }
 guard(kind!=='table'||o.table,'Choose a world table first.');
 if(kind==='fall')o.difficulty=2;
 guard(scene===canvas.scene&&originalKey===sceneKey(),'Encounter changed. Review the request.');
 if(effect){
  const current=effectRoster(effect.mode,effect.id);
  guard(current&&current.key===effect.key,'Encounter changed. Review pending checks.');
  Object.assign(o,{kind,effectId:effect.id,sources,key:effect.key,mode:effect.mode,marker:effect.marker});
  guard(chosen.every(a=>pendingFor(a,o)),'Participants or effects changed. Review pending checks.');
  if(o.mode==='combat'&&state().status==='collecting'&&!scene.getFlag(S,'preparedFear22')){
   const id=foundry.utils.randomID();
   await scene.setFlag(S,'preparedFear22',id);o.key=scene.id+':'+id;
  }
 }
 o.kind=kind;
 const recipient=a=>first.routes.has(a.uuid)?game.users.get(first.routes.get(a.uuid)):owner(a);
 for(const a of chosen)if(first.routes.has(a.uuid)){
  const u=recipient(a);guard(u?.active&&!u.isGM&&a.testUserPermission(u,'OWNER'),'Recipient changed. Review participants.');
 }
 if(!effect)await game.user.setFlag?.(S,'lastRequest21',chosen.map(a=>({uuid:a.uuid,user:first.routes.get(a.uuid)||''})));
 await group(chosen,a=>once(kind+':'+a.uuid,()=>processRequestedRoll(a,o,scene,recipient(a))),kinds[kind],recipient);
}
async function group(arr,fn,title,recipient=owner){
 const rows=arr.map(a=>[a,'Waiting']);
 const el=document.createElement('aside');el.className='progress20 gr-window';
 const paint=()=>el.innerHTML='<b>'+esc(title)+'</b>'+rows.map(([a,v])=>'<div>'+esc(a.name)+' · '+esc(v)+'</div>').join('');
 paint();document.body.append(el);
 try{
  const queues=new Map();
  await Promise.all(rows.map(row=>{
   const user=recipient(row[0])?.id??game.user.id;
   const job=(queues.get(user)??Promise.resolve()).then(async()=>{try{row[1]=await fn(row[0])||'Done'}catch(e){row[1]=e.message;warn(e)}paint()});
   queues.set(user,job);return job;
  }));
 }finally{setTimeout(()=>el.remove(),6500)}
}

async function recovery(arr,key,social=false){
 const scene=canvas.scene;
 await group(arr.filter(a=>a.system.role==='pc'&&a.system.strain.value>0),a=>once('recover'+a.uuid,async()=>{
  const roster=social?{rows:[]}:game.genesysEncounterRecovery.recoveryRoster(scene);
  const row=roster.rows.find(r=>resolve(r.actorRef)===a);
  if(!social&&(!row||row.done||row.blocked))return 'Unavailable';
  const choices=[['cool','Cool'],['discipline','Discipline']];
  if(!social&&row.natureRecovery)choices.push(['survival','Survival']);
  const skill=await ask(a,'Strain Recovery','Strain '+a.system.strain.value+' · Simple',choices);
  if(!skill)return 'Skipped';
  guard(scene===canvas.scene,'Scene changed.');
  if(!social)guard(key===scene.getFlag(S,'recoveryEncounterId'),'Encounter changed.');
  const result=await game.genesysEncounterRecovery.recover(social?a.uuid:row.actorRef,skill,0,scene,social?{socialKey:key}:{});
  return 'Recovered '+result.recovered;
 }),'Strain Recovery');
}
function afterCombat(){
 if(!gm())return;
 const rows=game.genesysEncounterRecovery.recoveryRoster().rows;
 return recovery(rows.filter(r=>!r.done&&!r.blocked).map(r=>resolve(r.actorRef)).filter(Boolean),canvas.scene.getFlag(S,'recoveryEncounterId'));
}
async function rest(list){
 guard(gm());
 const night=get('night20'),house=get('shortRest20'),care=game.genesysRecovery.listApothecaries();
 const roster=list??party();
 const data=await form('Night’s Rest',num('night','Campaign night',night,999999)+select('mode','Rest',[['full','Full night'],...(house?[['half','Half night · house rule'],['part','Partial night · house rule']]:[])])+select('care','Apothecary · full night only',[['','None'],...care.map(c=>[c.id,c.name+' +'+c.bonus])])+(house?num('points','Partial · strain recovered',1,99)+'<small>Half restores half the current strain, rounded down. Short rests heal no wounds.</small>':'')+pick(roster,roster.map(a=>a.uuid)),'Preview');
 if(!data)return;
 guard(data.night>=night,'Choose the current or a later campaign night.');
 const ap=data.mode==='full'&&data.care?game.genesysRecovery.carePreview(data.care):null;
 const preview=a=>{
  guard((a.getFlag(S,'night20')??-1)<data.night,a.name+' already rested this night.');
  const {before,after}=nightRestPreview(a,ap);
  if(data.mode!=='full'){after.wounds=before.wounds;after.strain=data.mode==='half'?Math.ceil(before.strain/2):Math.max(0,before.strain-data.points)}
  return {a,before,after};
 };
 const rows=roster.filter(a=>data.who.includes(a.uuid)).map(preview);guard(rows.length,'Choose characters.');
 if(!await form('Night '+data.night+' · '+data.mode,rows.map(({a,before:b,after:n})=>'<article><b>'+esc(a.name)+'</b><small>Wounds '+b.wounds+' → '+n.wounds+' · Strain '+b.strain+' → '+n.strain+'</small></article>').join('')+'<small>Critical Injuries remain. One rest per campaign night.</small>','Confirm Rest'))return;
 guard(gm()&&get('night20')<=data.night,'Review the current campaign night.');
 if(ap)guard(game.genesysRecovery.carePreview(data.care).bonus===ap.bonus,'Care changed.');
 await game.settings.set(S,'night20',data.night);
 for(const {a,before,after}of rows){
  guard(gm()&&JSON.stringify(preview(a).before)===JSON.stringify(before),'Values changed. Review remaining patients.');
  await a.update({'system.wounds.value':after.wounds,'system.strain.value':after.strain,['flags.'+S+'.night20']:data.night});
  if(privateActor(a))await gmReceipt37(wrap('<b>Rest · '+esc(a.name)+'</b><small>Wounds '+after.wounds+' · Strain '+after.strain+'</small>'));
  else await msg(wrap('<b>Rest · '+esc(a.name)+'</b><small>Wounds '+after.wounds+' · Strain '+after.strain+'</small>'));
 }
}
async function overview(){
 const arr=roster().filter(a=>a.system.role==='pc'||a.getFlag(S,'situational20')?.setback);
 const html=arr.map(a=>'<article>'+port(a)+'<div><b>'+esc(a.name)+'</b><small>Wounds '+a.system.wounds.value+'/'+a.system.wounds.threshold+' · Strain '+a.system.strain.value+'/'+a.system.strain.threshold+' · Critical ×'+(a.system.criticalInjuries??[]).filter(i=>i.active!==false&&!i.healed).length+'</small>'+esc((a.system.conditions??[]).filter(c=>c.active!==false).map(c=>c.conditionId).join(', '))+'</div>'+(a.getFlag(S,'situational20')?.setback&&fearInScope(a.getFlag(S,'situational20').encounter,canvas.scene)?tick('clear'+a.uuid,'Clear Fear'):'')+'</article>').join('');
 const d=await form('Party Overview',html+select('action','Group tools',[['','Close'],['rest','Night’s Rest'],['care','Overview & Conditions'],['strain','Strain Recovery · GM fallback'],['week','Advance treatment week']])+'<small>Campaign week '+get('week20')+'</small>','Continue',506);
 if(!d)return;
 for(const a of arr)if(d['clear'+a.uuid])await clear(a);
 if(d.action==='rest')return once('night',()=>rest());
 if(d.action==='care')return (await import('./gm-health.js')).openGmHealth();
 if(d.action==='strain')return game.genesysGmDock.tool('strain');
 if(d.action==='week'&&await form('Treatment week','Advance only after another campaign week.','Advance'))await game.settings.set(S,'week20',get('week20')+1);
}
async function treatment(patient,medic,injuryId){
 guard(gm()&&patient&&medic,'Choose the healer and patient.');
 const scene=canvas.scene,week=String(get('week20')),hist=patient.getFlag(S,'criticalRecovery')??[];
 const injuries=(patient.system.criticalInjuries??[]).filter(i=>i.active!==false&&!i.healed&&(!injuryId||i.id===injuryId));
 const used=(method,id)=>hist.some(r=>r.key===JSON.stringify([week,method,method==='medicine'?medic.uuid:'',method==='medicine'?id:'']));
 const healer=owner(medic);
 if(healer&&!injuryId&&injuries.length){
  const choices=[['aid','First Aid'],...injuries.map((i,n)=>['i'+n,i.name+' · '+i.severity]).filter((_,n)=>!used('medicine',injuries[n].id)||medic===patient&&!used('resilience',injuries[n].id)),['cancel','Cancel']];
  const id=await choose('Medical Treatment',esc(medic.name)+' → '+esc(patient.name)+'<small>Choose treatment · week '+week+'</small>',choices,healer);
  if(!id||id==='cancel')return;
  if(id==='aid')injuries.length=0;
  else {injuryId=injuries[Number(id.slice(1))].id;injuries.splice(0,injuries.length,injuries.find(i=>i.id===injuryId))}
 }
 const options=injuryId?'':'<option value="aid">First Aid · Wounds</option>';
 const details=injuries.map((i,n)=>['medicine',...(patient===medic?['resilience']:[])].map(m=>'<option value="'+m+n+'" '+(used(m,i.id)?'disabled':'')+'>'+esc(i.name)+' · '+esc(i.severity)+' · '+m+(used(m,i.id)?' · used':'')+'</option>').join('')).join('');
 guard(options||details,'No treatable injury.');
 const d=await form('Treatment · Week '+week,'<b>'+esc(medic.name)+' → '+esc(patient.name)+'</b><label>Treatment<select name="method">'+options+details+'</select></label>'+tick('equipped','Medical equipment available',true)+tick('rest','Resilience only · a full week of rest completed')+'<small>Weekly attempts already made are disabled. Self-treatment increases Medicine difficulty by two.</small>','Offer Roll');
 if(!d)return;
 const aid=d.method==='aid',method=d.method.startsWith('resilience')?'resilience':'medicine',injury=injuries[Number(d.method.slice(method.length))];
 guard(aid||injury,'No unused attempt selected.');
 guard(method!=='resilience'||d.rest,'A full week of rest is required.');
 const episode='night-'+get('night20'),key=state().status==='active'?sceneKey():'episode:'+episode;
 if(aid)guard(!(patient.getFlag(S,'medicalCare')??[]).some(r=>r.key===key),'First Aid already attempted.');
 if(!await ask(medic,'Treatment',patient.name+' · '+(injury?.name??'First Aid'),[[method,'Roll '+method]]))return;
 guard(scene===canvas.scene&&week===String(get('week20')),'Context changed.');
 const options2={medicRef:medic.uuid,confirmed:true,equipped:d.equipped,week,method,injuryId:injury?.id,key,episode};
 const r=await (aid?applyMedicalCare:applyCriticalRecovery)(patient,options2,scene);
 await (await import('./tome-roll.js')).postRollChat({content:resultToChatHtml(r.result,{actor:medic,title:aid?'First Aid':injury.name}),speaker:{alias:medic.name}},r.result,false,{actor:medic,target:patient,title:aid?'First Aid':'Medical treatment'});
}
const tools={craft:['genesysCrafting','openCrafting'],modify:['genesysItemModifications','openItemModifications'],repair:['genesysRepairs','openRepair'],shards:['genesysRunes','openRunes'],elixir:['genesysConsumables','openConsumables']};
async function action(a,kind,data={},u=game.user){
 guard(gm()&&isGenesysActor(a),'Actor unavailable.');
 if(kind==='join'){guard(a.system.role==='pc');return addSocial(data.id,[a.uuid])}
 if(kind==='turn'||kind==='check')return socialMove(a,kind,data,u);
 if(kind==='hero')return game.genesysHeroicLive.activate(a);
 if(kind==='rest')return once('night',()=>rest([a]));
 if(kind==='treat')return treatment(resolve(data.target),a,data.injury);
 if(Object.hasOwn(tools,kind)){
  const [service,fn]=tools[kind];return game[service][fn](a,data.item);
 }
}
async function send(a,kind,data={}){
 guard(a?.isOwner&&game.users.activeGM,'Select an owned character and connect a GM.');
 if(kind==='hero'&&!await form('Activate Heroic Ability',esc(a.name)+' · '+Number(game.genesysHeroic.liveSummary(a).cost)+' Story Points. Confirm timing and any narrative effects with your GM.','Activate'))return;
 if(gm())return action(a,kind,data);
 const to=game.users.activeGM.id;
 await createGenesysChat({whisper:[to,game.user.id],flags:{[S]:{desk20:{id:a.uuid,kind,to,data}}},content:wrap(esc(a.name)+' · '+esc(kind)+' requested')});
}
Hooks.on('createChatMessage',(m,opts,uid)=>run(async()=>{
 const f=m.flags?.[S]?.desk20;
 if(!f||!gm()||m.author?.id!==uid||f.to!==game.user.id||!m.whisper?.includes(game.user.id))return;
 const a=resolve(f.id),u=game.users.get(uid);
 guard(u?.active&&a?.testUserPermission(u,'OWNER'),'Ownership required.');
 if(f.kind==='treat'&&f.data.target!==a.uuid){
  const patient=resolve(f.data.target);
  guard(patient&&(!patient.token?.hidden||patient.testUserPermission(u,'OWNER')),'Patient unavailable.');
  if(!await form('Medical request',esc(a.name)+' → '+esc(patient.name),'Allow Treatment'))return;
 }
 try{await action(a,f.kind,f.data,u)}
 catch(e){if(!privateActor(a)) await msg(wrap(esc(a.name)+' · Request could not be completed. Check with GM.'),[uid,game.user.id]);throw e}
}));
async function medical(patient,injury){
 const healers=roster().filter(a=>a.isOwner);
 const active=injury?patient:canvas.tokens.controlled[0]?.actor??game.user.character??patient;
 const d=await form('Medical Treatment',select('healer','Healer',names(healers),active.uuid)+'<small>Patient · '+esc(patient.name)+'</small>','Continue');
 if(d)return send(resolve(d.healer),'treat',{target:patient.uuid,injury});
}

const social=()=>canvas.scene?.getFlag(S,'social20');
let strip,displayed,socialFrame43=0;
async function saveSocial(value){
 guard(gm());
 await canvas.scene.setFlag(S,'social20',value);if(!strip&&value.active)showSocial(true);else showSocial();
}
async function socialForm43(a,s,targetId){
 const rows=s.ids.flatMap((id,i)=>{const b=resolve(id);return b&&id!==a.uuid?[[String(i),localLabel(b)]]:[]});
 guard(rows.length,'Choose another participant.');
 const key='social'+foundry.utils.randomID(),side=a.system.role==='pc'?'player':'gm',points=game.genesysStoryPoints?.snapshot?.();
 const visibility='<label>Roll visibility<select name="visibility32"><option value="public">Public</option><option value="details">Hide Details</option><option value="secret">Secret · GM only</option></select></label>';
 const chosen=rows.find(([index])=>s.ids[index]===targetId)?.[0]??rows[0][0];
 let summary44;
 function preview(index,skillId,boost,setback,story,saved44,proper48=0){
  summary44='Pool will be calculated by the GM.';
  const b=resolve(s.ids[index]);if(!b)return 'Choose a target.';
  const head='<div class="portrait44"><img src="'+esc(picture(a))+'"><b>'+esc(localLabel(a))+' → '+esc(localLabel(b))+'</b><img src="'+esc(picture(b))+'"></div>';
  try{
   const plan=socialPlan44(a,{targetRef:b.uuid,skillId,boost,setback,story,saved44,proper48});
   const pool=plan.prepared.construction.pool,kinds=['boost','ability','proficiency','setback','difficulty','challenge'];
   summary44=totals44(pool,[plan.label48,'Motivation · '+boost+' Boost · '+setback+' Setback',plan.knack?'Knack for It · up to −2 Setback':'']);
   const effects=[plan.label48,plan.knack?'Knack for It · up to −2 Setback':'',story?'Story Point · upgrade':'',...plan.adjusted.consumed.map(t=>t.count+' '+t.dieType),...linked44(a,skillId).map(t=>'Related talent · '+t.name)].filter(Boolean);
   return head+'<div class="pool44">Dice Pool '+kinds.map(k=>('<i title="'+k+'" class="'+k+'"></i>').repeat(Math.min(30,pool[k]||0))).join('')+'</div><details><summary>Pool Details</summary>'+kinds.map(k=>pool[k]+' '+k).join(' · ')+'<br>'+effects.map(esc).join('<br>')+'</details>';
  }catch{return head+'Pool will be calculated by the GM.'}
 }
 const ctl=new AbortController();
 function refresh(e){
  const root=e.target.closest?.('#'+key);if(!root)return;
  const val=k=>root.querySelector('[name="'+k+'"]');
  const box=root.querySelector('[data-pool44]'),opened=box.querySelector('details')?.open;
  box.innerHTML=preview(val('index').value,val('skillId').value,+val('boost').value,+val('setback').value,val('story').checked,readSelection44(root),Number(val('proper48')?.value??0));
  root.querySelector('[data-total44]').textContent=summary44;
  if(opened&&box.querySelector('details'))box.querySelector('details').open=true;
 }
 document.addEventListener('input',refresh,{signal:ctl.signal});
 try{
 const initial44=preview(chosen,'charm',0,0,false);
 const d=await form('Social Encounter · '+a.name,'<div id="'+key+'">'+select('index','Target',rows,chosen)+
 select('skillId','Social skill',Object.entries(SOCIAL_OPPOSITION).map(([k,v])=>[k,k+' vs '+v]))+
 polite48(a)+'<small>Motivation</small><div class="pair20">'+num('boost','Boost',0,2)+num('setback','Setback',0,2)+'</div><label>Stakes<input maxlength="240" placeholder="What is at stake?" name="notes"></label>'+visibility+
 '<label><input type="checkbox" name="story" '+(points?.[side]&&!points.checkPending&&!points.heroicPending?'':'disabled')+'> Spend 1 Story Point · '+side+' ('+(points?.[side]??0)+')</label>'+offer44(a,'',summary44)+'<div data-pool44>'+initial44+'</div></div>',gm()&&owner(a)?'Request Roll':'Roll',500);
 if(!d)return;
 return {index:Number(d.index),skillId:d.skillId,proper48:Number(d.proper48??0),boost:d.boost,setback:d.setback,visibility32:d.visibility32,notes:d.notes,story:d.story===true,saved44:d.saved44};
 }finally{ctl.abort()}
}
async function speak(a,s,d,u){
 let job=record43(a);
 if(job?.stage!=='complete'&&job?.encounter43&&job.encounter43!==s.id)throw Error('Earlier social check requires GM review.');
 if(!job||job.stage==='complete'){
  const input=u.isGM?await socialForm43(a,s,d.target):d.input;
  if(!input)return;
  const validate=()=>validate43(social(),a,u,{...d,input});
  const options=validate(),target=resolve(options.targetRef);
  guard(target,'Target unavailable.');
  if(u.isGM&&owner(a)&&!await ask(a,'Social Encounter',label27(target)+' · '+input.notes+(options.proper48?' · Proper Upbringing · '+options.proper48+' Strain':''),[['roll','Roll '+options.skillId]]))return;
  validate();
  const controller=u.isGM?(a.system.role==='pc'?owner(a)?.id:null):u.id;
  const visibility=game.settings.get('core','rollMode')==='publicroll'?options.visibility32:'secret';
  job=await game.genesysSocial.beginSocialCheck(a,{...options,visibility32:visibility,confirmed:true,controller43:controller,encounter43:s.id});
 }
 const target=resolve(job.targetRef);
 guard(target,'Target unavailable.');
 const done=await game.genesysSocial.resolveSocialCheck(a,{remarks:0,triumphRemarks:0,id:job.id,confirmed:true});
 const cost=influentialValues(a.system.heroicAbility,{social:true}).criticalRemarkCost;
 const controller=job.controller43&&game.users.get(job.controller43);
 const controller37=controller?.active&&a.testUserPermission(controller,'OWNER')?controller.id:null;
 const visibility32=job.visibility37??'secret';
 await (await import('./tome-roll.js')).postRollChat({content:resultToChatHtml(job.result,{actor:a,title:job.skillId+' → '+target.name}),speaker:{alias:a.name}},job.result,true,
 {actor:a,target,kind:'social',title:job.skillId,visibility32,controller37,social43:{id:job.id,cost,base:done.outcome.targetStrain,encounter:s.id}});
 if(visibility32!=='public'||label27(a)!==a.name||label27(target)!==target.name){
  await gmReceipt37(wrap('Social Encounter · Strain before mitigation · Speaker '+done.outcome.actorStrain+' · Target '+done.outcome.targetStrain));return;
 }
 await msg(wrap('<b>Social Encounter</b><p>'+esc(a.name)+' → '+esc(target.name)+'</p>'+(job.notes?'<p>Stakes · '+esc(job.notes)+'</p>':'')+'<small>Base strain before mitigation · Speaker '+done.outcome.actorStrain+' · Target '+done.outcome.targetStrain+'</small>'));
}
const canAct=a=>gm()||(a?.isOwner&&a.system.role==='pc');
const cast=s=>s.ids.map(resolve).filter(Boolean);
const pending=a=>['rolled','apply'].includes(record43(a)?.stage);
const complete=s=>!s.speaker&&cast(s).every(a=>s.done?.includes(a.uuid));
const {HandlebarsApplicationMixin,ApplicationV2}=foundry.applications.api;
class SocialTracker extends HandlebarsApplicationMixin(ApplicationV2){
 static DEFAULT_OPTIONS={id:'genesys-social-tracker',classes:['genesys-vtt','genesys-encounter-tracker'],position:{width:775,height:354},window:{title:'Social Encounter',resizable:true}};
 static PARTS={main:{template:'systems/genesys-vtt/templates/encounter/social-tracker.hbs'}};
 async _prepareContext(){
  const s=this.snapshot=social(),arr=cast(s),preparing=s.phase==='prepare',current=s.speaker?resolve(s.speaker):null,finished=complete(s);
  const spectator=!gm()&&!arr.some(canAct),canSpeak=!!current&&canAct(current);
  const participants=spectator&&!get('spectators19')?[]:arr.map(a=>{
   const isActive=s.speaker===a.uuid,done=s.done?.includes(a.uuid);
   return {bars26:bars(a,gm()),actorRef:a.uuid,label:localLabel(a),portrait:picture(a),isActive,done,enabled:!preparing&&(canSpeak||(!current&&!done&&canAct(a))),status:isActive?'● Active':done?'✓ Done':'Ready',icons:(gm()||a.isOwner)?badges(a):''};
  });
  return {effect22:requestStatus('social'),participants,isGM:gm(),preparing,finished,canSpeak,undo:s.history?.length,
   heading:preparing?'Prepare encounter':'Round '+(s.round||1)+' · '+(spectator&&!get('spectators19')?'Social Encounter':current?localLabel(current):(finished?'End of round':'Choose speaker')),
   hint:spectator?'Watching · Join to participate':preparing?'Social skills · opposed checks':'Click to take or end a turn · Right-click a target for a social check'};
 }
 _onRender(context,options){
  super._onRender?.(context,options);
  const s=this.snapshot;
  const active=this.element.querySelector('.gv-token.current');
  if(active)active.scrollIntoView({block:'nearest',inline:'nearest'});
  for(const b of this.element.querySelectorAll('[data-op],[data-gv-turn]')){
   const id=b.dataset.gvTurn||b.dataset.remove26;
   b.onclick=()=>run(()=>socialControl(s,b.dataset.op||'turn',id));
   if(id)b.oncontextmenu=e=>{e.preventDefault();if(!b.disabled)run(()=>socialControl(s,'check',id))};
  }
 }
 async close(options){if(strip===this)strip=null;return super.close(options)}
}
function showSocial(force=false){
 const s=social();
 if(!s?.active){strip?.close();strip=null;displayed=null;return}
 if(!force&&!strip&&(get('autoOpen19')===false||displayed===s.id))return;
 displayed=s.id;
 strip??=new SocialTracker();return strip.render({force:true});
}
let writes=Promise.resolve();
function change(id,fn){
 const job=writes.then(async()=>{
  const s=social();guard(gm()&&s?.active&&s.id===id,'Social encounter changed.');
  const patch=fn(s);
  if(patch)await saveSocial({...s,...patch,version:(s.version||0)+1});
 });
 writes=job.catch(()=>{});return job;
}
const addSocial=(id,ids)=>change(id,s=>({ids:[...new Set([...s.ids,...ids])]}));
function socialMove(a,op,d,u){
 const validate=s=>{
  guard(s?.active&&s.id===d.id&&s.phase!=='prepare'&&(s.version||0)===d.version&&s.ids.includes(a.uuid),'Turn changed.');
  guard(u.isGM||(a.system.role==='pc'&&a.testUserPermission(u,'OWNER')),'Not your character.');
 };
 if(op==='check')return once('socialRoll',async()=>{
  const s=social();validate(s);guard(u.isGM||u.viewedScene===canvas.scene.id,'Wrong scene.');
  guard(s.speaker===a.uuid&&(!d.target||(s.ids.includes(d.target)&&d.target!==a.uuid)),'Select another participant on your turn.');
  const previous=record43(a)?.id;await speak(a,s,d,u);
  if(record43(a)?.stage==='complete'&&record43(a)?.id!==previous)await change(s.id,v=>v.version===s.version?{}:null);
 });
 return change(d.id,s=>{
  validate(s);guard(!locks.has('socialRoll')&&!pending(a),'Resolve the social check first.');
  guard(!s.speaker||s.speaker===a.uuid,'Another speaker is active.');
  guard(!s.done?.includes(a.uuid),'Already acted.');
  return {...history(s),speaker:s.speaker?'':a.uuid,done:s.speaker?[...(s.done||[]),a.uuid]:s.done||[]};
 });
}
const history=s=>({history:[...(s.history||[]).slice(-29),{speaker:s.speaker||'',done:s.done||[],round:s.round||1}]});
async function socialControl(s,op,id){
 guard(social()?.active&&social().id===s.id,'Encounter changed.');
 if(op==='join'||op==='search'){
  const single=!gm(),rows=roster().filter(a=>!s.ids.includes(a.uuid)&&(!single||canAct(a)));
  const d=await participants(rows,{title:single?'Join social encounter':'Add participants',single});
  if(!d)return;
  return single?send(resolve(d.who[0]),'join',{id:s.id}):addSocial(s.id,d.who);
 }
 if(op==='turn'||op==='check'){
  const a=resolve(op==='turn'?id:s.speaker);guard(a&&canAct(a),'Choose your speaker first.');
  const data={id:s.id,version:s.version||0};
  if(op==='check'&&!gm())return once('localSocial43',async()=>{
   guard(s.speaker===a.uuid,'Choose your speaker first.');
   const input=await socialForm43(a,s,id);
   if(!input)return;
   guard(social()?.id===s.id&&social().version===s.version&&social().speaker===a.uuid,'Turn changed.');
   return send(a,op,{...data,input});
  });
  return send(a,op,{...data,target:op==='check'?id:null});
 }
 guard(gm());
 if(op==='request')return requestEffect('social');
 if(op==='selected')return addSocial(s.id,canvas.tokens.controlled.map(t=>t.actor).filter(a=>isGenesysActor(a)).map(a=>a.uuid));
 if(op==='end'&&s.phase!=='prepare'&&!await form('End social encounter','Offer strain recovery?','End'))return;
 await change(s.id,v=>{
  guard((s.version||0)===(v.version||0),'Encounter changed.');
  guard(!locks.has('socialRoll')&&!cast(v).some(pending),'Resolve pending social checks first.');
  if(op==='remove'&&v.phase==='prepare')return {ids:v.ids.filter(x=>x!==id)};
  if(op==='end')return {active:false};
  if(op==='start'){guard(cast(v).length>=2,'Add at least two participants.');return {phase:'live'}}
  if(op==='next'&&complete(v))return {...history(v),round:(v.round||1)+1,done:[]};
  if(op==='undo'&&v.history?.length)return {...v.history.at(-1),history:v.history.slice(0,-1)};
 });
 if(op==='end'&&s.phase!=='prepare')await recovery(cast(s),'social:'+s.id,true);
}
async function startSocial(){
 await saveSocial({id:foundry.utils.randomID(),active:true,phase:'prepare',speaker:'',round:1,done:[],history:[],version:0,ids:[]});
}
async function encounter(){
 const k=await choose('Genesys Encounter','Choose an encounter type.',[['combat','Combat'],['social','Social']]);
 if(k==='combat')return game.genesysVtt.encounter.open();
 if(k==='social')return social()?.active?showSocial(true):startSocial();
}
// Requests are derived from participants, never from selected map tokens.
function effectRoster(mode='combat',wanted=''){
 if(!gm()||!canvas.scene)return null;
 const scene=canvas.scene,s=mode==='social'?social():state();
 if(mode==='social'?!s?.active:!['collecting','active'].includes(s.status))return null;
 const id=mode==='social'?'social:'+s.id:s.status==='active'?scene.getFlag(S,'ruleEncounterId'):scene.getFlag(S,'preparedFear22');
 if(mode==='combat'&&s.status==='active'&&!id)return null;
 const key=scene.id+':'+(id||'prepare');
 const entries=mode==='social'?cast(s).map(actor=>({actor,side:actor.system.role==='pc'?'pc':'npc'})):
  s.entries.filter(e=>!e.encounterStatus||e.encounterStatus==='active').map(e=>({...e,actor:resolve(e.actorRef)})).filter(e=>e.actor);
 const sources=entries.filter(e=>e.side==='npc').map(e=>({...e,profile:terrifyingProfile(e.actor)})).filter(e=>e.profile);

 const marker=mode==='social'?'socialFear22':'terrifying20';
 const targets=entries.filter(e=>e.side==='pc').map(e=>e.actor).filter(a=>a.system.role==='pc'&&
  !game.genesysRunes?.terrorRuneImmune?.(a)&&eligible(a,sources).length&&a.getFlag(S,marker)!==key&&
  !a.getFlag(S,'fearChecks')?.some(r=>r.key===key));
 const jobs=[];
 if(targets.length)jobs.push({key,mode,marker,targets,sources:sources.filter(x=>targets.some(a=>eligible(a,[x]).length)),id:'fear',name:'Terrifying · Fear',kind:'fear',skill:'discipline'});
 // A GM-authored NPC ActiveEffect may declare a one-per-encounter skill check.
 for(const {actor} of entries.filter(e=>e.side==='npc'&&!e.actor.hasPlayerOwner)){
  for(const fx of Array.from(actor.effects?.contents??actor.effects??[])){
   const spec=fx.flags?.[S]?.encounterCheck;
   if(!spec||!fx.id||fx.disabled||fx.isSuppressed||fx.active===false||typeof spec.skill!=='string'||!Number.isInteger(spec.difficulty)||spec.difficulty<0||spec.difficulty>5)continue;
   const code=JSON.stringify([actor.uuid,fx.id,spec.skill,spec.difficulty]);
   const receipt=mode==='social'?'socialChecks22':'combatChecks22';
   const affected=entries.filter(e=>e.side==='pc').map(e=>e.actor).filter(a=>{
    const done=a.getFlag(S,receipt);
    return a.system.role==='pc'&&checkSkills(a).some(([k])=>k===spec.skill)&&!(done?.key===key&&done.ids?.includes(code));
   });
   if(affected.length)jobs.push({key,mode,marker:receipt,id:code,targets:affected,sources:[],name:actor.name+' · '+fx.name,kind:'skill',skill:spec.skill,difficulty:spec.difficulty});
  }
 }
 const job=wanted?jobs.find(j=>j.id===wanted):jobs[0];
 return job?{...job,choices:jobs.map((j,i)=>[String(i),j.name+' · '+j.targets.length+' pending']),jobs}:null;
}
const busy22=new Set();
function requestStatus(mode='combat'){
 const r=effectRoster(mode);
 return {available:!!r&&!busy22.has(mode),title:busy22.has(mode)?'Request in progress':r?r.choices.map(v=>v[1]).join(' / '):'No pending encounter checks'};
}
function refreshRequests(){
 if(!globalThis.canvas?.ready||!gm())return;
 for(const b of document.querySelectorAll('[data-effect22]')){
  const status=requestStatus(b.dataset.effect22);
  b.disabled=!status.available;b.title=status.title;
 }
}
async function requestEffect(mode='combat'){
 const r=effectRoster(mode);
 guard(r&&!busy22.has(mode),'No pending encounter checks.');
 busy22.add(mode);refreshRequests();
 try{
  const pick=r.jobs.length===1?'0':await choose('Pending checks','Choose an effect',r.choices.map(([i,v])=>['effect'+i,esc(v)]));
  if(!pick)return;
  const job=r.jobs[Number(pick.replace('effect',''))];
  if(job)await request(job.kind,null,job.sources,job.targets,job);
 }
 finally{busy22.delete(mode);refreshRequests()}
}
function pendingFor(a,o){
 const current=effectRoster(o.mode,o.effectId);
 if(o.kind==='skill')return current?.key===o.key&&current.targets.some(t=>t.uuid===a.uuid);
 const list=current&&current.key===o.key&&current.targets.some(t=>t.uuid===a.uuid)?eligible(a,current.sources):[];
 const stamp=arr=>arr.map(x=>x.actor.uuid+':'+x.profile.difficulty).sort().join('|');
 return list.length&&stamp(list)===stamp(eligible(a,o.sources));
}
function fearInScope(key,scene){
 if(!key)return true;
 const s=scene?.getFlag?.(S,'social20');
 return [scene?.getFlag?.(S,'ruleEncounterId'),scene?.getFlag?.(S,'preparedFear22'),s?.active&&'social:'+s.id].some(id=>id&&scene.id+':'+id===key);
}
function sync(){
 if(!globalThis.canvas?.ready||!game.genesysVtt)return;
 showSocial();refreshRequests();
}
for(const event of ['updateActor','createItem','updateItem','deleteItem','updateToken','updateUser','updateActiveEffect','createActiveEffect','deleteActiveEffect'])Hooks.on(event,refreshRequests);
Hooks.once('init',()=>{
 game.settings.register(S,'shortRest20',{name:'Recovery · Half & partial nights (house rules)',scope:'world',config:true,type:Boolean,default:false,hint:'Half restores half current strain rounded down. Partial restores GM-selected strain. Neither heals wounds.'});
 for(const key of ['night20','week20'])game.settings.register(S,key,{name:key,scope:'world',config:false,type:Number,default:1});
 game.keybindings.register(S,'treat20',{name:'Treat hovered character',editable:[{key:'KeyH'}],onDown:()=>{
 const t=canvas.tokens?.hover??canvas.tokens?.placeables?.find(t=>t.hover);if(!t?.visible||!t.actor||document.activeElement?.matches('input,textarea,select,[contenteditable=true]'))return false;
 run(()=>medical(t.actor));return true;
 }});
});
const api={encounter,request,requestStatus,requestEffect,overview,afterCombat,send,medical,fearDelta};
Hooks.once('ready',()=>{
 game.desk20=api;setTimeout(sync,900);
 document.addEventListener('click',e=>{
  if(e.target.closest('[data-all20]')){const ids=new Set(party().map(a=>a.uuid));for(const box of e.target.closest('.desk20').querySelectorAll('[name=who]'))box.checked=ids.has(box.value)}
 });
});

Hooks.on('renderCombatTracker',(_a,html)=>{
 const el=html?.querySelector?html:html?.[0],root=el?.querySelector('[data-genesys-encounter16]');
 if(root&&!el.querySelector('[data-social20]')){
 const b=document.createElement('button');b.dataset.social20='';b.type='button';b.textContent='Social Encounter';b.onclick=()=>run(()=>social()?.active?showSocial(true):gm()?startSocial():ui.notifications.info('No social encounter active.'));root.after(b);
 }
});
Hooks.on('updateScene',scene=>{if(scene.id===canvas.scene?.id)sync()});
Hooks.on('canvasReady',sync);
Hooks.on('canvasTearDown',()=>{strip?.close();strip=null;displayed=null;});
Hooks.on('profilesReady20',sync);

Hooks.on('updateActor',actor=>{
 if(strip?.rendered&&social()?.ids?.includes(actor.uuid)&&!socialFrame43){
  socialFrame43=requestAnimationFrame(()=>{socialFrame43=0;if(strip?.rendered)void strip.render({force:true})});
 }
});

Hooks.on('renderChatMessageHTML',(m,html)=>{
 if(['join','turn','check'].includes(m.flags?.[S]?.desk20?.kind)&&m.whisper?.length)html.style.setProperty('display','none','important');
});
