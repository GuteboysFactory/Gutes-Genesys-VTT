import {record45,begin45,pilot45} from './receipt45.js';
import {project44} from './delegate44.js';
import {buttonData39,resolve39,allowed39} from './critical39.js';
import {privateState34} from './visibility32.js';
import {state31} from './encounter31.js';
import {disarmable,setEquipment} from './equipment-state.js';
import {SYSTEM_ID as SID} from './constants.js';
import {uuidResolver} from './m1-platform.js';
import {sendNarrativeDice,listNarrativeDiceRecipients} from './narrative-dice-transfer-v1818.js';

const keys={positive:['advantage','triumph'],negative:['threat','despair']};
const names={advantage:'Advantage',triumph:'Triumph',threat:'Threat',despair:'Despair'};
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#039;");
const clone=x=>JSON.parse(JSON.stringify(x));
const count=n=>Number.isSafeInteger(n)&&n>0?n:0;
const icon=k=>'<img alt="" src="systems/genesys-vtt/assets/ui/narrative-'+k+'.svg">';
const current=m=>game.messages?.get?.(m.id)??m;
function read(m){
 const counter=m.flags?.[SID]?.counter44;
 if(!game.user.isGM&&counter?.delegate44===game.user.id&&m.flags?.[SID]?.player37?.controller37!==game.user.id)return counter;
 const r=privateState34(m)??m.flags?.[SID]?.player37??m.flags?.[SID]?.resolveV1
 if(!r?.targetKey34)return r
 const e=state31()?.entries?.find(x=>x.side==='npc'&&x.portraitKey31===r.targetKey34)
 return {...r,target:e?.actorRef??''}
}
const visible=m=>m.visible!==false&&m.isContentVisible!==false;
const gm=()=>game.user.isGM&&(!game.users?.activeGM||game.user.id===game.users.activeGM.id);
const author=m=>m.author?.id??m.user?.id??m.user;
const permitted=(m,side,s)=>visible(m)&&(side==='negative'&&read(m)?.delegate44?
 (read(m).delegate44===game.user.id||gm()&&(!game.users.get(read(m).delegate44)?.active||game.users.get(read(m).delegate44)?.viewedScene!==canvas.scene.id)):
 read(m)?.controller37?
 (side==='negative'?gm():game.user.id===read(m).controller37||gm()&&!game.users.get(read(m).controller37)?.active):
 (side==='negative'||s.pending?gm():author(m)===game.user.id&&(m.isOwner!==false)||gm()&&!game.users?.get?.(author(m))?.active));
const busy=new Set();

