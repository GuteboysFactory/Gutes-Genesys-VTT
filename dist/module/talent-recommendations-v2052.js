import {catalog} from './talent-map26.js';
import {getActorProfileId,getActorSkillDefinitions} from './skills-service.js';
import {REALMS_OF_TERRINOTH_CAREERS} from './content-packs/realms-of-terrinoth-character-creation.js';

// Recommendations are editorial guidance, never purchase requirements or automation.
const MELEE=['brawl','melee','melee-light','melee-heavy'];
const RANGED=['ranged','ranged-light','ranged-heavy'];
const MAGIC=['arcana','divine','primal','runes','verse'];
const KNOWLEDGE=['knowledge','knowledge-adventuring','knowledge-geography','knowledge-lore','knowledge-forbidden'];
const SOCIAL=['charm','coercion','deception','leadership','negotiation'];
const general=new Set(['core-talent:grit','core-talent:toughened','core-talent:durable','core-talent:dedication','core-talent:second-wind','core-talent:knack-for-it','core-talent:natural','core-talent:master','core-talent:defensive','core-talent:enduring','core-talent:jump-up','core-talent:painkiller-specialization','terrinoth-talent:heroic-recovery','core-talent:heroic-will','terrinoth-talent:zealous-fire','expanded5:rapid-recovery','expanded5:rapid-reaction','expanded5:blooded','expanded5:confidence','expanded5:hard-headed','expanded5:deep-pockets','expanded5:touch-of-fate','expanded5:well-rounded','expanded5:resolve','expanded5:second-chances','expanded5:well-read','expanded5:toughened-improved']);
const related=new Map();
const link=(prefix,ids,skills)=>{for(const slug of ids.split(' '))if(slug)related.set(`${prefix}:${slug}`,skills);};
link('terrinoth-talent','block bulwark challenge grapple dirty-tricks tumble',MELEE);
link('terrinoth-talent','shapeshifter',['primal','brawl']);
link('core-talent','body-guard quick-draw',[...MELEE,...RANGED]);
link('core-talent','animal-companion',['survival','riding']);
link('expanded5','iaijutsu-training knockout-punch street-fighter headbutt knockdown multiple-opponents resist-disarm stunning-blow unarmed-parry disarm extended-reach feint feral-strength frenzied-attack iron-body lethal-blows martial-grace martial-weapons-master pin scything-strike stunning-blow-improved sunder-expertise takedown overbalance',MELEE);
link('expanded5','armor-master armor-master-improved armor-master-supreme combat-veteran formation-tactics formation-tactics-improved body-guard-improved',[...MELEE,'resilience','leadership']);
link('expanded5','strong-arm precise-aim prime-positions prophetic-aim steady-aim',[...RANGED]);
link('expanded5','animal-expertise beast-wrangler hunter-s-quarry hunter-s-quarry-improved cunning-snare spur spur-improved',['survival','riding']);
link('expanded5','stalker ambush shortcut shortcut-improved lose-them',['stealth','coordination','skulduggery','survival']);
link('expanded5','black-market-contacts wheel-and-deal blackmail deceptive-taunt distracting-behavior distracting-behavior-improved cunning-persona double-talk plausible-deniability informant street-smarts',['streetwise','deception','negotiation','skulduggery']);
link('expanded5','smooth-talker soothing-tone command cutting-question haughty-demeanor probing-question scathing-tirade scathing-tirade-improved scathing-tirade-supreme congenial disarming-smile intimidating nobody-s-fool commanding-presence savvy-negotiator incite-rebellion',SOCIAL);
link('expanded5','construction-specialist creative-design quick-fix tinkerer',['mechanics','alchemy']);
link('expanded5','physician combat-medicine it-s-not-that-bad',['medicine']);
link('expanded5','knowledge-specialization museum-worthy know-it-all researcher reconstruct-the-scene skilled-teacher valuable-facts supporting-evidence seen-a-lot-of-things',KNOWLEDGE);
link('expanded5','alchemical-arts',['alchemy']);
link('expanded5','mystic-theurge center-of-being intuitive-casting overchannel familiar pact-magic prepared-spell blood-magic bonded-implement combat-caster distant-spell forbidden-knowledge lingering-spell maximize-spell shape-spell faith-healing quickened-spell reflexive-barrier vision-of-the-future bouncing-spell',MAGIC);
link('expanded5','turn-undead mage-hunter',['discipline']);
link('expanded5','pinning-fire',RANGED);
link('expanded5','life-or-death sneak-attack fighter-s-stance',[...MELEE,...RANGED]);
link('expanded5','shield-master assassin-strike finesse-improved flurry-of-blows barbaric-strength',MELEE);
link('expanded5','thorough-assessment specialist-knowledge',KNOWLEDGE);
link('expanded5','respected street-slang',SOCIAL);
link('expanded5','catfall',['athletics','coordination']);
for(const id of ['adroitness','blindsense','deflect-spell','magic-resistance'])general.add(`expanded5:${id}`);
link('expanded5','uncanny-senses constant-vigilance',['perception','vigilance']);
link('expanded5','physical-training burly brace',['athletics','resilience']);

