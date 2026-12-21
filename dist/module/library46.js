import {blade48} from './blade48.js';
import {catalog46} from './library-items46.js';
const choices={fantasy:'Fantasy only',Steampunk:'Fantasy + Steampunk',Modern:'Fantasy + Modern','Science Fiction':'Fantasy + Science Fiction','Weird War':'Fantasy + Weird War','Space Opera':'Fantasy + Space Opera',all:'All genres'};
Hooks.once('init',()=>game.settings.register('genesys-vtt','extraEquipment46',{
 scope:'world',config:true,type:String,default:'fantasy',choices,
 name:'Equipment Library · genres',
 hint:'Extra genres include technology attachments. Reopen the library after changing. Existing Items are kept.'
}));
const key=r=>[r.itemType??r.type,String(r.label??r.name).normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g,'')].join(':');
export function overlaps46(a,b){
 if(a.id===blade48.id)return b.id===blade48.id||b.flags?.['genesys-vtt']?.contentId===blade48.id||b.document?.flags?.['genesys-vtt']?.contentId===blade48.id;
 return key(a)===key(b)||a.id===b.id||a.sourceId===b.sourceId||a.sourceId===b.system?.provenance?.sourceId;
}
export function append46(base,settingId,mode=game.settings.get('genesys-vtt','extraEquipment46')){
 const out=[...base];
 for(const row of catalog46){
  const g=row.metadata.genre46;
  if(!(g==='Fantasy'||mode==='all'||mode===g||g==='Technology'&&mode!=='fantasy'&&Object.hasOwn(choices,mode)||g==='Shared'&&['Modern','Science Fiction'].includes(mode)))continue;
  if(!out.some(other=>overlaps46(row,other)))out.push({...structuredClone(row),settingId});
 }
 return out;
}