export function attachResolve(data,result,context){
 if(context.kind==="initiative")return data;
 const actor=context.actor??globalThis.game?.actors?.get?.(context.actorId);
 const r={title:context.title??'Check',actor:actor?.uuid??'',name:actor?.name??data.speaker?.alias??'Roll',
  target:context.target?.uuid??'',targetName:context.target?.name??'',mode:context.mode,armed:!!context.armed,dealt:!!context.dealt,kind:context.kind??'skill',hit:!!result.succeeded};
 for(const [side,list] of Object.entries(keys)){
  const left=Object.fromEntries(list.map(k=>{
   const n=count(result.net?.[k]),remaining=context.combat?.remaining?.[k]
   return [k,side==='positive'&&Number.isSafeInteger(remaining)?Math.min(n,count(remaining)):n]
  }));
  if(!Object.values(left).some(Boolean))continue;
  r[side]={left,rev:0,log:[],pending:null};
  if(side==='positive'&&context.combat)r[side].combat=clone(context.combat);
 }
 if(context.social43&&context.kind==='social')r.social43=context.social43;
 if(context.combat?.threshold39){
  r.positive??={left:{advantage:0,triumph:0},rev:0,log:[],pending:null,combat:clone(context.combat)};
  r.positive.jobs39=[-1];
 }
 if(!r.positive&&!r.negative)return data;
 return {...data,flags:{...data.flags,[SID]:{...data.flags?.[SID],resolveV1:r}}};
}
function summary(side,left,icons=false){
 return keys[side].filter(k=>left[k]>0).map(k=>(icons?icon(k):'')+count(left[k])+' '+names[k]).join(' · ');
}
function suggestions(r,positive){
 if(r.kind==='combat'||r.kind==='weapon')return positive?['Spot a weak point','Find a way out','Turn the tide']:['Reinforcements','Environmental hazard','Position revealed'];
 if(r.kind==='magic')return positive?['Unexpected insight','Useful side effect','Discover a magical trace']:['Unwanted attention','Unstable magic','A visible magical trace'];
 if(r.kind==='initiative')return positive?['Spot cover','Notice an opening']:['Bad starting position','Alert nearby enemies'];
 if(/charm|coercion|deception|negotiation|leadership|social/i.test(r.title))return positive?['Learn a motivation','Gain a contact','Make a good impression']:['Cause offence','Reveal a secret','Escalate the dispute'];
 if(/stealth|skulduggery/i.test(r.title))return positive?['Find a shortcut','Discover a hidden entrance']:['Leave a trace','Attract attention'];
 if(/perception|investigation|vigilance/i.test(r.title))return positive?['Find another clue','Notice a danger']:['Leave evidence','Lose valuable time'];
 return positive?['Save time','Learn something useful','Create an opportunity']:['Lose time','Draw attention','Create a new obstacle'];
}
import {applyBlade48} from './blade48.js';
import {validStrike50} from './artifact50.js';
import {protectedActor50} from './protected50.js';
export function choices(r,side,s,actor,target){
 const pos=side==='positive',[common,rare]=keys[side],left=s.left,c=s.combat,out=[];
 const add=(id,label,cost,tip='',extra={})=>{
  const pay=Object.entries(cost).filter(([k,n])=>n>0&&n<=left[k]);
  const costs=Object.entries(cost).filter(([,n])=>n>0);
  const limit=['heal','strain','ally','next','setback','enemy','penalty'].includes(id)||extra.note?Infinity:1;
  out.push({id,label,pay,costs,tip,limit,...extra});
 };
 const price=n=>({[common]:n,[rare]:1});
 const manual='Manual · Record the choice in Effects.';
 const fight=r.kind==='combat'||r.kind==='weapon';
 if(!pos&&r.delegate44){
  add('strain','Opponent suffers 1 strain',price(1),'Apply to the acting character.');
  if(fight){
   add('loss','Lose a maneuver benefit',price(1),manual);
   add('counter','Take a free maneuver',price(2),manual);
   add('enemy','Gain a Boost',price(2),'For your next check.');
   add('prone','Opponent falls prone',price(3),'Apply Prone.');
   add('damage44','Weapon complication',{despair:1},manual);
  }
  add('penalty44','Opponent gets a Setback',price(2),'Next check.');
  add('hard','Upgrade opponent difficulty',{despair:1},manual);
  for(const label of suggestions(r,false))add('note-'+label,label,['Reinforcements','Environmental hazard'].includes(label)?price(3):price(1),manual,{note:true});
  add('note-Custom consequence','Custom consequence',price(1),manual,{note:true});
  return out;
 }
 const strain=actor?.system?.strain;
 if(pos&&strain&&actor?.isOwner!==false&&!['minion','rival'].includes(actor.system.role))
  add('heal','Recover 1 strain',price(1),'Remove one strain from '+actor.name+'.');
 if(pos&&r.social43&&r.hit)add('remark43','Critical remark',{advantage:r.social43.cost,triumph:1},'Inflict 5 additional strain before mitigation.',{limit:Infinity});
 if(pos&&actor&&fight){
  add('next','Boost next ally',price(1),'Choose the next ally to act. Adds a Boost to their next check.',{pick:'next'});
  add('ally','Give an ally a Boost',price(2),'Choose any ally, including yourself.',{pick:'ally'});
 }
 if(pos&&c){
  if(c.hit&&c.blade48){
   const opt={auto:true,divine48:true,reason:c.blade48.used?'Divine flame already used':''};
   const allows=id=>c.blade48.allowed?.includes(id)&&(!game.user.isGM||validStrike50(c,actor,target,id));
   if(allows('flames48'))add('flames48','Flames Within',{triumph:1},'Double only net success damage. Choose this or Burning Judgment.',opt);
   if(allows('judgment48'))add('judgment48','Burning Judgment',{triumph:1},'Inflict Burn 1 instead of doubling success damage.',opt);
   if(allows('radiance48'))add('radiance48','Radiance of Iomedae',{advantage:2},'Blind opponents. GM chooses targets and duration.',{auto:true,reason:c.blade48.blind?'Already used':''});
  }
  for(const [i,crit] of [c.critical,...(c.extraCriticals??[])].entries()){
   if(!crit)continue;
   add('crit'+i,i?(crit.label+' · Critical Injury'):'Critical Injury',{advantage:crit.rating,triumph:1},
    crit.targetRole==='minion'?'Remove one minion.':'Roll one Critical Injury. Each extra activation adds +10.',{critical:i,reason:crit.resolved?'Already resolved':!crit.eligible?'Requires a hit that deals damage past soak':''});
  }
  for(const q of c.unavailableQualities??[]){
   add('locked-'+q.id,'Activate '+q.label,{advantage:q.advantageCost,triumph:1},'',{reason:c.hit?'Requires a missed attack':'Requires a successful hit'});
  }
  for(const q of c.activeQualities??[]){
   const effect=q.effectId??q.id;
   const uses=c.spends.filter(x=>(x.optionId??x.qualityId)===q.id).length;
   const limit=effect==='linked'?q.rank-uses:effect==='sunder'?Infinity:1-uses;
   const auto=['linked','sunder','stun','secondary-hit','burn','knockdown','disorient','ensnare','concussive','npc-rider'].includes(effect);
   add('quality-'+q.id,'Activate '+q.label,{advantage:q.advantageCost,...(q.triumphAllowed===false?{}:{triumph:1})},auto?'Apply to the selected target.':manual,{quality:q.id,auto,limit,pick:effect==='sunder'?'item':null});
  }
 }
 if(pos&&fight){
  if(actor&&target)add('setback','Setback on target',price(2),'Add a Setback to the target’s next check.');
  const turn=globalThis.canvas?.scene?.getFlag?.(SID,'initiativeState');
  add('move','Free maneuver',price(2),'Respect the two-maneuver limit. '+manual,{reason:turn?.activeActorRef===r.actor&&turn?.turn?.maneuversUsed>=2?'Maneuver limit reached':''});
  add('guard','Gain +1 defense',price(3),'Choose melee or ranged until the end of your next turn. '+manual);
  add('cover','Negate target defense',price(3),'Until the end of the round. '+manual);
  add('ignore','Ignore environmental penalties',price(3),manual);
  if(r.target)add('drop','Disarm',price(3),'Choose a held weapon. Picking it up costs a maneuver.',{pick:'weapon',auto:true});
  if(c?.hitProfile||c?.canDestroy37)add('destroy','Destroy equipment',{triumph:2},manual,{reason:c.hit&&r.dealt?'':'Requires a damaging hit'});
 }
 if(!pos){
  if(actor&&strain&&!['minion','rival'].includes(actor.system.role))add('strain','Suffer 1 strain',price(1),'Add one strain to '+actor.name+'.');
  if(fight){
   add('loss','Lose a maneuver benefit',price(1),manual);
   add('counter','Enemy takes a free maneuver',price(2),manual);
   if(target&&actor)add('enemy','Boost the target',price(2),'Give the target a Boost on their next check.');
   if(actor)add('prone','Fall prone',price(3),'Apply the Prone condition to '+actor.name+'.',{reason:actor.system.conditions?.some(c=>c.active!==false&&c.conditionId==='prone')?'Already prone':''});
   if(r.mode==='ranged')add('ammo','Run out of ammunition',{despair:1},manual);
   if(r.mode==='melee'&&r.armed)add('damage','Damage equipment',{despair:1},manual);
  }
  if(actor)add('penalty','Setback on next check',price(2),'Add a Setback to the active character or an ally.',{pick:'ally'});
 }
 if(pos&&r.kind==='initiative')add('start','Free maneuver before combat',{triumph:1},manual);
 if(pos)add('upgrade','Upgrade next allied check',{triumph:1},manual);
 add('hard',pos?'Upgrade target difficulty':'Upgrade next difficulty',{[rare]:1},manual);
 for(const label of [...suggestions(r,pos),'Custom consequence']){
  const major=['Turn the tide','Reinforcements','Environmental hazard'].includes(label);
  add('note-'+label,label,major?{[rare]:1,[common]:3}:price(1),'Describe the outcome agreed at the table.',{note:true});
 }
 return out;
}

