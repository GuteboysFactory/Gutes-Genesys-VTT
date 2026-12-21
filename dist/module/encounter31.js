const sid='genesys-vtt',mystery='icons/svg/mystery-man.svg';
export function state31(scene=globalThis.canvas?.scene){
 return scene?.getFlag?.(sid,'initiativeState')??scene?.flags?.[sid]?.initiativeState;
}
export function eligible31(a){
 return !!a?.uuid&&a.flags?.[sid]?.gmPrivate!==true&&!a.token?.hidden;
}
export function art31(a){
 if(!eligible31(a))return mystery;
 const token=globalThis.canvas?.tokens?.placeables?.find(t=>t.visible&&!t.document?.hidden&&t.actor?.uuid===a.uuid);
 return [a.img,token?.document?.texture?.src,a.prototypeToken?.texture?.src].find(x=>typeof x==='string'&&x&&x!==mystery&&!/^(data:|javascript:)|\.(webm|mp4)(\?|$)/i.test(x))||mystery;
}
export function keys31(next,old){
 if(!Array.isArray(next?.entries))return;
 for(const e of next.entries){
  if(e.side!=='npc')continue;
  const prior=old?.entries?.find(x=>x.actorRef===e.actorRef&&x.side==='npc')?.portraitKey31;
  e.portraitKey31=prior??globalThis.crypto?.randomUUID?.()??globalThis.crypto?.getRandomValues?.(new Uint8Array(18)).reduce((str,n)=>str+n.toString(16).padStart(2,'0'),'');
 }
}
export function open31(ctx){
 if(!ctx||ctx.protected27||!['initiative','combat','magic','weapon'].includes(ctx.kind))return;
 const s=state31();
 if(!['active','collecting'].includes(s?.status)||!Array.isArray(s.entries))return;
 const entry=a=>eligible31(a)&&s.entries.find(e=>e.actorRef===a.uuid);
 const src=entry(ctx.actor),dest=ctx.target?entry(ctx.target):null;
 if(!src||ctx.target&&!dest)return;
 if(src.side==='npc'&&ctx.actor.system?.role!=='pc')return {npc:true,key:src.portraitKey31};
 if(src.side==='pc'&&ctx.actor.system?.role==='pc')return {npc:false};
}
