import {badges} from './status-2018.js';
import {getActorSkillDefinitions,skillStateSnapshot} from './skills-service.js';
import {actorEffectiveSkillRank,actorAdversaryContext} from './adversary-service.js';

Hooks.once('ready', () => {
    let token, card, shift = false, x = 0, y = 0, frame;
    let leaving,overToken=false;
    function leave(){clearTimeout(leaving);leaving=setTimeout(()=>{if(!overToken&&!card?.matches(':hover')){token=null;hide();}},240);}
    function hide() {
        clearTimeout(leaving);
        card?.remove();
        card = null;
        cancelAnimationFrame(frame);
    }
    function reset() { shift = false; token = null; hide(); }
    function allowed() {
        return token && !token.destroyed && token.visible && token.isVisible !== false &&
            token.actor && (game.user.isGM || (!token.document.hidden && token.actor.isOwner));
    }
    function move() {
        if (!card) return;
        if (!allowed()) return hide();
        const w = card.offsetWidth, h = card.offsetHeight;
        const place = (p, size, limit) => Math.max(4, Math.min(limit-size-4, p+size+20 <= limit ? p+16 : p-size-16));
        card.style.left = place(x,w,innerWidth)+'px';
        card.style.top = place(y,h,innerHeight)+'px';
    }
    function show() {
        if (!shift || !allowed()) return hide();
        if (card) return;
        const actor = token.actor, s = actor.system;
        const {role,roleMinion,minionGroup:g,tracksStrain} = actorAdversaryContext(actor);
        card = document.createElement('aside');
        card.className = 'genesys-token-quick-stats';
        card.setAttribute('role','dialog');
        card.onpointerenter=()=>clearTimeout(leaving);
        card.onpointerleave=leave;
        function add(parent,tag,text) {
            const node = document.createElement(tag);
            node.textContent = text;
            parent.append(node);
            return node;
        }
        const title = add(card,'header',token.document.name || actor.name);
        card.insertAdjacentHTML('beforeend',badges(actor));
        const btn=(p,label,help,callback)=>{
          const button=add(p,'button',label);
          button.type='button';button.title=help;button.setAttribute('aria-label',help);
          button.onclick=async()=>{
            if(!allowed()||token.actor!==actor)return;
            button.disabled=true;
            try{await callback();}catch(e){ui.notifications.warn(e.message);}finally{button.disabled=false;}
          };
          return button;
        };
        btn(title,'✎','Open character sheet',()=>actor.sheet.render(true));
        const identity=add(card,'div','');identity.className='gv-identity';
        const portrait=add(identity,'img','');portrait.src=actor.img||'icons/svg/mystery-man.svg';
        const name=add(identity,'span',s.profile?.career||s.profile?.archetype||actor.name);
        add(name,'small',role.toUpperCase());
        const pair=(a,b)=>(a??0)+' / '+(b??0);
        const track=(key,label,max)=>{
          const value=Number(s[key]?.value??0);
          const row=add(card,'div','');row.className='gv-track '+key;
          const box=add(row,'div',label);add(box,'b',pair(value,max));
          const bar=add(box,'progress','');bar.max=Math.max(1,Number(max)||1);bar.value=value;
          for(const [delta,text] of [[-1,'−'],[1,'+']])btn(row,text,label+' '+text,async()=>{
             if(row.dataset.pending)return;
             row.dataset.pending='1';
             try{await actor.update({['system.'+key+'.value']:Math.max(0,Number(actor.system[key].value)+delta)});}
             finally{delete row.dataset.pending;}
          });
        };
        if(tracksStrain)track('strain','Strain',s.strain?.threshold);
        track('wounds','Wounds',roleMinion?g.groupWoundThreshold:s.wounds?.threshold);
        const stats=add(card,'section','');
        const cell=(label,value)=>add(add(stats,'div',label),'b',value??'–');
        for(const [i,key] of ['brawn','agility','intellect','cunning','willpower','presence'].entries())
          cell(['BRN','AGI','INT','CUN','WIL','PRE'][i],s.characteristics?.[key]);
        const defense=axis=>game.genesysPhysicalRules?.actorDefense?.(actor,axis)?.value??s.defense?.[axis];
        const values=add(card,'footer','');
        for(const [k,v] of [['Soak',game.genesysCombatRuntime?.actorCombatSnapshot(actor)?.soak??s.soak],['Melee',defense('melee')],['Ranged',defense('ranged')]])
          add(add(values,'div',k),'b',v??'–');
        if(roleMinion)add(add(values,'div','Members'),'b',pair(g.remainingMembers,g.members));
        const bar=add(card,'div','Initiative');bar.className='gv-quick-join';
        const linked=canvas.scene?.getFlag?.('genesys-vtt','initiativeState')?.entries?.some(e=>e.actorRef===actor.uuid);
        btn(bar,linked?'Encounter':'Join','Open encounter',async()=>{
          hide();
          const tracker=await import('./apps/encounter-tracker.js');
          tracker.openEncounterTracker();
          const api=await import('./initiative-service.js');
          if(!api.readSceneInitiativeState().entries.some(e=>e.actorRef===actor.uuid)){
            if(game.user.isGM)await api.addSceneInitiativeParticipant(actor);
            else await api.joinPopcorn(actor);
          }
        });
        let skills=[];
        try{
          const ranks=new Map(skillStateSnapshot(actor).map(r=>[r.id,r.rank]));
          skills=getActorSkillDefinitions(actor).map(d=>({label:d.label||d.name||d.id,rank:actorEffectiveSkillRank(actor,d.id,ranks.get(d.id))}));
        }catch{skills=Array.isArray(s.skills)?s.skills:[];}
        const list=add(card,'div','Skills');list.className='gv-quick-skills';
        add(list,'p',skills.filter(k=>k.rank>0).map(k=>(k.label||k.id)+' ×'+k.rank).join(', ')||'—');
        document.body.append(card);
        move();
    }
    function refresh() { if (card) { const {left,top}=card.style;hide();show();if(card)Object.assign(card.style,{left,top}); } }
    Hooks.on('hoverToken',(t,on) => {
        if (!on && t !== token) return;
        overToken=on;
        if(!on&&card){leave();return;}
        if(on&&t===token&&card){clearTimeout(leaving);return;}
        hide();
        token = on ? t : null;
        show();
    });
    Hooks.on('canvasTearDown',reset);
    Hooks.on('deleteToken',d => { if (d === token?.document) reset(); });
    Hooks.on('updateToken',d => { if (d === token?.document) refresh(); });
    Hooks.on('updateActor',a => { if (a === token?.actor || a.id === token?.actor?.id) refresh(); });
    for (const event of ['createItem','updateItem','deleteItem']) Hooks.on(event,item => { if (item.parent === token?.actor) refresh(); });
    Hooks.on('refreshToken',t => { if (t === token && card && !allowed()) hide(); });
    window.addEventListener('keydown',e => {
        if (e.key === 'Escape') { shift = false; hide(); }
        if (e.key === 'Shift' && !e.repeat && !e.target?.closest?.('input,textarea,select,[contenteditable=true]')) {
            shift = true;
            show();
        }
    },true);
    window.addEventListener('keyup',e => { if (e.key === 'Shift' && !e.shiftKey) { shift=false; hide(); } },true);
    window.addEventListener('pointermove',e => {
        x=e.clientX; y=e.clientY;
        if (card && !allowed())hide();
    },true);
    window.addEventListener('blur',reset);
    document.addEventListener('visibilitychange',reset);
    document.addEventListener('pointerleave',reset);
    window.addEventListener('resize',move);
});