async function actorFor(id){
 if(!id)return null;
 try{return await uuidResolver()?.(id)??game.actors?.get?.(id.replace(/^Actor\./,''))??null}catch{return null}
}
function select(label,values,key){
 return '<label>'+esc(label)+'<select name="'+key+'">'+values.map(([k,v])=>'<option value="'+esc(k)+'">'+esc(v)+'</option>').join('')+'</select></label>';
}
function eligibleRecipients(r){
 const scene=globalThis.canvas?.scene;
 const state=scene?.getFlag?.(SID,'initiativeState');
 const active=state?.status==='active'&&state.entries?.find(e=>e.actorRef===r.actor);
 return listNarrativeDiceRecipients().filter(a=>a.uuid!==r.target&&
  (game.user.isGM||game.actors?.get?.(a.id)?.visible||a.isOwner)&&
  (!active||state.entries.some(e=>e.actorRef===a.uuid&&e.side===active.side&&e.encounterStatus==='active'&&!e.pendingRoll)));
}
export function parseNarrative(text,r){
 const hits=Array.from(text.matchAll(/([+−-])\s*1\s*(boost|setback)\b/gi));
 if(!hits.length)return null;
 const [,sign,kind]=hits[0],die=kind.toLowerCase();
 if(hits.length!==1||sign!=='+'&&die!=='setback')return {error:'Use one command per note (+1 Boost, +1 Setback or −1 Setback).'};
 const attack=/\b(?:nästa\s+(?:attack|anfall|motattack)|next\s+attack|attack\s+(?:mot|against))\b/i.test(text);
 const vs=attack&&r.target&&/\b(?:mot|against|vs)\b/i.test(text);
 const self=/\b(?:mig|jag|me|myself|self)\b/i.test(text);
 const mentions=r.targetName&&text.toLowerCase().includes(r.targetName.toLowerCase().split(' ')[0]);
 return {die,count:sign==='+'?1:-1,recipient:r.target&&!vs&&!self&&(mentions||die==='setback'&&sign==='+')?r.target:r.actor,when:die==='boost'&&/session|spelmöte/i.test(text)?'session':die==='boost'&&/any time|anytime|när som helst/i.test(text)?'any':vs?'target':attack?'attack':'check'};
}
const promptText='Describe the narrative outcome agreed upon with your GM.\n\nOptional: Include +1 Boost, +1 Setback or −1 Setback in the text to automatically apply a mechanical effect.';
function dialog(m,r,side,state,actor,target,rows,tab){
 const pending=state.pending,negative=side==='negative',id='resolve-'+foundry.utils.randomID();
 const items=Array.from(target?.items??[]).filter(i=>['weapon','armor','implement'].includes(i.type)&&i.system.equipped&&!i.system.qualities?.some(q=>q.id==='reinforced'));
 const recipients=eligibleRecipients(r);
 const people=[...new Map([actor,target,...recipients].filter(a=>a?.uuid).map(a=>[a.uuid,a.name])).entries()];
 const portrait=a=>a?.img?'<img alt="" src="'+esc(a.img)+'">':'';
 const drafts=[],controller=new AbortController();
 const left=except=>{
  const pool={...state.left};
  for(const a of drafts)if(a!==except)pool[a.k]-=a.n*a.mult;
  return pool;
 };
 const reason=x=>{
  if(x.divine48&&drafts.some(a=>['flames48','judgment48'].includes(a.id)))return 'Choose only one divine flame';
  if(x.reason)return x.reason;
  if(x.id==='heal'&&drafts.filter(a=>a.id==='heal').length>=Number(actor.system.strain.value))return 'No strain left to recover';
  if(x.pick==='next'&&!recipients.some(a=>a.uuid!==r.actor))return 'No eligible ally';
  if(x.pick==='ally'&&!recipients.length)return 'No eligible recipient';
  if((gm()||r.controller37)&&x.pick==='weapon'&&!disarmable(target).length)return 'No held weapon';
  if((gm()||r.controller37)&&x.pick==='item'&&!items.length)return 'No eligible equipment';
  if(drafts.filter(a=>a.id===x.id).length>=(x.limit??1))return 'Already selected';
  if(!x.pay.some(([k,n])=>n<=left()[k]))return 'Not enough symbols remaining';
  return '';
 };
 const content=`<section class="gr-window ${negative?'gr-red':''}" id="${id}">
 <div class="gr-heading">${portrait(actor)}<div><b>${esc(r.name)}${r.targetName?' → '+esc(r.targetName):''}</b><small>${esc(r.title)}</small></div>${portrait(target)}</div>
 <div class="gr-balance" aria-live="polite"></div><div class="gr-tabs">${pending?'Player request · GM review':'<button type="button" data-tab="actions">Actions</button><button type="button" data-tab="narrative">Narrative</button>'}</div>
 <div class="gr-list"></div><div class="gr-choices"></div><small class="gr-after"></small></section>`;
 function drawList(root){
  const list=root.querySelector('.gr-list'),top=list.scrollTop;
  for(const b of root.querySelectorAll('[data-tab]'))b.setAttribute('aria-pressed',String((b.dataset.tab==='narrative')===tab));
  list.innerHTML=pending?'':rows.map((x,i)=>{
   if(!!x.note!==tab)return '';
   const why=reason(x),active=drafts.some(a=>a.id===x.id);
   const costs=x.costs.filter(([k])=>state.left[k]>0);
   return '<button type="button" class="gr-row" data-row="'+i+'" title="'+esc(why||x.tip)+'" aria-disabled="'+!!why+'" aria-pressed="'+active+'"><span>'+esc(x.label)+'</span><b>'+(costs.length?costs:x.costs).map(([k,n])=>n+' '+names[k]).join(' / ')+'</b></button>';
  }).join('');
  list.scrollTop=top;
 }
 function preview(el,a){
  const node=el.querySelector('.gr-preview');
  if(!node)return;
  const effect=negative&&r.delegate44?null:parseNarrative(a.note,r);
  if(!effect||effect.error){node.textContent=effect?.error??'';a.effect=null;return}
  if(a.effect&&a.effect.die===effect.die&&a.effect.count===effect.count){
   if(a.manualRecipient)effect.recipient=a.effect.recipient;
   if(a.manualWhen)effect.when=a.effect.when;
  }
  a.effect=effect;
  node.innerHTML='<b>'+(effect.count>0?'+1':'−1')+' '+(effect.die==='boost'?'Boost':'Setback')+'</b>'+
   select('Recipient',people,'to')+select('When',[['check','Next check'],['attack','Next attack'],...(effect.die==='boost'&&effect.count===1?[['session','Once this session'],['any','Once any time']]:[]),...(r.target?[['target','Attack vs '+r.targetName]]:[])],'when');
  node.querySelector('[name=to]').value=effect.recipient;
  node.querySelector('[name=when]').value=effect.when;node.querySelector('[name=when]').title=node.querySelector('[name=when]').selectedOptions[0]?.textContent??'';
 }
 function editor(el,a){
  const x=rows.find(x=>x.id===a.id),available=left(a);
  const fields=[];
  const pay=x.label==='Custom consequence'?keys[side].flatMap(k=>Array.from({length:Math.min(100,count(available[k]))},(_,i)=>[k,i+1])):x.pay.filter(([k,n])=>available[k]>=n);
  if(!pending&&pay.length>1)fields.push(select('Spend',pay.map(([k,n])=>[k+'-'+n,n+' '+names[k]]),'pay'));
  if(!pending&&x.critical!==undefined&&target?.system.role!=='minion'&&available[a.k]>=a.n*2)
   fields.push(select('Activations',Array.from({length:Math.min(20,Math.floor(available[a.k]/a.n))},(_,i)=>[i+1,(i+1)+' × '+a.n+' '+names[a.k]+' (+'+i*10+')']),'mult'));
  if(x.pick==='weapon'&&(gm()||r.controller37))fields.push(select('Held weapon',disarmable(target).map(i=>[i.id,i.name]),'item'));
  if(x.pick==='item'&&(gm()||r.controller37))fields.push(select('Equipment',items.map(i=>[i.id,i.name]),'item'));
  if(['ally','next'].includes(x.pick))fields.push(select('Recipient',recipients.filter(t=>x.pick!=='next'||t.uuid!==r.actor).map(t=>[t.uuid,t.name]),'recipient'));
  if(x.note)fields.push('<textarea maxlength="500" rows="5" aria-label="Narrative" placeholder="'+esc(negative&&r.delegate44?"Describe the agreed consequence. Use Actions for dice.":promptText)+'"></textarea><div class="gr-preview"></div>');
  else fields.push('<small>'+esc(x.tip) +(!r.controller37&&needsGM(x,target)?' · GM applies this effect.':'')+'</small>');
  el.innerHTML='<div class="gr-picked"><strong>'+esc(x.label)+'</strong><b>'+a.n*a.mult+' '+names[a.k]+'</b>'+(pending?'':'<button type="button" data-remove aria-label="Remove '+esc(x.label)+'">×</button>')+'</div>'+fields.join('');
  for(const box of el.querySelectorAll('select')){
   if(box.name==='pay')box.value=a.k+'-'+a.n;
   else if(a[box.name]!=null)box.value=a[box.name];
   else a[box.name]=box.value;
  }
  if(x.note){el.querySelector('textarea').value=a.note;preview(el,a)}
 }
 function valid(a){
  const x=rows.find(x=>x.id===a.id);
  if(!x||x.reason||x.label==='Custom consequence'&&!a.note.trim()||(gm()||r.controller37)&&['item','weapon'].includes(x.pick)&&!a.item||['ally','next'].includes(x.pick)&&!a.recipient)return false;
  const e=parseNarrative(a.note,r);
  return !e||!e.error&&a.effect&&people.some(([id])=>id===a.effect.recipient);
 }
 function refresh(root,rebuild=true){
  const pool=left(),rest=summary(side,pool);
  root.querySelector('.gr-balance').innerHTML=rest?summary(side,pool,true)+' remaining':'None left';
  if(rebuild){
   const area=root.querySelector('.gr-choices');
   area.replaceChildren();
   drafts.forEach((a,i)=>{const el=document.createElement('div');el.className='gr-detail';el.dataset.index=i;area.append(el);editor(el,a)});
  }
  drawList(root);
  const ok=drafts.length&&drafts.every(valid)&&!Object.values(pool).some(n=>n<0);
  root.querySelector('.gr-after').textContent=!drafts.length?'Choose one or more effects.':!ok?'Complete the selections above.':rest&&!pending?'Confirm leaves '+rest+' unused.':'Selected effects · '+drafts.length;
  const form=root.closest('form')??root.closest('.application');
  const confirm=form?.querySelector('[data-action="confirm"]');if(confirm)confirm.disabled=!ok;
  const skip=form?.querySelector('[data-action="skip"]');if(skip)skip.hidden=!!drafts.length&&!pending;
 }
 function event(e){
  const root=e.target.closest?.('.gr-window');if(root?.id!==id)return;
  const el=e.target.closest('.gr-detail'),index=Number(el?.dataset.index),a=drafts[index];
  if(e.type==='click'){
   const b=e.target.closest('button');if(!b||pending)return;
   if(b.dataset.tab){tab=b.dataset.tab==='narrative';root.querySelector('.gr-list').scrollTop=0;drawList(root);return}
   if(b.hasAttribute('data-remove'))drafts.splice(index,1);
   else if(b.dataset.row!=null){
    const x=rows[Number(b.dataset.row)];if(reason(x))return;
    const [k,n]=x.pay.find(([k,n])=>left()[k]>=n);
    drafts.push({id:x.id,k,n,mult:1,note:''});
   }else return;
   refresh(root);root.querySelector('.gr-choices').scrollTop=99999;
  }else if(a&&e.type==='input'&&e.target.tagName==='TEXTAREA'){
   a.note=e.target.value;preview(el,a);refresh(root,false);
  }else if(a&&e.type==='change'&&e.target.tagName==='SELECT'){
   const {name,value}=e.target;
   if(name==='pay'){const [k,n]=value.split('-');Object.assign(a,{k,n:Number(n),mult:1})}
   else if(name==='mult')a.mult=Number(value);
   else if(name==='to'){a.effect.recipient=value;a.manualRecipient=true}
   else if(name==='when'){a.effect.when=value;a.manualWhen=true}
   else a[name]=value;
   refresh(root);
  }
 }
 for(const type of ['click','change','input'])document.addEventListener(type,event,{signal:controller.signal});
 const buttons=[{action:'later',label:'Later',callback:()=>null},
  {action:'skip',label:pending?'Return to player':'Skip Remaining',callback:()=>({skip:true})},
  {action:'confirm',label:'Confirm',callback:()=>drafts.length&&drafts.every(valid)?{batch:clone(drafts)}:null}];
 const setup=()=>{const root=document.getElementById(id);if(root){
  if(pending&&rows.some(x=>x.id===pending.id))drafts.push({...pending,note:''});
  refresh(root);
 }};
 const observer=new MutationObserver(()=>{if(document.getElementById(id)){observer.disconnect();setup()}});
 observer.observe(document.body,{childList:true,subtree:true});
 return foundry.applications.api.DialogV2.wait({window:{title:'Resolve · '+(gm()?'GM':'Player')},position:{width:520},content,buttons,rejectClose:false})
 .finally(()=>{controller.abort();observer.disconnect()});
}

