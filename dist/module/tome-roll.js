import {delegate44} from './delegate44.js';
import {playerView37} from './resolve-results.js';
import {regular32} from './access32.js';
import {prepare39,buttonData39} from './critical39.js';
import {mode32,keep32,secret32} from './visibility32.js';
import {byRef} from './privacy27.js';
import {open31,state31} from './encounter31.js';
import {visible31,bind31,gmCard,publicRoll} from './privacy27.js';
export function display31(ctx,result,open,resultToChatHtml){
 const {speaker,flags}=publicRoll(result,ctx);
 const packet=flags['genesys-vtt'].publicRollV1;
 const real=regular32(ctx.actor);
 if(real){speaker.alias=ctx.actor.name;packet.displayName=speaker.alias}
 const actor={name:speaker.alias,img:real?ctx.actor.img:open.npc?'icons/svg/mystery-man.svg':ctx.actor.img};
 const info={actor,title:({combat:'Combat',magic:'Magic',weapon:'Weapon attack',initiative:'Initiative'})[ctx.kind],
   initiative:ctx.kind==='initiative',subtitle:ctx.kind==='initiative'?'NPC':open.npc&&ctx.target?.system?.role==='pc'?'→ '+ctx.target.name:''};
 if(!open.npc||real)info.title=ctx.title||info.title;
 if(ctx.kind==='magic'&&(real||ctx.actor?.system?.role==='pc')&&['acid','fire','cold','electricity','mixed'].includes(ctx.damageType))info.breakdown='Damage type: '+ctx.damageType;
 if(ctx.target&&regular32(ctx.target))info.subtitle='→ '+ctx.target.name;
 if(ctx.kind==='social'&&ctx.target?.system?.role==='pc')info.subtitle='→ '+ctx.target.name;
 if(real&&ctx.kind==='initiative')info.title='Initiative';
 if(ctx.kind==='combat'&&ctx.weapon37&&(real||!open.npc)){
  info.item=ctx.weapon37;info.title=ctx.skill37||'Combat';
 }
 if(ctx.pending37)info.notice='GM application required';
 if(['magic','combat'].includes(ctx.kind)&&ctx.target&&regular32(ctx.target)&&result.succeeded&&Number.isFinite(ctx.before31)){
  info.damage={before:ctx.before31,soak:ctx.soak31,total:ctx.total37,track:ctx.track27};
  info.notice=ctx.applied27?ctx.damage27+' '+(ctx.track27==='strain'?'Strain':'Wounds')+' applied':'GM application required';
 }else if(packet.damage!=null){
  if([ctx.before31,ctx.soak31].every(Number.isFinite))
   info.damage={before:ctx.before31,soak:ctx.soak31,total:Number.isFinite(ctx.total37)?ctx.total37:packet.damage,track:packet.track};
  info.notice=packet.damage+' '+(packet.track==='strain'?'Strain':'Wounds')+' applied';
 }
 if(ctx.vault44){
  // The actual Vault profile stays GM-local. Only the already-public outcome
  // and resolved damage against a public PC may be displayed.
  const label=ctx.mode==='melee'?'Melee':ctx.mode==='ranged'?'Ranged':'Combat';
  info.title=label;
  info.item={name:label==='Combat'?'Attack':label+' Attack'};
  delete info.damage;
  info.notice='';
  if(packet.damage!=null){
   const numeric=[ctx.before31,ctx.soak31,ctx.total37].every(v=>Number.isSafeInteger(v)&&v>=0);
   if(numeric){
    info.damage={before:ctx.before31,soak:ctx.soak31,total:ctx.total37,track:packet.track};
    info.breakdown='<p>Damage after reactions: '+ctx.before31+'; effective Soak: '+ctx.soak31+'; resolved damage: '+ctx.total37+'.</p><p>Applied: '+packet.damage+' '+(packet.track==='strain'?'Strain':'Wounds')+'.</p>';
   }
   info.notice=packet.damage+' '+(packet.track==='strain'?'Strain':'Wounds')+' applied';
  }
 }
 if(info.damage&&!info.breakdown&&[info.damage.before,info.damage.soak,info.damage.total].every(v=>Number.isSafeInteger(v)&&v>=0))info.breakdown="<p>Damage: "+info.damage.before+"; effective Soak: "+info.damage.soak+"; resolved damage: "+info.damage.total+".</p>";
 if(info.damage&&Number.isSafeInteger(ctx.temporaryWoundsAbsorbed)&&ctx.temporaryWoundsAbsorbed>0){info.damage.absorbed=ctx.temporaryWoundsAbsorbed;info.breakdown=(info.breakdown??"")+"<p>Temporary Wounds absorbed: "+ctx.temporaryWoundsAbsorbed+".</p>";}
 let content=resultToChatHtml({dice:result.dice,net:result.net,succeeded:result.succeeded},info);
 if(open.npc&&!real){
  const key=/^[a-f0-9-]{36}$/.test(open.key)?open.key:'';
  content=content.replace('class="gv-portrait"','class="gv-portrait gv31-portrait" data-portrait-key="'+key+'"').replace('<strong>Unknown figure','<strong class="gv31-name">Unknown figure');
 }
 return {speaker,content,rolls:[],flags:{'genesys-vtt':{encounterRollV1:packet}}};
}
import {restricted,postProtected} from './privacy27.js';
import {createGenesysChat} from './chat21.js';
import { attachResolve } from "./resolve-results.js";
import { DIE_FACES } from "../domain/dice/index.js";

