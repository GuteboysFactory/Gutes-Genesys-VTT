import {sendNarrativeDice,allDice44} from './narrative-dice-transfer-v1818.js';
import {escape18} from './status-2018.js';
const SID='genesys-vtt', busy=new Set();
export async function grants44(actor){
 if(!actor?.isOwner||(!game.user.isGM&&actor.system.role!=="pc")||busy.has(actor.uuid))return;
 busy.add(actor.uuid);
 try{
 const list=allDice44(actor),gm=game.user.isGM&&game.user.id===game.users.activeGM?.id,session=game.settings.get(SID,'sessionState');
 const content='<section class="gifts44"><b>'+escape18(actor.name)+'</b>'+(list.length?'':'<small class="empty44">Dice Vault holds Boost and Setback dice for your next check or for a roll you choose. No dice stored yet.</small>')+list.map((d,i)=>'<label><input type="checkbox" name="use'+i+'" '+(!d.reserve44?'checked disabled':d.armed44?'checked':'')+'> '+d.count+' '+d.dieType+' · '+(d.reserve44==='session'?'this session':d.reserve44?'once, any session':d.attackOnly?'next eligible attack':'next check')+(gm?' <input type="checkbox" name="remove'+i+'"> Remove':'')+'</label>').join('')+
 '<p>Checked dice are used on the next eligible roll. Uncheck a saved die to keep it.</p>'+
 (gm?'<label>Grant <select name="die"><option value="">No new dice</option><option value="boost">Boost</option><option value="setback">Setback</option></select></label><label>Count <input type="number" min="1" max="5" value="1" name="count"></label><label>When <select name="when"><option value="next">Next check</option><option value="session" '+(session?.active?'':'disabled')+'>Once this session</option><option value="any">Once any time</option></select></label>':'')+'</section>';
 const result=await foundry.applications.api.DialogV2.wait({window:{title:'Dice Vault'},content,rejectClose:false,buttons:[{action:'cancel',label:'Cancel',callback:()=>null},{action:'save',label:'Save',callback:(_,b,d)=>{
 const read=n=>d.element.querySelector('.gifts44 [name="'+n+'"]');
 return {list:list.flatMap((t,i)=>gm&&read('remove'+i)?.checked?[]:[t.reserve44?{...t,armed44:!!read('use'+i).checked}:t]),die:read('die')?.value,count:read('count')?.valueAsNumber,when:read('when')?.value};
 }}]});
 if(!result)return;
 if(!actor.isOwner||gm&&game.users.activeGM?.id!==game.user.id||JSON.stringify(list)!==JSON.stringify(allDice44(actor)))throw Error('Dice changed. Reopen this panel.');
 if(result.die&&(!Number.isInteger(result.count)||result.count<1||result.count>5))throw Error('Choose 1–5 dice.');
 if(JSON.stringify(list)!==JSON.stringify(result.list))await actor.setFlag(SID,'narrativeDiceInbox',result.list);
 if(gm&&result.die)for(let i=0;i<result.count;i++)await sendNarrativeDice(actor.uuid,actor.uuid,result.die,1,{reserve44:result.when});
 }catch(e){ui.notifications.warn(e.message)}finally{busy.delete(actor.uuid)}
}
Hooks.once('init',()=>game.keybindings.register(SID,'grant44',{name:'Dice Vault · hovered, selected or assigned character',editable:[{key:'KeyB',modifiers:['Shift']}],onDown:()=>{
 if(document.activeElement?.matches('input,textarea,select,[contenteditable=true]'))return false;
 const a=canvas.tokens?.hover?.actor??canvas.tokens?.controlled?.[0]?.actor??game.user.character;
 if(a?.isOwner)void grants44(a);else ui.notifications.info('Select a character you control.');return true;
}}));
Hooks.on('renderApplicationV2',app=>{
 const el=app.element,a=app.actor;
 if(!a?.isOwner||(!game.user.isGM&&a.system.role!=="pc")||!el?.matches('.genesys-character-sheet')||el.querySelector('[data-gift44]'))return;
 const b=document.createElement('button');b.type='button';b.dataset.gift44='';b.className='header-control icon fa-solid fa-dice';b.title='Dice Vault · Shift+B';
 b.onclick=e=>{e.preventDefault();void grants44(a)};
 el.querySelector('.window-header .window-title')?.after(b);
});

// Guard ordinary local sheet and document updates, including the expanded editor.
Hooks.on('preUpdateActor',(actor,changes)=>{
 if(game.user.isGM||!actor.system?.role||actor.system.role==='pc')return;
 const values=actor.system.characteristics;
 for(const [key,value] of Object.entries(foundry.utils.flattenObject(changes))){
  if(key.startsWith('system.characteristics.')&&values?.[key.slice('system.characteristics.'.length)]!==value)return false;
 }
});
