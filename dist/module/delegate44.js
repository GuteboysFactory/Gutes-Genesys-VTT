const SID='genesys-vtt';
Hooks.once('init',()=>game.settings.register(SID,'negative44',{scope:'world',config:true,type:String,default:'target',name:'NPC Threat & Despair Resolution',choices:{target:'Target Player',gm:'GM Only',ask:"GM’s Choice"}}));
export async function delegate44(r,ctx,flags){
 const target=ctx.target,user=game.user;
 if(!r?.negative||!['combat','social'].includes(ctx.kind)||!user.isGM||user.id!==game.users.activeGM?.id||target?.system.role!=='pc'||target.token?.hidden||ctx.actor===target)return;
 const scene=canvas.scene,mode=game.settings.get(SID,'negative44');
 if(mode==='gm')return;
 const owns=u=>u?.active&&!u.isGM&&u.viewedScene===scene.id&&target.testUserPermission(u,'OWNER');
 const owners=game.users.contents.filter(owns).sort((a,b)=>Number(b.character?.uuid===target.uuid)-Number(a.character?.uuid===target.uuid));
 let u=owners[0];if(!u)return;
 if(mode==='ask'){
  const picked=await foundry.applications.api.DialogV2.wait({window:{title:'Resolve Threat & Despair'},content:'Who chooses the consequences?',rejectClose:false,buttons:[{action:'gm',label:'GM',callback:()=>null},...owners.map((o,i)=>({action:'owner'+i,label:String(o.name).replace(/[<>&]/g,''),callback:()=>o.id}))]});
  u=owners.find(o=>o.id===picked);
 }
 if(!owns(u)||canvas.scene!==scene||game.users.activeGM?.id!==user.id)return;
 r.delegate44=u.id;r.scene37=scene.id;r.encounter37=scene.getFlag(SID,'ruleEncounterId')??null;
 const view={delegate44:u.id,target:target.uuid,targetName:target.name,kind:r.kind,title:r.kind==='combat'?'Combat':'Social check',name:'Opponent',negative:project44(r.negative),counter44:true};
 flags.counter44=view;
 if(flags.player37)flags.player37.delegate44=u.id;
}
export function project44(s){return {left:{...s.left},rev:s.rev,log:[...s.log],pending:null}}
