import assert from 'node:assert/strict';
// Exercise the actual review dialog handlers without requiring a licensed Foundry server.
// This small DOM test double models normal clicks, contextmenu, disabled buttons and form submit.
globalThis.Hooks={on(){},once(){},callAll(){}};
let paid=0;
globalThis.game={user:{id:'gm',isGM:true},settings:{get:()=>({})},genesysStoryPoints:{snapshot:()=>({revision:1}),async spend(side,count){paid+=count;}}};
globalThis.ui={notifications:{warn(){}}};
const {review,reviewDiceControls}=await import('./dist/module/review26.js');
const {buildStandardBasePool}=await import('./dist/domain/pool/index.js');
const keys=['boost','ability','proficiency','setback','difficulty','challenge'];
const shifts=['downgradePositive','upgradePositive','downgradeNegative','upgradeNegative'];
let scenario=()=>{},count=0;
function element(dataset={}){return {dataset,disabled:false,textContent:'',hidden:false};}
function event(type='click',shiftKey=false){return {type,shiftKey,prevented:0,preventDefault(){this.prevented++;}};}
function click(button,kind='click',shift=false){if(button.disabled&&kind==='click')return;const e=event(kind,shift);(kind==='contextmenu'?button.oncontextmenu:button.onclick)(e);assert.equal(e.prevented,1);}
function dialog(){
 const dieRows=Object.fromEntries(keys.map(k=>{
  const row=element({die:k}),face=element(),strong=element(),remove=element({adjust:'remove'}),add=element({adjust:'add'});
  Object.assign(row,{face,strong,remove,add,querySelector:s=>({'[data-die-face]':face,strong,'[data-adjust="remove"]':remove,'[data-adjust="add"]':add}[s]),querySelectorAll:s=>s==='[data-adjust]'?[remove,add]:[]});return [k,row];
 }));
 const shiftRows=Object.fromEntries(shifts.map(k=>[k,element({shift:k})]));
 const form={elements:{sp:{checked:false},visibility32:{value:'public'}},reset(){this.elements.sp.checked=false;this.elements.visibility32.value='public';}};
 const extra=Object.fromEntries(['[data-cancel]','[data-reset]','[data-effects]','[data-shifts]','[data-total44]','[role=alert]'].map(k=>[k,element()]));
 const root={dieRows,shiftRows,form,extra,remove(){},close(){this.onclose?.()},querySelector:s=>s==='form'?form:extra[s],querySelectorAll:s=>s==='[data-die]'?Object.values(dieRows):s==='[data-shift]'?Object.values(shiftRows):[],showModal(){scenario(this);}};
 return root;
}
globalThis.document={createElement(tag){assert.equal(tag,'dialog');return dialog();},body:{append(){}}};
const actor={name:'Test Rat 2052',uuid:'Actor.rat',items:[],system:{role:'pc'},getFlag(){}};
const base=buildStandardBasePool(4,3,2);
const build=()=>({skillLabel:'Charm',characteristicLabel:'Presence',check:{actor:{characteristic:4,skillRank:3},construction:{pool:{...base},trace:{}}},modifierLabels:[],appliedRuleLabel:''});
const shown=(d,k)=>Number(d.dieRows[k].strong.textContent);
const assertPool=(d,p)=>{for(const [k,v] of Object.entries(p))assert.equal(shown(d,k),v,k);assert.equal(d.extra['[role=alert]'].textContent,'');};
async function test(name,fn){await fn();count++;console.log('PASS '+name);}
async function run(fn){scenario=fn;return review(actor,'charm',{mode:'standard',difficulty:2},build);}
function submit(d){d.form.onsubmit(event('submit'));assert.equal(d.extra['[role=alert]'].textContent,'');}
await test('Every die has add/remove buttons and both sides have upgrade/downgrade buttons, all non-submit',()=>{
 const html=reviewDiceControls(),buttons=html.match(/<button\b[^>]*>/g);
 assert.equal(buttons.length,22);
 assert.ok(buttons.every(x=>x.includes('type="button"')&&x.includes('aria-label=')));
 for(const k of keys)assert.ok(html.includes('data-die="'+k+'"'));
 assert.equal((html.match(/data-adjust="add"/g)||[]).length,6);
 assert.equal((html.match(/data-adjust="remove"/g)||[]).length,6);
 for(const k of shifts)assert.ok(html.includes('data-shift="'+k+'"'));
});
await test('Ordinary click adds/removes every die without a right click or shift; preview equals submitted pool',async()=>{
 const out=await run(d=>{
  assertPool(d,base);
  for(const k of keys){const n=shown(d,k);click(d.dieRows[k].add);assert.equal(shown(d,k),n+1);click(d.dieRows[k].remove);assert.equal(shown(d,k),n);}
  click(d.dieRows.boost.add);click(d.dieRows.setback.add);click(d.dieRows.challenge.add);submit(d);
 });
 assert.deepEqual(out.check.construction.pool,{...base,boost:1,setback:1,challenge:1});
 assert.deepEqual(out.check.construction.trace.afterRemovals,out.check.construction.pool);
});
await test('Original right/left shortcuts still add/remove respectively, always cancel ordinary contextmenu',async()=>{
 const out=await run(d=>{click(d.dieRows.boost.face,'contextmenu');assert.equal(shown(d,'boost'),1);click(d.dieRows.boost.face);assert.equal(shown(d,'boost'),0);submit(d);});
 assert.deepEqual(out.check.construction.pool,base);
});
await test('Explicit positive and negative upgrade and downgrade use existing Genesys pool rules',async()=>{
 const out=await run(d=>{
  click(d.shiftRows.upgradePositive);assertPool(d,{ability:0,proficiency:4});
  click(d.shiftRows.upgradePositive);assertPool(d,{ability:1,proficiency:4});
  click(d.shiftRows.downgradePositive);assertPool(d,{ability:2,proficiency:3});
  click(d.shiftRows.upgradeNegative);assertPool(d,{difficulty:1,challenge:1});
  click(d.shiftRows.downgradeNegative);assertPool(d,{difficulty:2,challenge:0});
  assert.ok(d.shiftRows.downgradeNegative.disabled);submit(d);
 });
 assert.deepEqual(out.check.construction.pool,{...base,ability:2});
});
await test('Optional shift shortcuts use the same operations; Boost and Setback cannot upgrade',async()=>{
 await run(d=>{click(d.dieRows.ability.face,'contextmenu',true);assertPool(d,{ability:0,proficiency:4});click(d.dieRows.proficiency.face,'click',true);assertPool(d,base);click(d.dieRows.boost.face,'click',true);assertPool(d,base);submit(d);});
});
await test('Removals cannot go below zero; additions remain bounded; Reset clears dice, shifts and Story Point choice',async()=>{
 await run(d=>{
  assert.ok(d.dieRows.boost.remove.disabled);click(d.dieRows.boost.face);assert.equal(shown(d,'boost'),0);
  for(let i=0;i<31;i++)click(d.dieRows.boost.add);assert.equal(shown(d,'boost'),30);assert.ok(d.dieRows.boost.add.disabled);
  click(d.shiftRows.upgradePositive);d.form.elements.sp.checked=true;d.oninput();assert.notDeepEqual(base,{ability:shown(d,'ability'),proficiency:shown(d,'proficiency')});
  d.extra['[data-reset]'].onclick();assertPool(d,base);assert.equal(d.form.elements.sp.checked,false);assert.ok(d.extra['[data-shifts]'].hidden);submit(d);
 });
 assert.equal(paid,0);
});
await test('Player can adjust and cancel without spending a Story Point or issuing a roll',async()=>{
 game.user={id:'player',isGM:false};
 const out=await run(d=>{click(d.dieRows.boost.add);click(d.shiftRows.upgradeNegative);d.close();});
 assert.equal(out,null);assert.equal(paid,0);game.user={id:'gm',isGM:true};
});
await test('Story Point selection still upgrades automatically and is spent only after confirmation',async()=>{
 const out=await run(d=>{d.form.elements.sp.checked=true;d.oninput();assertPool(d,{ability:0,proficiency:4});assert.equal(paid,0);submit(d);});
 assert.equal(out.check.construction.pool.proficiency,4);assert.equal(paid,1);
});
console.log(count+' touchpad skill-review tests passed');
