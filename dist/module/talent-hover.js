import {talentRulesSummary} from './content-packs/talent-rules-summaries.js';

export function describeTalent(item,talent,catalog) {
  const definition=catalog.get(talent.id);
  const fields=[item?.system?.description,definition?.rulesSummary,definition?.description,
    item?.system?.rulesSummary,item?.system?.notes,talent.notes,talentRulesSummary(talent.label)];
  for(const field of fields){
    if(typeof field!=='string'||!field.trim()||field.startsWith('Catalog metadata only.')) continue;
    const value=field.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim();
    if(value)return value;
  }
  return 'No description available.';
}
export function attachTalentHover(root) {
  if(root.dataset.gvTalentHover)return;
  root.dataset.gvTalentHover='1';
  const selector='.genesys-talent-card-title button[data-talent-text]';
  let tip,current;
  function hide(){
    if(!tip)return;
    tip.remove(); current.removeAttribute('aria-describedby');
    tip=current=null;
    document.removeEventListener('scroll',hide,true);
    window.removeEventListener('blur',hide);
    document.removeEventListener('keydown',escape,true);
    observer.disconnect();
  }
  const escape=e=>{if(e.key==='Escape')hide();};
  const observer=new MutationObserver(()=>{if(!current?.isConnected)hide();});
  function display(e){
    const button=e.target.closest?.(selector);
    if(!button||current===button)return;
    hide();
    current=button;
    tip=document.createElement('aside');
    tip.className='gv-talent-tooltip';
    tip.id='gv-talent-'+Math.random().toString(36).slice(2);
    tip.setAttribute('role','tooltip');
    button.setAttribute('aria-describedby',tip.id);
    const heading=document.createElement('strong');
    heading.textContent=button.textContent;
    tip.append(heading,document.createTextNode(button.dataset.talentText));
    document.body.append(tip);
    const r=button.getBoundingClientRect();
    tip.style.left=Math.max(6,Math.min(innerWidth-tip.offsetWidth-6,r.left))+'px';
    tip.style.top=Math.max(6,r.bottom+tip.offsetHeight+12<innerHeight?r.bottom+6:r.top-tip.offsetHeight-6)+'px';
    document.addEventListener('scroll',hide,true);
    window.addEventListener('blur',hide);
    document.addEventListener('keydown',escape,true);
    observer.observe(document.body,{childList:true,subtree:true});
  }
  for(const event of ['pointerover','focusin'])root.addEventListener(event,display);
  for(const event of ['pointerout','focusout','click'])root.addEventListener(event,e=>{
    if(current?.contains(e.target)&&!current.contains(e.relatedTarget))hide();
  });
}
