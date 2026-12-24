import { postRollChat } from "./tome-roll.js";
import { rollNarrativeWithPresentation } from "./dice-renderer-bridge.js";
const LABELS = {
    boost: "Boost",
    ability: "Ability",
    proficiency: "Proficiency",
    setback: "Setback",
    difficulty: "Difficulty",
    challenge: "Challenge"
};
export function parsePoolFromElement(root) {
    const result = {
        boost: 0,
        ability: 0,
        proficiency: 0,
        setback: 0,
        difficulty: 0,
        challenge: 0
    };
    for (const key of Object.keys(result)) {
        const input = root.querySelector(`[data-die-count="${key}"]`);
        const value = Number(input?.value ?? 0);
        result[key] = Number.isFinite(value) ? Math.max(0, Math.trunc(value)) : 0;
    }
    return result;
}
export function formatPool(pool) {
    return Object.entries(pool)
        .filter(([, count]) => count > 0)
        .map(([type, count]) => `${count} ${LABELS[type]}`)
        .join(" · ") || "Empty pool";
}
function resultHeading(result) {
    return result.succeeded ? "SUCCESS" : "FAILURE";
}
export function escapeHtml(value) {
    return String(value ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");
}
function transferredDiceHtml(transfers = []) {
    if (!Array.isArray(transfers) || !transfers.length)
        return "";
    const labels = transfers.map((transfer) => `${Number(transfer.count ?? 1)} ${LABELS[transfer.dieType] ?? escapeHtml(transfer.dieType)} from ${escapeHtml(transfer.sourceActorName ?? "Unknown sender")}`);
    return `<p class="genesys-transferred-dice-used"><i class="fa-solid fa-share-nodes" aria-hidden="true"></i> <strong>Transferred dice:</strong> ${labels.join(" · ")}</p>`;
}
export function resultToChatHtml(result,info={}) {
    const names=['success','advantage','triumph','failure','threat','despair'];
    const symbol=(key)=>`<img src="systems/genesys-vtt/assets/ui/narrative-${key}.svg" alt="${key}">`;
    const dice=result.dice.map((die,index)=>{
        const icons=names.flatMap(key=>Array.from({length:Math.min(3,Number(die.symbols[key])||0)},()=>symbol(key)));
        const label=names.filter(key=>die.symbols[key]).map(key=>key+' ×'+die.symbols[key]).join(', ')||'blank';
        const type=Object.hasOwn(LABELS,die.type)?die.type:'ability';
        const title=LABELS[type]+' #'+(die.faceIndex+1)+' · '+escapeHtml(label);
        return `<span class="gv-face gv-${type}" data-die-index="${index}" data-die-type="${type}" data-face-index="${Number(die.faceIndex)}" title="${title}" aria-label="${title}">${icons.join('')}</span>`;
    }).join('');
    const actor=info.actor??(info.actorId?globalThis.game?.actors?.get?.(info.actorId):null);
    const person=actor?.name||info.alias;
    const art=(src,cls)=>src?`<img class="${cls}" src="${escapeHtml(src)}" alt="">`:'';
    const item=info.item?.name||info.itemName;
    const heading=info.title||'Narrative Dice';
    const pool=result.pool??result.dice.reduce((p,d)=>{p[d.type]=(p[d.type]??0)+1;return p;},{});
    const poolFaces=Object.keys(LABELS).map(key=>Array.from({length:pool[key]||0},()=>
        `<span class="gv-pool-die gv-${key}" title="${LABELS[key]}" aria-label="${LABELS[key]}"></span>`).join('')).join('');
    const fold=(label,body)=>body?.trim()?`<details><summary>${label}</summary><div>${body}</div></details>`:'';
    const damage=result.succeeded&&info.damage;
    const line=damage?`<div class="gv-damage">
        <span>Damage<b>${Number(damage.before)}</b></span>
        <span>Soak<b>${damage.soak?'−':''}${Number(damage.soak)}</b></span>
        ${damage.absorbed?'<span>Temporary Wounds<b>-'+Number(damage.absorbed)+'</b></span>':''}
        <span>Total Damage<b>${Number(damage.total)}</b></span>
    </div>${damage.track==='strain'?'<small>Strain damage</small>':''}
    ${damage.total!==Math.max(0,damage.before-damage.soak-(damage.absorbed??0))?'<small>Additional reduction included · see Damage Details</small>':''}`:'';
    const trace=info.trace;
    const changes=trace?['base','afterAdditions','afterUpgrades','afterDowngrades','afterRemovals'].map((key,i)=>{
        const labels=['Base','Additions','Upgrades','Downgrades','Removals'];
        return trace[key]?`<p><b>${labels[i]}</b> · ${escapeHtml(formatPool(trace[key]))}</p>`:'';
    }).join(''):'';
    if(info.initiative){
        const net=names.filter(k=>Number(result.net?.[k])>0||k==='success'||k==='advantage')
          .map(k=>'<span title="'+k+'">'+(Number(result.net?.[k])||0)+' '+symbol(k)+'</span>').join('');
        return `<section class="genesys-chat-roll gv-roll gv-onyx">
        <div class="gv-speaker">${art(actor?.img,'gv-portrait')}<div><strong>${escapeHtml(person)}</strong><span>${escapeHtml(heading)} · ${escapeHtml(info.subtitle)}</span></div></div>
        <div class="gv-pool-row"><div class="gv-caption">Dice Pool</div><div class="gv-pool">${poolFaces}</div></div>
        <div class="gv-outcome"><div class="gv-faces">${dice}</div><div class="gv-net15">${net}</div></div></section>`;
    }
    return `<section class="genesys-chat-roll gv-roll gv-onyx">
      <div class="gv-speaker">${art(actor?.img,'gv-portrait')}<div>
        ${person?`<strong>${escapeHtml(person)}</strong>`:''}
        <span>${escapeHtml(heading)}</span>
      </div></div>
      ${item?`<div class="gv-item">${art(info.item?.img,'gv-item-art')}${escapeHtml(item)}</div>`:''}
      ${info.subtitle?`<small>${escapeHtml(info.subtitle)}</small>`:''}
      <div class="gv-pool-row"><div class="gv-caption">Dice Pool</div>
      <div class="gv-pool" title="${escapeHtml(formatPool(pool))}">${poolFaces||'—'}</div></div>
      <div class="gv-caption">Roll</div>
      <div class="gv-outcome">
      <div class="${result.succeeded?'gv-win':'gv-loss'}">
      <div class="gv-faces">${dice||'—'}</div>
      <header><strong>${resultHeading(result)}</strong></header>
      <div class="gv-net15 gv-net34">${names.filter(k=>Number(result.net?.[k])>0).map(k=>'<span title="'+k+'">'+Number(result.net[k])+' '+symbol(k)+'</span>').join('')}</div>
      ${line}
      ${info.notice?`<small class="gv-notice">${escapeHtml(info.notice)}</small>`:''}
      <div class="gv-folds">
      ${fold('Dice Pool',(info.poolInfo||'')+changes+'<p><b>Final</b> · '+escapeHtml(formatPool(pool))+'</p>')}
      ${fold('Modifiers',(info.modifiers||'')+transferredDiceHtml(result.transferredDice))}
      ${fold('Damage Details',damage?info.breakdown:'')}
      ${fold('Effects',info.effects)}
      </div></div></div>
    </section>`;
}
export async function rollPoolToChat(pool, speakerAlias, actorId = "") {
    const { result } = await rollNarrativeWithPresentation(pool, {
        sourceType: "quick-dice-pool",
        sourceLabel: "Quick Dice Pool",
        speakerAlias,
        actorName: speakerAlias,
        actorId
    });
    const data = {
        content: resultToChatHtml(result,{actorId,alias:speakerAlias,title:"Quick Dice Pool"})
    };
    if (speakerAlias)
        data.speaker = { alias: speakerAlias };
    await postRollChat(data, result, false, {actorId,title:"Quick Dice Pool"});
    return result;
}
//# sourceMappingURL=dice-ui.js.map