function needsGM(x,target){
 return !gm()&&(x.auto||x.critical!==undefined&&!target?.isOwner);
}
async function apply(m,r,side,state,x,a,actor,target){
 const {k,n,mult}=a;
 if(!x.pay.some(([sym,cost])=>sym===k&&(cost===n||x.label==='Custom consequence'&&Number.isInteger(n)&&n>0))||!Number.isSafeInteger(mult)||mult<1||mult>20||
   (mult>1&&(x.critical===undefined||target?.system.role==='minion'))||state.left[k]<n*mult)throw Error('Result cost changed.');
 if(needsGM(x,target)){
  state.pending={id:x.id,k,n,mult,label:x.label};return;
 }
 const c=state.combat;
 let text=x.label;
 if(protectedActor50(actor)&&['heal','strain','prone'].includes(x.id)){
  // The actual resource and condition data is Vault-owned, never the placeholder.
  state.left[k]-=n*mult;
  if(c)c.remaining={...state.left};
  state.pending=null;state.log.push(n*mult+' '+names[k]+' - '+text+' (GM manual private state)');
  return;
 }
 if(protectedActor50(target)&&(x.critical!==undefined||x.quality||x.id==='drop'||x.divine48||x.id==='radiance48'))throw Error('Protected target: resolve against the private GM reference.');
 if((x.divine48||x.id==='radiance48')&&author(m)!==game.user.id)throw Error('Use a GM-authorized combat roll.');
 if(x.divine48||x.id==='radiance48')text+=' · '+await applyBlade48(state,x.id,actor,target);
 else if(x.id==='penalty44'){
  await sendNarrativeDice(actor.uuid,actor.uuid,'setback',1);
 }else if(x.id==='remark43'){
  await (await import('./social43.js')).remark43(r,state,target);
 }else if(x.id==='drop'){
  const weapon=disarmable(target).find(i=>i.id===a.item);
  if(!gm()||!weapon)throw Error('Select a held weapon.');
  await setEquipment(target,weapon,'drop');
  text+=' · '+weapon.name;
 }else if(x.note){
  if(x.label==='Custom consequence'&&!a.note)throw Error('Enter a consequence.');
  if(a.note)text+=' — '+a.note.slice(0,500);
  const effect=parseNarrative(a.note,r);
  if(effect){
   const {recipient,when}=a.effect??{};
   if(effect.error||!actor||![r.actor,r.target,...eligibleRecipients(r).map(t=>t.uuid)].includes(recipient)||!['check','attack','target','session','any'].includes(when)||['session','any'].includes(when)&&(effect.die!=='boost'||effect.count!==1)||when==='target'&&!r.target)throw Error('Check the narrative effect.');
   const to=await actorFor(recipient);if(!to)throw Error('Recipient unavailable.');
   await sendNarrativeDice(actor.uuid,to.uuid,effect.die,effect.count,{reserve44:when,attackOnly:['attack','target'].includes(when),against:when==='target'?r.target:''});
   text+=' · '+(effect.count>0?'+1':'−1')+' '+effect.die+' → '+to.name+' · '+(when==='session'?'once this session':when==='any'?'once any time':when==='check'?'next check':when==='attack'?'next attack':'next attack against '+r.targetName);
  }
 }else if(x.critical!==undefined||x.quality){
  if(!target)throw Error('Original target unavailable.');
  const lib=await import('./narrative-spend-service.js');
  c.remaining={...state.left};
  if(x.critical!==undefined){
   const critical=x.critical?c.extraCriticals[x.critical-1]:c.critical;
   for(let i=0;i<mult;i++)if(!lib.addCriticalSpend(c,k,critical))throw Error('Critical unavailable.');
   if(c.card39&&critical.targetRole!=='minion'){
    (state.jobs39??=[]).push(x.critical);
    text+=' · Roll pending';
   }else{
   const injury=await lib.applyPendingCritical(target,{...c,critical});
   if(!injury)throw Error('Critical unavailable.');
   text+=' · '+lib.criticalSummary(critical);
   if(!x.critical&&game.genesysTerrinothTalents?.impalingStrike)await game.genesysTerrinothTalents.impalingStrike(actor,target,c);
   }
  }else{
   if(!lib.addQualitySpend(c,x.quality,k))throw Error('Quality unavailable.');
   if(x.auto){
    state.combat=await game.genesysQualityEffects.applyQualityEffect(target,c,c.spends.at(-1),{itemId:a.item});
    const spent=state.combat?.spends?.at(-1);
    if(spent?.conditionImmune)text+=' · immune';
    else if(spent?.saveSucceeded)text+=' · resisted';
    else if(spent?.pending)text+=' · resolution pending (GM follow-up; do not roll again)';
    else if(spent?.qualityId==='npc-rider'&&spent.conditionId)text+=' · '+spent.conditionId;
   }
   else text+=' · manual';
  }
 }else if(x.id==='prone'){
  const {addActorCondition}=await import('./condition-service.js');
  await addActorCondition(actor,'prone',{sourceId:'resolve:'+m.id});
 }else if(x.id==='heal'||x.id==='strain'){
  if(!actor||!actor.isOwner&&!gm())throw Error('Actor ownership required.');
  const track=x.id==='strain'&&['rival','minion'].includes(actor.system.role)?'wounds':'strain';
  const value=Number(actor.system[track].value)+(x.id==='heal'?-1:1);
  if(!Number.isInteger(value)||value<0)throw Error('Strain changed.');
  await actor.update({['system.'+track+'.value']:value});
 }else if(['ally','next','setback','enemy','penalty'].includes(x.id)){
  const recipient=x.pick?await actorFor(a.recipient):target;
  if(!actor||!recipient||x.pick&&!eligibleRecipients(r).some(a=>a.uuid===recipient.uuid)||x.pick==='next'&&recipient.uuid===actor.uuid||x.pick&&recipient.uuid===r.target)throw Error('Choose an eligible recipient.');
  await sendNarrativeDice(actor.uuid,recipient.uuid,['penalty','setback'].includes(x.id)?'setback':'boost',1);
  text+=' → '+recipient.name;
 }else text+=' · manual';
 state.left[k]-=n*mult;
 if(state.combat)state.combat.remaining={...state.left};
 state.pending=null;
 state.log.push(n*mult+' '+names[k]+' → '+text);
}
function blocked(m){
 const api=game.modules?.get?.('adventurers-tome')?.api?.diceTable;
 const key=m.flags?.['adventurers-tome']?.[api?.flag]?.key;
 return key&&api?.isStageActive?.(m,key);
}
async function open(m,side,html){
 const lock=m.id+':'+side;
 if(busy.has(lock))return;
 busy.add(lock);
 let tab=false;
 try{
  {
   m=current(m);
   const r=read(m),s=r?.[side];
   if(!s||!permitted(m,side,s)||blocked(m)||!summary(side,s.left))return;
   const actor=await actorFor(r.actor),target=await actorFor(r.target);
   if(!gm()&&r.actor&&!actor?.isOwner)throw Error('Actor ownership required.');
   const rows=choices(r,side,s,actor,target);
   const a=await dialog(m,r,side,s,actor,target,rows,tab);
   if(!a)return;
   const live=game.messages.get(m.id),now=live&&read(live)?.[side];
   if(!now||now.rev!==s.rev||!permitted(live,side,now)||blocked(live))throw Error('Results changed. Reopen Resolve.');
   if(r.delegate44&&side==='negative'&&!gm()){
     if(!target?.isOwner)throw Error('Target ownership required.');
     return (await import('./initiative-service.js')).send37('spend37',target,{message:live.id,rev:now.rev,answer:a,counter44:true});
   }
   if(r.controller37&&!gm()){
     const {send37}=await import('./initiative-service.js');
     return await send37('spend37',actor,{message:live.id,rev:now.rev,answer:a});
   }
   await commit37(live,r,side,now,a,actor,target,html);
  }
 }catch(error){ui.notifications.warn(error.message)}finally{busy.delete(lock)}
}

