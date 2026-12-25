import assert from 'node:assert/strict';
import fs from 'node:fs';
const listeners=new Map();
globalThis.Hooks={once(){},on(name,fn){listeners.set(name,fn);},off(){},callAll(){}};
globalThis.document={addEventListener(){},querySelectorAll:()=>[]};
globalThis.MutationObserver=class{observe(){}disconnect(){}};
globalThis.CONFIG={};
globalThis.game={user:{id:'gm',isGM:true},users:{activeGM:{id:'gm'},contents:[]},world:{id:'qa5'},settings:{get:()=> 'publicroll'},modules:new Map(),actors:new Map()};
globalThis.canvas={scene:null,tokens:{placeables:[],controlled:[]}};
globalThis.foundry={utils:{deepClone:structuredClone,randomID:()=>crypto.randomUUID()},applications:{api:{DialogV2:{},ApplicationV2:class{},HandlebarsApplicationMixin:Base=>Base}}};
globalThis.ui={notifications:{warn(){},info(){}}};
const {requestedSkillOptions,chooseRequestedSkill,bindRequestedSkillSearch,normalizeDeskFormResult,form}=await import('./dist/module/desk20.js');
const {participants}=await import('./dist/module/picker21.js');
const {counterCanSpend,storyPointCounterMarkup,normalizeCounterLayout,counterPosition,layoutKey}=await import('./dist/module/story-point-counter-v1833.js');
const checks=[['perception','Perception'],['arcana','Arcana'],['vigilance','Vigilance']];
const options=()=>requestedSkillOptions(checks);
let tests=0;
async function test(name,fn){await fn();tests++;console.log('PASS '+name);}
await test('Foundry cancel string, explicit cancel sentinel and close all resolve to null',()=>{
 for(const r of ['cancel',{cancelled:true},null,undefined])assert.equal(normalizeDeskFormResult(r),null);
 assert.throws(()=>normalizeDeskFormResult('confirm'),/Check the form/);
 assert.throws(()=>normalizeDeskFormResult({invalid:true}),/Check the form/);
});
await test('Participant picker cancels cleanly instead of leaking DialogV2 action names',async()=>{
 const a={uuid:'Actor.qa5',name:'Test Rat',system:{role:'pc'}};
 for(const result of ['cancel','confirm',null,{cancelled:true},{who:[]}]){
  foundry.applications.api.DialogV2.wait=async()=>result;
  assert.equal(await participants([a],{title:'Request Roll',request:true,initial:[]}),null);
 }
 const result={who:[a.uuid],kind:'skill',routes:new Map()};
 foundry.applications.api.DialogV2.wait=async()=>result;
 assert.equal(await participants([a],{title:'Request Roll',request:true,initial:[]}),result);
});
await test('Skill list includes all six Characteristics last; no shared skills still offers Characteristics',()=>{
 const html=options();assert.ok(html.indexOf('label="Skills"')<html.indexOf('label="Characteristics"'));
 assert.equal((html.match(/value="characteristic:/g)??[]).length,6);
 assert.equal(chooseRequestedSkill([]),'characteristic:brawn');
 assert.equal(chooseRequestedSkill(checks,'perception','agility'),'characteristic:agility');
 assert.equal(chooseRequestedSkill(checks,'perception','no match'),'');
});
function fakeForm(){
 const inputEvents={},selectEvents={},send={disabled:false};
 const input={value:'',addEventListener(k,v){inputEvents[k]=v;}};
 const field={name:'skill',type:'select-one',value:'perception',innerHTML:options(),checkValidity(){return !!this.value;},addEventListener(k,v){selectEvents[k]=v;}};
 const root={querySelector(q){return {'[data-request-skill-search]':input,'[data-request-skill]':field,'button[data-action="confirm"]':send}[q];},querySelectorAll(){return [field];}};
 return {input,field,send,root,inputEvents,selectEvents,query(q){input.value=q;inputEvents.input();}};
}
await test('Filtering, selecting, clearing, and a no-match query keep Send and the visible value synchronized',()=>{
 const f=fakeForm();bindRequestedSkillSearch(f.root,checks);
 f.query('willpower');assert.equal(f.field.value,'characteristic:willpower');assert.equal(f.send.disabled,false);
 f.selectEvents.change();f.query('no matches');assert.equal(f.field.value,'');assert.equal(f.send.disabled,true);
 f.query('');assert.equal(f.field.value,'characteristic:willpower');assert.equal(f.send.disabled,false);
 f.query('arcana');assert.equal(f.field.value,'arcana');assert.equal(f.send.disabled,false);
 let prevented=false;f.inputEvents.keydown({key:'Enter',preventDefault(){prevented=true;}});assert.ok(prevented);
});
await test('Confirm callback explicitly captures selected skill or Characteristic, never a Dialog action name',async()=>{
 for(const id of ['arcana','characteristic:willpower']){
  const f=fakeForm();f.field.value=id;
  foundry.applications.api.DialogV2.wait=async config=>{
   config.render({}, {element:f.root});assert.equal(config.buttons[1].default,true);
   return config.buttons[1].callback({},null,{element:f.root});
  };
  const result=await form('Skill check','<select name="skill"></select>','Send',448,true,checks);
  assert.equal(result.skill,id);
 }
});
await test('Form rejects unseen/tampered skill and blank selection; cancel does not trigger validation',async()=>{
 for(const id of ['','not-a-skill']){
  const f=fakeForm();f.field.value=id;
  foundry.applications.api.DialogV2.wait=async c=>c.buttons[1].callback({},null,{element:f.root});
  await assert.rejects(form('Skill check','','Send',448,true,checks),/Check the form/);
 }
 foundry.applications.api.DialogV2.wait=async c=>c.buttons[0].callback();
 assert.equal(await form('Skill check','','Send',448,true,checks),null);
});
const state={player:3,gm:2,revision:7};
const gems=html=>[...html.matchAll(/<button[^>]+data-sp16="spend-(player|gm)"[^>]*>/g)].map(m=>({side:m[1],disabled:/\bdisabled\b/.test(m[0])}));
await test('Compact counter renders 3 amber gems followed by 2 ruby gems, matching counts and no arrows',()=>{
 const html=storyPointCounterMarkup(state,{active:true});
 assert.deepEqual(gems(html).map(x=>x.side),['player','player','player','gm','gm']);
 assert.ok(gems(html).every(x=>!x.disabled));
 assert.match(html,/sp-count2052 sp-player2052[^>]*>3<\/strong>/);
 assert.match(html,/sp-count2052 sp-gm2052[^>]*>2<\/strong>/);
 assert.match(html,/#c68b16/);assert.match(html,/#981c32/);
 assert.doesNotMatch(html,/sp-arrows|sp-pips/);
});
await test('Players can spend amber only, secondary GM and disconnected clients cannot spend, pending locks both',()=>{
 assert.deepEqual(gems(storyPointCounterMarkup(state,{player:true})).map(x=>x.disabled),[false,false,false,true,true]);
 for(const access of [{},{active:true,pending:true}])assert.ok(gems(storyPointCounterMarkup(state,access)).every(x=>x.disabled));
 for(const key of ['checkPending','heroicPending'])assert.ok(gems(storyPointCounterMarkup({...state,[key]:{}},{active:true})).every(x=>x.disabled));
 assert.equal(counterCanSpend('revision',state,{active:true}),false);
});
await test('Only active GM gets the Edit action; every account can reset its own layout',()=>{
 for(const access of [{},{player:true},{active:true}]){
  const html=storyPointCounterMarkup(state,access);
  assert.equal(html.includes('data-sp16="edit"'),!!access.active);
  assert.ok(html.includes('data-sp16="reset-layout"'));
 }
});
await test('Every successful transfer regroups the strip and preserves total',()=>{
 // The UI derives all gems from the authoritative pools, not the clicked index.
 for(const [p,g] of [[3,2],[2,3],[1,4],[0,5],[1,4],[5,0]]){
  const html=storyPointCounterMarkup({player:p,gm:g},{active:true});
  assert.deepEqual(gems(html).map(x=>x.side),[...Array(p).fill('player'),...Array(g).fill('gm')]);
 }
 assert.equal(gems(storyPointCounterMarkup({player:0,gm:0},{active:true})).length,0);
});
await test('Authoritative Story Point service spends exactly one, preserves total and rejects stale or unauthorized writes',async()=>{
 const {spendStoryPoint}=await import('./dist/module/story-point-service-v1832.js');
 let saved={player:3,gm:2,revision:7,history:[]},writes=0,announcements=0;
 game.settings={get:()=>structuredClone(saved),async set(_scope,_key,value){saved=structuredClone(value);writes++;}};
 foundry.documents={ChatMessage:{async create(){announcements++;}}};
 const result=await spendStoryPoint('player',1,7);
 assert.deepEqual([result.player,result.gm,result.revision],[2,3,8]);
 assert.deepEqual(gems(storyPointCounterMarkup(result,{active:true})).map(x=>x.side),['player','player','gm','gm','gm']);
 await assert.rejects(spendStoryPoint('player',1,7),/balance changed/);
 const back=await spendStoryPoint('gm',1,8);
 assert.deepEqual([back.player,back.gm,back.revision],[3,2,9]);
 game.user.isGM=false;await assert.rejects(spendStoryPoint('gm',1,9),/Only the GM/);game.user.isGM=true;
 game.users.activeGM.id='other';await assert.rejects(spendStoryPoint('player',1,9),/active GM/);game.users.activeGM.id='gm';
 saved.checkPending={id:'pending'};await assert.rejects(spendStoryPoint('player',1,9),/interrupted/);
 assert.equal(writes,2);assert.equal(announcements,2);assert.equal(saved.player+saved.gm,5);
});
await test('Large custom pools use exact counts with bounded markup; normal pools keep one gem per point',()=>{
 assert.equal(gems(storyPointCounterMarkup({player:150,gm:40},{active:true})).length,190);
 const big=storyPointCounterMarkup({player:9000,gm:400},{active:true});
 assert.equal(gems(big).length,2);assert.match(big,/>9000<\/strong>/);assert.match(big,/>400<\/strong>/);
});
await test('Default panel sits directly above online players; reset and viewport clamp are safe',()=>{
 const view={width:1000,height:800},size={width:354,height:50},players={left:20,top:650,width:200,height:140};
 assert.deepEqual(counterPosition({},view,size,players),{left:20,top:592});
 assert.deepEqual(counterPosition({left:990,top:799},view,size,players),{left:638,top:742});
 assert.deepEqual(normalizeCounterLayout(),{scale:1});
 assert.deepEqual(normalizeCounterLayout({left:12,top:30,scale:9}),{left:12,top:30,scale:1.5});
 assert.deepEqual(normalizeCounterLayout({left:NaN,top:30,scale:.1}),{scale:.7});
 assert.notEqual(layoutKey('qa5','gm'),layoutKey('qa5','player'));
 assert.notEqual(layoutKey('qa5','gm'),layoutKey('other','gm'));
});
await test('The compact panel uses the original parchment and royal frame with a scaled gemstone hit area',()=>{
 const css=fs.readFileSync(new URL('./styles/story-point-counter-v2052.css',import.meta.url),'utf8');
 assert.match(css,/background:var\(--paper43\)/);assert.match(css,/royal43\.png/);
 assert.match(css,/--sp-gem: calc\(33px \* var\(--sp-scale\)\)/);
 assert.match(css,/\.sp-count2052\.sp-player2052/);assert.match(css,/\.sp-count2052\.sp-gm2052/);
});
console.log(`${tests} focused QA.5 tests passed`);
