import assert from 'node:assert/strict';
import fs from 'node:fs';
const hooks=new Map(),settings=new Map(),accounts=new Map(),attrs=new Set();
let markup='',scrollLeft=0;
const group={get scrollLeft(){return scrollLeft},set scrollLeft(v){scrollLeft=v}};
const panel={
 isConnected:true,offsetWidth:260,offsetHeight:48,
 className:'',classList:{toggle(key,value){if(value)attrs.add(key);else attrs.delete(key)}},
 style:{setProperty(){}},querySelector(q){return q==='.sp-gems2052'?group:null},
 setAttribute(){},addEventListener(){},contains(){return false},
 get innerHTML(){return markup},set innerHTML(value){markup=value}
};
globalThis.Hooks={once(key,fn){hooks.set(key,fn)},on(){},off(){},callAll(){}};
globalThis.document={createElement:()=>panel,body:{append(){}},addEventListener(){},querySelector:()=>null,querySelectorAll:()=>[]};
globalThis.window={innerWidth:1000,innerHeight:800,addEventListener(){}};
globalThis.MutationObserver=class{observe(){}disconnect(){}};
globalThis.CONFIG={};
let state={player:3,gm:2,revision:7};
globalThis.game={user:{id:'gm',isGM:true},users:{activeGM:{id:'gm'},contents:[]},world:{id:'qa6'},modules:new Map(),actors:new Map(),genesysStoryPoints:{snapshot:()=>structuredClone(state)},settings:{
 register(ns,key,config){settings.set(key,config)},
 get(ns,key){const spec=settings.get(key),storeKey=spec?.scope==='user'?game.user.id+':'+key:key;return accounts.get(storeKey)??spec?.default},
 async set(ns,key,value){const spec=settings.get(key),storeKey=spec?.scope==='user'?game.user.id+':'+key:key;accounts.set(storeKey,value);spec?.onChange?.(value)}
}};
globalThis.canvas={scene:null,tokens:{placeables:[],controlled:[]}};
globalThis.foundry={utils:{deepClone:structuredClone,randomID:()=>crypto.randomUUID()},applications:{api:{DialogV2:{},ApplicationV2:class{},HandlebarsApplicationMixin:Base=>Base}}};
globalThis.ui={notifications:{warn(){},info(){}}};
const {COUNTER_STYLES,normalizeCounterStyle,storyPointCounterMarkup}=await import('./dist/module/story-point-counter-v1833.js');
const variants=Object.keys(COUNTER_STYLES),access={active:true};
const buttons=html=>[...html.matchAll(/<button[^>]+data-sp16="spend-(player|gm)"[^>]*>/g)].map(m=>({side:m[1],disabled:/\bdisabled\b/.test(m[0])}));
let tests=0;
async function test(name,fn){await fn();tests++;console.log('PASS '+name)}
await test('Exactly three native per-user choices; Ornate is default; no reload required',()=>{
 hooks.get('init')();
 const s=settings.get('storyPointCounterStyle');
 assert.deepEqual(Object.keys(s.choices),['ornate','compact','minimal']);
 assert.equal(s.scope,'user');assert.equal(s.config,true);assert.equal(s.default,'ornate');
 assert.equal(s.requiresReload,false);assert.equal(s.type,String);
 for(const wrong of [undefined,null,'none','__proto__','constructor'])assert.equal(normalizeCounterStyle(wrong),'ornate');
});
await test('No visible Story Points title in any idle display; accessible labels and layout tools remain',()=>{
 for(const v of variants){
  const html=storyPointCounterMarkup(state,{},v);
  assert.doesNotMatch(html,/>\s*Story Points\s*</i);
  assert.match(html,/aria-label="Move Story Point panel"/);
  assert.match(html,/aria-label="Resize Story Point panel"/);
  assert.match(html,/aria-label="Story Point settings"/);
  assert.match(html,/data-sp16="reset-layout"/);
 }
});
await test('Both gemstone styles retain exact grouped gems, both numeric counts and old sequence',()=>{
 for(const v of ['ornate','compact']){
  assert.deepEqual(buttons(storyPointCounterMarkup(state,access,v)).map(b=>b.side),['player','player','player','gm','gm']);
  assert.match(storyPointCounterMarkup(state,access,v),/sp-count2052 sp-player2052[^>]*>3<\/strong>/);
  assert.match(storyPointCounterMarkup(state,access,v),/sp-count2052 sp-gm2052[^>]*>2<\/strong>/);
 }
});
await test('Minimal renders exactly two sphere buttons with numbers inside, even at zero or large pools',()=>{
 for(const [player,gm] of [[3,2],[0,5],[5,0],[0,0],[9999,10000]]){
  const html=storyPointCounterMarkup({player,gm},access,'minimal');
  assert.equal((html.match(/class="sp-orb2052/g)??[]).length,2);
  assert.equal(buttons(html).length,2);
  assert.match(html,new RegExp('sp-orb2052 sp-player2052[^>]*><span>'+player+'</span>'));
  assert.match(html,new RegExp('sp-orb2052 sp-gm2052[^>]*><span>'+gm+'</span>'));
  assert.deepEqual(buttons(html).map(b=>b.disabled),[player===0,gm===0]);
  assert.doesNotMatch(html,/class="sp-gem2052/);
 }
});
await test('Every variant applies player, active GM, secondary GM and pending restrictions',()=>{
 for(const v of variants){
  for(const a of [{player:true},{active:true},{},{active:true,pending:true}]){
   const b=buttons(storyPointCounterMarkup(state,a,v));
   assert.ok(b.every(x=>x.disabled===(!a.active&&!(a.player&&x.side==='player')||!!a.pending)));
  }
  for(const p of ['checkPending','heroicPending'])assert.ok(buttons(storyPointCounterMarkup({...state,[p]:{}},access,v)).every(x=>x.disabled));
  assert.equal(storyPointCounterMarkup(state,{player:true},v).includes('data-sp16="edit"'),false);
  assert.equal(storyPointCounterMarkup(state,access,v).includes('data-sp16="edit"'),true);
 }
});
await test('Changing display rerenders existing panel immediately, restores choice on account switch, and never writes shared points',async()=>{
 hooks.get('ready')();
 assert.ok(attrs.has('sp-style-ornate'));
 await game.settings.set('genesys-vtt','storyPointCounterStyle','minimal');
 assert.deepEqual([...attrs].filter(x=>x.startsWith('sp-style-')),['sp-style-minimal']);
 assert.match(markup,/sp-orb2052/);
 game.user={id:'player',isGM:false};
 settings.get('storyPointCounterStyle').onChange();
 assert.ok(attrs.has('sp-style-ornate'));
 await game.settings.set('genesys-vtt','storyPointCounterStyle','compact');
 assert.ok(attrs.has('sp-style-compact'));
 assert.equal(buttons(markup).filter(b=>b.disabled).length,2);
 game.user={id:'gm',isGM:true};
 settings.get('storyPointCounterStyle').onChange();
 assert.ok(attrs.has('sp-style-minimal'));
 assert.deepEqual(state,{player:3,gm:2,revision:7});
 assert.equal(accounts.size,2);
});
await test('Styles keep royal frame in Ornate, scaled smaller gems in Compact, and independent amber/ruby circles in Minimal',()=>{
 const css=fs.readFileSync(new URL('./styles/story-point-counter-v2052.css',import.meta.url),'utf8');
 assert.match(css,/royal43\.png/);
 assert.match(css,/sp-style-compact\s*\{\s*--sp-gem:calc\(25px/);
 assert.match(css,/sp-style-minimal\s*\{\s*--sp-gem:calc\(34px/);
 assert.match(css,/sp-style-minimal::after\s*\{\s*display:none/);
 assert.match(css,/sp-orb2052.sp-player2052\s*\{\s*background:radial-gradient/);
 assert.match(css,/sp-orb2052.sp-gm2052\s*\{\s*background:radial-gradient/);
});
console.log(tests+' focused QA.6 tests passed');