async function click39(m,html){
 const lock=m.id+':positive';
 if(busy.has(lock))return;
 busy.add(lock);
 try{
  const live=current(m),r=read(live),s=r?.positive;
  if(!visible(live)||blocked(live))throw Error('Wait for the attack result.');
  const ticket=privateState34(live)?buttonData39(r):live.flags?.[SID]?.critical39;
  if(ticket&&!gm()){
   if(ticket.user!==game.user.id||!ticket.pending)throw Error('Roll unavailable.');
   const pc=await actorFor(ticket.pc);
   if(!pc?.isOwner)throw Error('Actor ownership required.');
   const {send37}=await import('./initiative-service.js');
   return await send37('spend37',pc,{message:live.id,rev:ticket.rev,roll39:true});
  }
  if(!s?.jobs39?.length||!(ticket?gm()&&allowed39(ticket):permitted(live,'positive',s)))throw Error('Roll unavailable.');
  const actor=await actorFor(r.actor),target=await actorFor(r.target);
  if(!privateState34(live)&&(!target?.isOwner||author(live)!==game.user.id))throw Error('Owner required.');
  await commit37(live,r,'positive',s,{roll39:true},actor,target,html);
 }catch(e){ui.notifications.warn(e.message)}finally{busy.delete(lock)}
}
export function paintResolve(m,html){
 const r=read(m)??(m.flags?.[SID]?.critical39?{}:null);
 if(!r||r.kind==='initiative'||!visible(m))return;
 const folds=html?.querySelector?.('.gv-outcome .gv-folds');
 if(!folds)return;
 const root=folds.parentElement;
 root.querySelector('.gr-controls')?.remove();
 folds.querySelector('.gr-history')?.remove();
 const controls=document.createElement('div');controls.className='gr-controls';
 const log=[];
 const ticket=privateState34(m)?buttonData39(r):m.flags?.[SID]?.critical39;
 if(ticket?.pending||r.positive?.jobs39?.length){
  const btn=document.createElement('button');btn.type='button';btn.className='gr-resolve gr-red';
  btn.dataset.roll39='1';
  btn.textContent='Roll for Critical Injury · d100';
  btn.disabled=ticket?!allowed39(ticket)||gm()&&!privateState34(m):!permitted(m,'positive',r.positive);
  btn.onclick=()=>void click39(m,html);
  const reason=document.createElement('div');
  reason.className='gr-critical-reason';
  const threshold=ticket?.threshold??(r.positive?.jobs39?.[0]===-1);
  const title=document.createElement('strong');
  title.textContent=threshold?'Wound Threshold exceeded':'Critical Injury activated via Resolve';
  const note=document.createElement('div');
  note.textContent=btn.disabled?'A Critical Injury roll is required.':'You must roll for a Critical Injury.';
  reason.append(title,note);
  // Keep the action out of the DOM until the attack has been revealed.
  const slot=document.createComment('critical action');
  controls.append(slot);
  const waiting=()=>blocked(m)||controls.closest('.at-dice-result-pending')||controls.closest('.gv-outcome')?.querySelector('.at-dice-roll-preview');
  function afterResult(){
   if(!slot.isConnected)return;
   if(waiting()){setTimeout(afterResult,100);return}
   setTimeout(()=>{
    if(!slot.isConnected)return;
    if(waiting())afterResult();
    else slot.replaceWith(reason,btn);
   },500);
  }
  setTimeout(afterResult,50);
 }
 for(const side of Object.keys(keys)){
  const s=r[side];if(!s)continue;
  log.push(...s.log);
  const label=summary(side,s.left,true);
  if(!label)continue;
  if(side==='negative'&&r.delegate44&&!permitted(m,side,s))continue;
  const btn=document.createElement('button');btn.type='button';
  btn.className='gr-resolve '+(side==='negative'?'gr-red':'');
  btn.disabled=!permitted(m,side,s);
  btn.dataset.side=side;
  btn.innerHTML=s.pending?'GM review · '+esc(s.pending.label):'Resolve · '+label;
  btn.addEventListener('click',()=>void open(m,side,html));
  controls.append(btn);
 }
 root.insertBefore(controls,folds);
 if(log.length){
  let effects=[...folds.querySelectorAll('details')].find(d=>d.querySelector('summary')?.textContent==='Effects');
  if(!effects){effects=document.createElement('details');effects.innerHTML='<summary>Effects</summary><div></div>';folds.append(effects)}
  const history=document.createElement('div');history.className='gr-history';
  history.innerHTML=log.map(t=>'<p>'+esc(t)+'</p>').join('');
  effects.querySelector('div').append(history);
 }
}
globalThis.Hooks?.on?.('renderChatMessageHTML',paintResolve);
globalThis.Hooks?.on?.('genesysPrivateRollRestored',paintResolve);

