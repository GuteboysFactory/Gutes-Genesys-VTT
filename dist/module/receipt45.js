// Test only. The replicated ledger contains random commands and opaque lookup keys.
// A started step is never retried automatically, even if its acknowledgement was lost.
const SID='genesys-vtt', key='claims45';
Hooks.once('init',()=>{
 game.settings.register(SID,key,{scope:'world',config:false,type:Object,default:{}});
 game.settings.register(SID,'pilot45',{scope:'world',config:true,type:Boolean,default:false,name:'Private attacks · QA only',hint:'For a world copy with one active GM tab and Tome privateAttackV1. Leave off in live worlds.'});
});
export function pilot45(){
 return game.user.isGM&&game.user.id===game.users.activeGM?.id&&game.settings.get(SID,'pilot45')===true;
}
let queue=Promise.resolve();
export function record45(id,step,scope=id){
 const run=async()=>{
  if(!pilot45()||!/^[a-f0-9-]{36}$/.test(id))throw Error('GM test session unavailable.');
  const bytes=new TextEncoder().encode(JSON.stringify([scope,step]));
  const k=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
  const ledger=game.settings.get(SID,key);
  if(!pilot45()||ledger[k])throw Error('Step already claimed. Check GM receipts before continuing.');
  await game.settings.set(SID,key,{...ledger,[k]:id});
  if(!pilot45()||game.settings.get(SID,key)[k]!==id)throw Error('Receipt not confirmed.');
  try{localStorage.setItem('genesys45:'+game.world.id+':'+game.user.id+':'+id,JSON.stringify({step,time:Date.now()}))}catch{}
 };
 const task=queue.then(run);queue=task.catch(()=>{});return task;
}
export async function begin45(id,scene,turn){
 await record45(id,'command');
 await record45(id,'activation',[scene,turn]);
}
export function history45(){
 if(!game.user.isGM)return;
 const prefix='genesys45:'+game.world.id+':'+game.user.id+':';
 const list=[];
 for(const k of Object.keys(localStorage))if(k.startsWith(prefix)){
  try{const v=JSON.parse(localStorage.getItem(k));list.push({time:new Date(v.time).toLocaleString(),lastStep:v.step,command:k.slice(prefix.length)})}catch{}
 }
 return list;
}
Hooks.once('ready',()=>{if(game.user.isGM)game.genesysAttackReceipts45=history45});