const ID = "adventurers-tome";
const slot = '<div class="gv-outcome">';
function stageRoll(data, result) {
    if (data.blind || data.whisper?.length || !result?.dice?.length || !data.content.includes(slot)) return;
    const mod = globalThis.game?.modules?.get?.(ID);
    const api = mod?.active && mod.api?.diceTable;
    if (api?.version !== 1 || !api.flag || typeof api.prepareChatStage !== "function") return;
    const dice = result.dice.map(({type, faceIndex}) => ({
        kind: type, faces: DIE_FACES[type]?.length, value: faceIndex + 1
    }));
    if (dice.some(d => !d.faces || !Number.isInteger(d.value) || d.value < 1 || d.value > d.faces)) return;
    const stage = api.prepareChatStage(dice, {
        sceneId: data.speaker?.scene ?? globalThis.canvas?.scene?.id ?? null,
        whisper: data.whisper ?? [], blind: false
    });
    if (typeof stage?.key !== "string" || !stage.key) return;
    const key = stage.key.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
    return {api,stage, message: {
        ...data,
        content: data.content.replace(slot, () => '<div class="gv-outcome" data-at-dice-stage="' + key + '">'),
        flags: {...data.flags, [ID]: {...data.flags?.[ID], [api.flag]: stage}}
    }};
}

// Tome owns reveal and re-render timing. Never create a second message if publication fails.
export async function postRollChat(data, result, waitForChoice = false, context = null) {
    const actor=context?.actor??byRef(context?.actorId);
    const mode=mode32(context?.visibility32);
    const alias=actor?.name??data.speaker?.alias;
    const ctx={...context,actor};
    const masked=restricted(ctx)||!!((ctx.social43||ctx.kind==='combat'&&ctx.target?.system?.role==='pc')&&game.user.isGM);
    const gmState=()=>globalThis.game?.user?.isGM?attachResolve({},result,ctx).flags?.['genesys-vtt']?.resolveV1:undefined;
    const ordinary=!ctx.protected27&&(!ctx.target||!restricted({actor:ctx.target})||regular32(ctx.target))
        &&actor&&(regular32(actor)||!restricted({actor}));
    const open=masked&&(ordinary?{npc:regular32(actor)}:open31(ctx));
    const session39=visibility=>{
      const r=prepare39(gmState(),ctx,visibility);
      if(r&&ctx.receipt45)r.receipt45=ctx.receipt45;
      return r;
    };
    if(mode==='secret'||(globalThis.game?.user?.isGM&&actor&&!ctx.controller37&&!visible31(data))){
        gmCard(data.content);
        return secret32(data.content,alias,session39('secret'));
    }
    if(mode==='details'){
        const summary=publicRoll(result,{kind:ctx.kind});
        summary.flags['genesys-vtt'].detailsOnly32=true;
        return foundry.documents.ChatMessage.create(keep32(summary,data.content,mode,alias,session39(mode)));
    }
    if(open&&(ctx.controller37||visible31(data))&&Array.isArray(result?.dice)&&result.dice.length){
        gmCard(data.content);
        const shown=display31(ctx,result,open,(await import('./dice-ui.js')).resultToChatHtml);
        if(game.user?.isGM){
            const r=session39('public');
            if(r?.roll39)shown.flags['genesys-vtt'].critical39=buttonData39(r);
            if(ctx.controller37&&r){
                r.controller37=ctx.controller37;
                r.scene37=canvas.scene.id;
                r.encounter37=canvas.scene.getFlag('genesys-vtt','ruleEncounterId')??null;
                if(!ctx.social43)r.targetKey34=state31()?.entries?.find(e=>e.actorRef===ctx.target.uuid)?.portraitKey31;
                shown.flags['genesys-vtt'].player37=playerView37(r);
            }
            await delegate44(r,ctx,shown.flags['genesys-vtt']);
            data=keep32(shown,data.content,'public',alias,r,true);
        }
        else if(ctx.actor?.system?.role==='pc'&&ordinary){
            // Only the PC and the encounter's public random key cross the wire.
            // Never copy the combat snapshot, target UUID, armor or weapon profile.
            data=attachResolve(shown,result,{actor,kind:ctx.kind,title:ctx.title,mode:ctx.mode,armed:ctx.armed});
            const spend=data.flags?.['genesys-vtt']?.resolveV1;
            const key=state31()?.entries?.find(e=>e.side==='npc'&&e.actorRef===ctx.target?.uuid)?.portraitKey31;
            if(spend&&typeof key==='string'&&/^[a-f0-9-]{36}$/.test(key))spend.targetKey34=key;
        }else data=shown;
    }else if(masked)return postProtected(data,result,ctx,session39('secret'));
    else if(context) data=attachResolve(data,result,context);
    let staged;
    try { staged = stageRoll(data, result); }
    catch (error) { console.warn("genesys-vtt | Tome stage unavailable", error); }
    const payload=staged?.message??data;
    const message = open?await bind31(foundry.documents.ChatMessage.create(payload),actor):await createGenesysChat(payload);
    if (message && waitForChoice && staged?.api.waitForStage) {
        const {api,stage} = staged;
        try {
            if (!api.isStageActive || api.isStageActive(message, stage.key))
                await api.waitForStage(stage);
        } catch (error) { console.warn("genesys-vtt | Tome stage wait failed", error); }
    }
    return message;
}
