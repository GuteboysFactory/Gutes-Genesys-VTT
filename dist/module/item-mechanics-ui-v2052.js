import {vitalityAvailability} from './item-runtime-v2052.js';
import {ITEM_EFFECTS_FLAG,ITEM_CHARGES_FLAG,ITEM_EFFECT_TYPES,readItemEffects,normalizeItemEffects,readItemCharges,normalizeItemCharges,spendItemCharge} from './item-mechanics-v2052.js';
import {DAMAGE_TYPES} from './npc-ability-rules-v2052.js';
import {modal,esc} from './talents26.js';
import {getActiveSkillDefinitions,getActorSkillDefinitions} from './skills-service.js';
const SID='genesys-vtt';
const flag=(i,k)=>i.getFlag?.(SID,k)??i.flags?.[SID]?.[k];
const field=(label,content)=>`<label>${esc(label)}${content}</label>`;
const opt=(values,selected)=>values.map(v=>`<option value="${esc(v.id??v)}"${(v.id??v)===selected?' selected':''}>${esc(v.label??v)}</option>`).join('');
const sel=(name,values,selected)=>`<select name="${name}">${opt(values,selected)}</select>`;
const num=(name,v,min,max)=>`<input name="${name}" type="number" value="${Number(v)}" min="${min}" max="${max}" required>`;
const check=(name,v)=>`<input name="${name}" type="checkbox"${v?' checked':''}>`;
const input=(name,value)=>`<input name="${name}" value="${esc(value)}" maxlength="120">`;
const names={'defense':'Defense','check':'Skill modifier','weapon-bonus':'Conditional weapon bonus','ammunition':'Special ammunition','temporary-wounds':'Temporary Wounds','situational-check':'Situational skill modifier'};
const val=(el,k)=>el.querySelector(`[name="${k}"]`)?.value;
const checked=(el,k)=>!!el.querySelector(`[name="${k}"]`)?.checked;
const split=v=>String(v??'').split(',').map(s=>s.trim()).filter(Boolean);
const gm=()=>{if(!game.user?.isGM)throw Error('GM editing required.');};
function describe(r){
 if(r.kind==='defense')return `${r.axis}: ${r.mode==='provide'?'Provide':'Increase'} ${r.value}`;
 if(r.kind==='temporary-wounds')return '+'+r.amount+' temporary Wounds, once per '+r.frequency+'; lasts until encounter ends';
 if(r.kind==='situational-check')return r.contextLabel+' / '+r.scope+' / '+(r.skillIds.join(', ')||'Any skill')+' | +'+r.boost+' Boost | Remove '+r.removeSetback+' situational Setback | '+(r.frequency==='none'?'Whenever applicable':'Once per '+r.frequency);
 if(r.kind==='check')return `${r.scope} / ${r.skillIds.join(', ')}${r.boost?' | +'+r.boost+' Boost':''}${r.removeSetback?' | Remove '+r.removeSetback+' Setback':''}`;
 return `${r.kind==='ammunition'?r.skillIds.join(', ')+' | ':''}${r.targetTags.length?'Target: '+r.targetTags.join(', ')+' | ':''}${r.minimumSilhouette?'Silhouette '+r.minimumSilhouette+'+ | ':''}${r.boost?' +'+r.boost+' Boost':''}${r.pierce?' +'+r.pierce+' Pierce':''}${r.vicious?' +'+r.vicious+' Vicious':''}`;
}
export function itemMechanicsContext(item){
 const supports=ITEM_EFFECT_TYPES.includes(item.type);if(!supports)return {supportsItemMechanics:false};
 const charges=readItemCharges(item),traits=flag(item,'damageTypeTraits')??{};
 const rows=readItemEffects(item).map(r=>{const actor=item.actor??item.parent;const activation=r.kind==='temporary-wounds'&&actor?.isOwner&&actor?.items?vitalityAvailability(actor,item.id,r.id):null;return {id:r.id,label:r.label,description:describe(r)+(r.enabled?'':' (Disabled)'),activation};});
 for(const t of DAMAGE_TYPES){const v=traits[t];if(v&&(v.immune||v.resistance||v.vulnerability))rows.push({label:t,description:v.immune?'Immune':`Resistance ${v.resistance??0} / Vulnerability ${v.vulnerability??0}`});}
 const energy=flag(item,'damageType');if(item.type==='weapon'&&energy)rows.push({label:'Damage type',description:energy});
 return {supportsItemMechanics:true,itemMechanicRows:rows,itemChargeCounter:charges,itemChargesAvailable:!!charges?.remaining};
}
function skillField(item,r,optional){
 const skillDefs=item.actor?getActorSkillDefinitions(item.actor):getActiveSkillDefinitions();
 const options=new Map(skillDefs.map(s=>[s.id,{id:s.id,label:s.label}]));
 for(const id of r.skillIds??[])if(!options.has(id))options.set(id,{id,label:id});
 return field(optional?'Skills (none = any applicable skill)':'Skills (select all applicable)',`<select name="skills" multiple size="6">${[...options.values()].map(s=>`<option value="${esc(s.id)}"${r.skillIds?.includes(s.id)?' selected':''}>${esc(s.label)}</option>`).join('')}</select>`);
}
async function editEffect(item,r,kind){
 const original=!!r;r??={id:'item:'+crypto.randomUUID(),label:names[kind],enabled:true,kind};
 let details='';
 if(kind==='defense')details=field('Defense',sel('axis',['both','melee','ranged'],r.axis??'both'))+field('Mode',sel('mode',[{id:'provide',label:'Provide (highest source)'},{id:'increase',label:'Increase (adds to highest source)'}],r.mode??'provide'))+field('Value',num('value',r.value??1,1,4));
 if(kind==='check')details=field('Check type',sel('scope',[{id:'skill',label:'Skill checks'},{id:'attack',label:'Weapon attacks'},{id:'magic',label:'Magic actions'},{id:'all',label:'All applicable checks'}],r.scope??'skill'))+(['weapon','implement'].includes(item.type)?field('Applies',sel('usage',[{id:'selected',label:'When selected for use'},{id:'equipped',label:'Whenever equipped'}],r.usage??'selected')):'')+skillField(item,r,false)+field('Add Boost',num('boost',r.boost??1,0,10))+field('Remove Setback',num('removeSetback',r.removeSetback??0,0,10))+'<p>Always applies to the selected skills according to equipment usage. For situation-only effects, use the normal narrative modifiers instead; magic removes preparation Setback only.</p>';
 if(kind==='temporary-wounds')details=field('Temporary Wounds',num('amount',r.amount??5,1,100))+field('Uses',sel('frequency',['session','encounter'],r.frequency??'session'))+'<p>Incidental on your own turn. Absorbs Wound damage after Soak until spent or encounter ends.</p>';
 if(kind==='situational-check')details=field('Situation ID',input('contextId',r.contextId??''))+field('Situation name',input('contextLabel',r.contextLabel??''))+field('Check type',sel('scope',['skill','magic','resistance'],r.scope??'skill'))+skillField(item,r,true)+field('Uses',sel('frequency',['none','day','round','session'],r.frequency??'none'))+field('Add Boost',num('boost',r.boost??0,0,10))+field('Remove situational Setback',num('removeSetback',r.removeSetback??1,0,10))+'<p>Only when selected in the check. Other Setback is unaffected.</p>';
 if(['weapon-bonus','ammunition'].includes(kind))details=(kind==='ammunition'?skillField(item,r,false):'')+field('Required target tags (comma separated)',input('tags',r.targetTags?.join(', ')??''))+field('Minimum target silhouette (0 = any)',num('silhouette',r.minimumSilhouette??0,0,10))+field('Add Boost',num('boost',r.boost??1,0,10))+field('Increase Pierce',num('pierce',r.pierce??0,0,10))+field('Increase Vicious',num('vicious',r.vicious??0,0,10))+(kind==='ammunition'?'<p>Uses this gear Item’s quantity. Select it in Attack. One unit is spent on the roll, hit or miss. Compatible ranged skill and target conditions must match.</p>':'<p>Applies only to the selected weapon attack, never permanently modifies weapon qualities.</p>');
 return modal(names[kind],field('Effect name',input('label',r.label))+field('Enabled',check('enabled',r.enabled))+details+(original?field('Remove this effect',check('remove',false)):''),null,el=>{
  if(checked(el,'remove'))return {remove:r.id};
  const skillIds=Array.from(el.querySelector('[name=skills]')?.selectedOptions??[]).map(o=>o.value);
  return normalizeItemEffects([{...r,label:val(el,'label'),enabled:checked(el,'enabled'),amount:Number(val(el,'amount')),frequency:val(el,'frequency'),contextId:val(el,'contextId'),contextLabel:val(el,'contextLabel'),axis:val(el,'axis'),mode:val(el,'mode'),value:Number(val(el,'value')),scope:val(el,'scope'),usage:val(el,'usage'),skillIds:kind==='weapon-bonus'?r.skillIds??[]:skillIds,targetTags:split(val(el,'tags')),minimumSilhouette:Number(val(el,'silhouette')),boost:Number(val(el,'boost')),removeSetback:Number(val(el,'removeSetback')),pierce:Number(val(el,'pierce')),vicious:Number(val(el,'vicious'))}],item.type)[0];
 },'Save');
}
async function editTraits(item){
 const old=flag(item,'damageTypeTraits')??{},energy=flag(item,'damageType')??'';
 const result=await modal('Damage types - '+item.name,(item.type==='weapon'?field('Outgoing damage type',sel('energy',[{id:'',label:'Auto from critical table'},'untyped',...DAMAGE_TYPES],energy)):'')+'<p>Incoming typed protection while equipped. Highest resistance and vulnerability per type; not a stacking Soak bonus.</p>'+DAMAGE_TYPES.map(t=>`<fieldset><legend>${esc(t)}</legend>${field('Resistance',num(t+'-res',old[t]?.resistance??0,0,1000))}${field('Vulnerability',num(t+'-vul',old[t]?.vulnerability??0,0,1000))}${field('Immune',check(t+'-immune',old[t]?.immune))}</fieldset>`).join(''),null,el=>({energy:val(el,'energy'),traits:Object.fromEntries(DAMAGE_TYPES.map(t=>[t,{resistance:Number(val(el,t+'-res')),vulnerability:Number(val(el,t+'-vul')),immune:checked(el,t+'-immune')}]))}),'Save');
 if(!result)return;gm();
 if(JSON.stringify(flag(item,'damageTypeTraits')??{})!==JSON.stringify(old)||(flag(item,'damageType')??'')!==energy)throw Error('Item changed; reopen the editor.');
 const patch={[`flags.${SID}.damageTypeTraits`]:result.traits};if(item.type==='weapon')patch[`flags.${SID}.damageType`]=result.energy;
 if(!await item.update(patch))throw Error('Item update denied.');
}
async function editCharges(item){
 const old=readItemCharges(item);
 const next=await modal('Charge counter - '+item.name,field('Capacity (0 disables counter)',num('capacity',old?.capacity??0,0,1000))+field('Remaining',num('remaining',old?.remaining??0,0,1000))+'<p>Tracks a manual resource. Spending a charge does not cast a spell, pay an Action, or apply an effect.</p>',null,el=>{const capacity=Number(val(el,'capacity'));return {value:capacity?normalizeItemCharges({capacity,remaining:Number(val(el,'remaining'))}):null};},'Save');
 if(!next)return;gm();if(JSON.stringify(readItemCharges(item))!==JSON.stringify(old))throw Error('Charges changed; reopen the editor.');
 if(!await item.update({[`flags.${SID}.${ITEM_CHARGES_FLAG}`]:next.value}))throw Error('Item update denied.');
}
export async function manageItemMechanics(item){
 gm();const rows=readItemEffects(item);const kinds=['defense','check','temporary-wounds','situational-check',...(item.type==='weapon'?['weapon-bonus']:[]),...(item.type==='gear'&&!rows.some(r=>r.kind==='ammunition')?['ammunition']:[])];
 const result=await modal('Mechanical effects - '+item.name,`<select size="${Math.min(10,rows.length+kinds.length+2)}" required>${rows.map((r,i)=>`<option value="edit:${i}">${esc(r.label+' | '+describe(r))}</option>`).join('')}${kinds.map(k=>`<option value="new:${k}">+ ${esc(names[k])}</option>`).join('')}<option value="types">Damage types and protection</option><option value="charges">Charge counter (manual)</option></select>`,null,el=>el.querySelector('select').value,'Continue');
 if(!result)return;if(result==='types')return editTraits(item);if(result==='charges')return editCharges(item);
 const [mode,value]=result.split(':'),row=mode==='edit'?rows[Number(value)]:null;
 const edited=await editEffect(item,row,row?.kind??value);if(!edited)return;gm();
 if(JSON.stringify(readItemEffects(item))!==JSON.stringify(rows))throw Error('Item effects changed; reopen the editor.');
 const next=edited.remove?rows.filter(r=>r.id!==edited.remove):row?rows.map(r=>r.id===row.id?edited:r):[...rows,edited];
 if(!await item.update({[`flags.${SID}.${ITEM_EFFECTS_FLAG}`]:normalizeItemEffects(next,item.type)}))throw Error('Item update denied.');
}
export {spendItemCharge};
