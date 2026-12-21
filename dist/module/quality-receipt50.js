// Replicated target stores an opaque completion marker, not a protected attack profile.
const memory=new Map();
const active=()=>game.user?.isGM===true&&game.users?.activeGM?.id===game.user.id;
function key(t,k){return 'gv50:'+game.world?.id+':'+game.user.id+':'+t.uuid+':'+k}
export function saveQuality50(t,k,receipt){
 if(!active())throw Error('Requires active GM.');
 const id=key(t,k),copy=structuredClone(receipt);
 memory.set(id,copy);
 while(memory.size>250)memory.delete(memory.keys().next().value);
}
export function readQuality50(t,k,receipt){
 if(!receipt?.protected50)return receipt;
 if(!active())return null;
 const id=key(t,k);
 const result=memory.get(id);
 return result?structuredClone(result):null;
}
export function readQualityStates50(t,receipts){
 return Object.entries(receipts??{}).map(([k,r])=>readQuality50(t,k,r)?.state).filter(Boolean);
}