// Project only spend options. Never copy a combat snapshot or target profile to chat.
export function playerView37(r){
 const {actor,name,mode,armed,dealt,kind,hit,controller37,targetKey34,title,targetName}=r;
 const view={actor,name,mode,armed,dealt,kind,hit,controller37,title,targetName};
 if(r.social43)view.social43={cost:r.social43.cost};
 else if(targetKey34)view.targetKey34=targetKey34;
 else view.target=r.target;
 for(const side of ['positive','negative']){
  const s=r[side];if(!s)continue;
  const {left,rev,log}=s;
  const v=view[side]={left:{...left},rev,log:[...log],pending:null};
  const c=s.combat;
  if(!c||!summary(side,left))continue;
  const crit=t=>t&&({rating:t.rating,eligible:t.eligible,resolved:!!t.resolved,label:t.label});
  const qualities=list=>(list??[]).map(({id,label,effectId,rank,advantageCost,triumphAllowed})=>({id,label,effectId,rank,advantageCost,triumphAllowed}));
  v.combat={blade48:c.blade48?{used:!!c.blade48.used,blind:!!c.blade48.blind}:null,critical:crit(c.critical),extraCriticals:c.extraCriticals?.map(crit)??[],hit:c.hit,canDestroy37:!!c.hitProfile,
   activeQualities:qualities(c.activeQualities),unavailableQualities:qualities(c.unavailableQualities),spends:[]};
 }
 return view;
}
export async function spend37(actor,user,q,scene){
 const m=game.messages.get(q.message),r=m&&privateState34(m),s=r?.positive;
 if(q.counter44===true){
  const n=r?.negative,ans=q.answer;
  if(!gm()||!n||r.delegate44!==user.id||!user.active||user.viewedScene!==scene.id||r.target!==actor.uuid||!actor.testUserPermission(user,'OWNER')||
    r.scene37!==scene.id||!visible(m)||blocked(m)||q.rev!==n.rev||m.flags?.[SID]?.counter44?.negative?.rev!==n.rev||!summary('negative',n.left)||
    (r.social43?r.social43.encounter!==scene.getFlag(SID,'social20')?.id:r.encounter37!==(scene.getFlag(SID,'ruleEncounterId')??null)))throw Error('Response no longer available.');
  const source=await actorFor(r.actor);
  if(!source||source.uuid!==r.actor||!ans||ans.roll39||(!ans.skip&&(!Array.isArray(ans.batch)||!ans.batch.length||ans.batch.length>50)))throw Error('Invalid response.');
  const clean=ans.skip?{skip:true}:{batch:ans.batch.map(({id,k,n,mult,note})=>{
   if(typeof id!=='string'||(note&&(!id.startsWith('note-')||typeof note!=='string'||parseNarrative(note,r))))throw Error('Use a listed effect or a plain description.');
   return {id,k,n,mult,note};
  })};
  await commit37(m,r,'negative',n,clean,source,actor);return true;
 }
 if(q.roll39===true){
  const ticket=r&&buttonData39(r);
  if(!gm()||!ticket?.pending||ticket.user!==user.id||ticket.pc!==actor.uuid||ticket.rev!==q.rev||
   !visible(m)||blocked(m)||r.roll39.scene!==scene.id||r.roll39.encounter!==(scene.getFlag(SID,'ruleEncounterId')??null)||
   !actor.testUserPermission(user,'OWNER')||m.flags?.[SID]?.critical39?.rev!==q.rev)throw Error('Critical no longer available.');
  const source=await actorFor(r.actor),target=await actorFor(r.target);
  if(!source||!target||target.uuid!==r.target||source.uuid!==r.actor)throw Error('Target changed.');
  await commit37(m,r,'positive',s,{roll39:true},source,target);
  return true;
 }
 if(q.answer?.roll39)throw Error('Invalid selection.');
 if(!gm()||!s||m.flags?.[SID]?.player37?.positive?.rev!==s.rev||!visible(m)||blocked(m)||r.controller37!==user.id||r.actor!==actor.uuid||!actor.testUserPermission(user,'OWNER')||
  r.scene37!==scene.id||(r.social43?r.social43.encounter!==scene.getFlag(SID,'social20')?.id:r.encounter37!==(scene.getFlag(SID,'ruleEncounterId')??null))||
  s.rev!==q.rev||!summary('positive',s.left)||!m.flags?.[SID]?.player37)throw Error('Roll no longer available.');
 const target=await actorFor(r.target);
 if(!target||target.uuid!==r.target||r.targetKey34&&read(m).target!==r.target)throw Error('Target changed.');
 const a=q.answer;
 if(!a?.skip&&(!Array.isArray(a?.batch)||!a.batch.length||a.batch.length>100))throw Error('Invalid selection.');
 await commit37(m,r,'positive',s,a,actor,target);
 return true;
}
async function commit37(live,r,side,now,a,actor,target,html){
   if(!r.receipt45)return commitBody45(live,r,side,now,a,actor,target,html);
   const step=(a.roll39?'critical':'resolve')+'-'+side+'-'+now.rev;
   await record45(r.receipt45,'claim-'+side+'-'+now.rev);
   await record45(r.receipt45,step+'-start');
   await commitBody45(live,r,side,now,a,actor,target,html);
   await record45(r.receipt45,step+'-saved');
}
async function commitBody45(live,r,side,now,a,actor,target,html){
   const next=clone(now);
   const save=async()=>{
    next.rev++;
    if(privateState34(live,side,next)){
     const patch={};
     if(side==='negative'&&r.delegate44)patch['flags.'+SID+'.counter44.negative']=project44(next);
     if(r.controller37)patch['flags.'+SID+'.player37.'+side]=playerView37(privateState34(live))[side];
     if(side==='positive'&&live.flags?.[SID]?.critical39)patch['flags.'+SID+'.critical39']=buttonData39(privateState34(live));
     if(Object.keys(patch).length)await live.update(patch);
     if(html)paintResolve(live,html);
    }else if(live.flags?.[SID]?.resolveV1){
     await live.update({['flags.'+SID+'.resolveV1.'+side]:clone(next)});
    }else throw Error('Roll no longer available.');
   };
   if(a.roll39){await resolve39(r,next,actor,target);await save();return}
   const closeBalance=()=>{
    const rest=summary(side,next.left);
    if(rest)next.log.push('Unused · '+rest);
    for(const key of keys[side])next.left[key]=0;
    if(next.combat)next.combat.remaining={...next.left};
   };
   if(a.skip){
    if(next.pending){next.pending=null;next.queue=[]}
    else closeBalance();
    await save();return;
   }
   const budget={...next.left},requests=[],direct=[],seen=new Map();
   for(const choice of a.batch){
    const x=choices(r,side,next,actor,target).find(row=>row.id===choice.id);
    const {k,n,mult}=choice;
    if(!x||x.reason||now.pending&&now.pending.id!==x.id||!x.pay.some(([sym,cost])=>sym===k&&(cost===n||x.label==='Custom consequence'&&Number.isInteger(n)&&n>0))||
       !Number.isSafeInteger(mult)||mult<1||mult>20||mult>1&&(x.critical===undefined||target?.system.role==='minion')||!(budget[k]>=n*mult))throw Error('Option unavailable.');
    if(!keys[side].includes(k)||!Number.isSafeInteger(n)||n<1)throw Error('Invalid cost.');
    if(gm()&&x.pick==='weapon'&&!disarmable(target).some(i=>i.id===choice.item))throw Error('Held weapon changed.');
    if(gm()&&x.pick==='item'&&!Array.from(target.items).some(i=>i.id===choice.item&&['weapon','armor','implement'].includes(i.type)&&i.system.equipped&&!i.system.qualities?.some(q=>q.id==='reinforced')))throw Error('Item changed.');
    budget[k]-=n*mult;
    if(x.divine48&&(seen.has('flames48')||seen.has('judgment48')))throw Error('Choose only one divine flame.');
    seen.set(x.id,(seen.get(x.id)??0)+1);
    if(seen.get(x.id)>x.limit||x.id==='heal'&&seen.get(x.id)>Number(actor.system.strain.value))throw Error('Choice no longer available.');
    if(needsGM(x,target))requests.push({id:x.id,k,n,mult,label:x.label});
    else direct.push([x,choice]);
   }
   if(!a.batch.length)return;
   for(const [x,choice] of direct){
    await apply(live,r,side,next,x,choice,actor,target);
    if(direct.length>1)await save();
   }
   const queue=now.pending?[...(now.queue??[])]:requests;
   next.pending=queue.shift()??null;next.queue=queue;
   if(!next.pending)closeBalance();
   await save();return;
}
