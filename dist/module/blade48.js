import {burnPatch47,immune47,TRUEBLOOD_BURN} from './rules47.js';
import {damageImmune} from '../domain/heroic/primary-effects.js';
import {normalizeMinionGroup,suffersAutomaticThresholdCritical} from '../domain/adversaries/index.js';
import {validStrike50} from './artifact50.js';

export const blade48={
 id:'trueblood-sword',label:'Trueblood Sword',itemType:'weapon',sourceId:'library:trueblood-sword',sourceType:'supplement',
 img:'icons/svg/item-bag.svg',
 metadata:{book46:'homebrew',genre46:'Fantasy',sourceVersion:'1',printedSource:'Homebrew · Blessed by Iomedae',priceMode:'priceless',missingRarity46:true},
 system:{skillId:'melee-light',attackMode:'melee',engagedProfile:'one-handed',damageCharacteristic:'brawn',damageType47:'core',damage:6,critical:2,range:'engaged',encumbrance:3,hardPoints:2,price:0,rarity:0,equipped:false,
 qualities:[{id:'defensive',rank:1},{id:'pierce',rank:1},{id:'unwieldy',rank:3}],craftsmanshipId:'',craftsmanshipSourceId:'',
 notes:'Unique one-handed longsword. Divine effects require a verified authentic item and approved bearer at runtime. No ordinary Burn. This native reference is not an inventory or library entry.'}
};
export function flameBonus48(p){
 const twice=p.originalDamage+p.success-p.preSoakDamageReduction-p.effectiveSoak-p.postSoakDamageReduction;
 return Math.max(0,Math.min(p.success,twice-p.damageAfterSoak));
}
const locks=new Set();
export async function applyBlade48(state,id,actor,target){
 const c=state.combat,b=c?.blade48;
 if(!game.user.isGM||game.users.activeGM?.id!==game.user.id||!b||!c.hit||!actor||!target||
 actor.uuid!==c.attackerUuid||target.uuid!==c.targetUuid||!/^([a-zA-Z0-9-]{1,64})$/.test(c.id)||!validStrike50(c,actor,target,id))throw Error('Divine effect unavailable. Check current artifact binding.');
 if(id==='radiance48'&&!b.blind){
  b.blind=true;
  return 'Holy light blinds opponents. GM chooses targets and duration.';
 }
 if(b.used||!['flames48','judgment48'].includes(id)||locks.has(target.uuid))throw Error('Divine flame unavailable.');
 locks.add(target.uuid);
 try{
  let receipt=target.getFlag('genesys-vtt','bladeReceipts48')?.[c.id];
  if(receipt&&receipt.id!==id)throw Error('Divine flame already spent.');
  if(!receipt){
   receipt={id,threshold:false};
   let patch={};
   if(id==='judgment48'){
    patch=burnPatch47(target,{burn47:TRUEBLOOD_BURN,base47:c.attack47.base47},'burn:'+c.id);
   }else if(!immune47(target)&&!damageImmune(target.system.heroicAbility)){
    const s=target.system,track=c.hitProfile.damageTrack==='strain'&&!['minion','rival'].includes(s.role)?'strain':'wounds';
    const before=Number(s[track].value),minion=s.role==='minion';
    const threshold=minion?normalizeMinionGroup({...s.minionGroup,wounds:before}).groupWoundThreshold:Number(s[track].threshold);
    if(![before,threshold,b.bonus].every(Number.isSafeInteger)||b.bonus<0||b.bonus>c.hitProfile.success)throw Error('Review damage.');
    const after=Math.min(threshold>0?Math.max(before,threshold*2):Infinity,before+b.bonus);
    if(after>before){
     patch['system.'+track+'.value']=after;
     if(minion)patch['system.minionGroup.casualties']=normalizeMinionGroup({...s.minionGroup,wounds:after}).casualties;
     receipt.threshold=track==='wounds'&&suffersAutomaticThresholdCritical(s.role)&&before<=threshold&&after>threshold;
     receipt.damage=true;
    }
   }
   receipt.applied=!!Object.keys(patch).length;
   patch['flags.genesys-vtt.bladeReceipts48.'+c.id]=receipt;
   if(!validStrike50(c,actor,target,id))throw Error('Divine approval changed.');
   await target.update(patch);
  }
  b.used=true;
  if(receipt.threshold)(state.jobs39??=[]).push(-1);
  if(receipt.damage&&c.critical?.rating>0)c.critical.eligible=true;
  return !receipt.applied?'No additional effect':id==='judgment48'?'Burn 1':'Net success damage doubled';
 }finally{locks.delete(target.uuid)}
}