// Deliberate preference for recognizable starting builds; actual skill choices also drive the score.
const preference={
 warrior:['core-talent:parry','core-talent:toughened','core-talent:durable','terrinoth-talent:challenge','terrinoth-talent:block','terrinoth-talent:bulwark'],
 mage:['terrinoth-talent:signature-spell','core-talent:grit','core-talent:second-wind','terrinoth-talent:conduit'],
 runemaster:['terrinoth-talent:signature-spell','core-talent:grit','terrinoth-talent:conduit'],
 disciple:['terrinoth-talent:battle-casting','terrinoth-talent:signature-spell','core-talent:grit'],
 primalist:['terrinoth-talent:natural-communion','core-talent:animal-companion','terrinoth-talent:signature-spell'],
 envoy:['core-talent:proper-upbringing','core-talent:clever-retort','core-talent:inspiring-rhetoric','core-talent:counteroffer'],
 scholar:['terrinoth-talent:apothecary','core-talent:surgeon','terrinoth-talent:flash-of-insight','core-talent:inventor'],
 scout:['core-talent:forager','core-talent:hamstring-shot','core-talent:heightened-awareness','core-talent:eagle-eyes'],
 scoundrel:['core-talent:know-somebody','core-talent:quick-draw','terrinoth-talent:backstab','core-talent:unremarkable']
};
const norm=x=>String(x??'').trim().toLowerCase();
export const TALENT_FIT_LABELS=Object.freeze({3:'Strong fit',2:'Good fit',1:'General choice',0:'Not rated'});

export function careerTalentContext(actor,options={}){
 const settingId=options.settingId??getActorProfileId(actor);
 const definitions=options.skillDefinitions??getActorSkillDefinitions(actor);
 const careers=options.careers??globalThis.game?.genesysContent?.getContent?.('careers',{settingId})??[];
 const available=careers.length?careers:settingId==='realms-of-terrinoth'?REALMS_OF_TERRINOTH_CAREERS:[];
 const raw=String(actor?.system?.profile?.career??'').trim();
 const skills=Array.isArray(actor?.system?.skills)?actor.system.skills:[];
 const candidates=available.flatMap(c=>[{...c,key:c.id},...(c.variants??[]).map(v=>({...c,...v,key:v.id,careerSkills:(c.careerSkills??[]).map(id=>id===v.replaceCareerSkill?.remove?v.replaceCareerSkill.add:id)}))]);
 const career=candidates.find(c=>[c.id,c.label,c.key].some(v=>norm(v)===norm(raw)&&norm(raw)!==''));
 const active=new Set(definitions.map(s=>s.id));
 // Live career flags also cover custom Careers and later skill changes.
 const marked=skills.filter(s=>s.career===true).map(s=>s.id);
 const careerSkills=new Set((marked.length?marked:career?.careerSkills??[]).filter(id=>active.has(id)));
 const ranks=new Map(skills.filter(s=>active.has(s.id)).map(s=>[s.id,Math.max(0,Number(s.rank)||0)]));
 return {label:career?.label||raw||'Your Career Skills',key:career?.key?.split(':').at(-1)||'',careerSkills,ranks,definitions,active};
}

function exactSkillLinks(talent,context){
 const official=catalog[talent.id];
 const explicit=[...(official?.skills??[]),...(related.get(talent.id)??related.get(String(talent.id).replace(/-(improved|supreme)$/,''))??[])];
 for(const tag of talent.tags??[])if(String(tag).startsWith('skill:'))explicit.push(String(tag).slice(6));
 for(const rule of talent.rules??[]){
  for(const tag of [...(rule.predicate?.all??[]),...(rule.predicate?.any??[])])if(String(tag).startsWith('skill:'))explicit.push(String(tag).slice(6));
  if(typeof rule.effect?.skillId==='string')explicit.push(rule.effect.skillId);
  if(Array.isArray(rule.effect?.skillIds))explicit.push(...rule.effect.skillIds);
 }
 // Adapt generic skill IDs to the current setting, never infer from a custom talent's title.
 const expand=id=>id==='melee'?['melee','melee-light','melee-heavy']:id==='ranged'?RANGED:id==='knowledge'?KNOWLEDGE:[id];
 return [...new Set(explicit.flatMap(expand))].filter(id=>context.active.has(id));
}

export function recommendTalent(talent,context){
 const result=(level,reason)=>({level,label:TALENT_FIT_LABELS[level],reason});
 const labels=ids=>ids.map(id=>context.definitions.find(s=>s.id===id)?.label??id).join(', ');
 const skills=exactSkillLinks(talent,context);
 const matching=skills.filter(id=>context.careerSkills.has(id));
 const trained=skills.filter(id=>(context.ranks.get(id)??0)>0);
 const grants=catalog[talent.id]?.career??[];
 // A pure career-skill grant is not recommended as a benefit when all its skills already are career skills.
 if(grants.length){
  const missing=grants.filter(id=>context.active.has(id)&&!context.careerSkills.has(id));
  if(!missing.length)return result(0,'The linked skills are already Career Skills, or are unavailable in this setting.');
  if(matching.length||trained.length)return result(2,`Develop your Career Skills: ${labels(missing)}.`);
  return result(0,'An optional change of career direction.');
 }
 if(preference[context.key]?.includes(talent.id)&&(matching.length||trained.length||!skills.length))return result(3,`Suggested for ${context.label}${matching.length?`: ${labels(matching)}`:''}.`);
 if(matching.length){
  const strong=matching.some(id=>(context.ranks.get(id)??0)>0)||matching.length>=2||skills.length===1||skills.every(id=>MAGIC.includes(id));
  return result(strong?3:2,`Matches Career Skills: ${labels(matching)}.`);
 }
 if(trained.length)return result(2,`Supports your trained skills: ${labels(trained)}.`);
 if(general.has(talent.id))return result(1,'Flexible choice useful across Careers.');
 return result(0,'No specific Career match has been identified.');
}

export function talentFitVisible(mode,level){return mode==='off'||mode==='all'||(mode==='strong'?Number(level)===3:Number(level)>0);}
