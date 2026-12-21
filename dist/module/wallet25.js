// The legacy balance is the number of silver coins. Retain the actual distribution.
const keys=["platinum","gold","value","copper"];
const labels=["Platinum","Gold","Silver","Copper"];
const read=actor=>keys.map(k=>actor.system.currency?.[k]??0);
const canEdit=actor=>actor?.isOwner && !actor.pack && typeof actor.update==="function";
function rate(key){
    const n=game.settings.get("genesys-vtt",key);
    return Number.isInteger(n)&&n>=1&&n<=100?n:10;
}
export function rates(){
    const c=rate("copperPerSilver"),s=rate("silverPerGold"),g=rate("goldPerPlatinum");
    return [g*s*c,s*c,c,1];
}
export function total(counts,units){
    if(counts.length!==4||counts.some(v=>!Number.isSafeInteger(v)||v<0))throw Error("Enter whole, non-negative coin counts.");
    const n=counts.reduce((sum,v,i)=>sum+v*units[i],0);
    if(!Number.isSafeInteger(n))throw Error("This balance is too large.");
    return n;
}
export function change(n,units){
    if(n<0)throw Error("Not enough money.");
    if(!Number.isSafeInteger(n))throw Error("This balance is too large.");
    return units.map(unit=>{const amount=Math.floor(n/unit);n%=unit;return amount;});
}
function money(n,units){
    const rest=n%units[2];
    return Math.floor(n/units[2])+" S"+(rest?" + "+rest+" C":"");
}
export function walletButton(actor,currency,editable){
    const button=document.createElement("button"),multi=currency.source==="coins";
    button.type="button";button.className="genesys-header-resource wallet25";
    button.disabled=!(editable&&canEdit(actor));
    function paint(){
        const counts=actor?read(actor):[0,0,0,0];
        button.replaceChildren();
        const lines=counts.map((v,i)=>labels[i]+" · "+v);
        if(multi){
            counts.forEach((v,i)=>{
                const cell=document.createElement("span"),mark=document.createElement("b"),amount=document.createElement("span");
                mark.textContent=labels[i][0];amount.textContent=String(v);
                cell.append(mark,amount);button.append(cell);
            });
            button.title=lines.join("   ")+"\nTotal · "+money(total(counts,rates()),rates());
        }else{
            button.classList.add("single25");
            button.textContent=(currency.short||currency.label)+" "+counts[2]+" · Reserve";
            button.title=currency.label+" · "+counts[2]+"\nStored separately · "+[lines[0],lines[1],lines[3]].join(", ");
        }
        if(!button.disabled)button.title+="\nEdit wallet";
        button.setAttribute("aria-label",button.title);
    }
    paint();
    button.addEventListener("click",()=>{if(canEdit(actor)&&editable)openWallet(actor,multi,currency,paint);});
    return button;
}
function openWallet(actor,multi,currency,paint){
    const before=read(actor),units=rates(),dialog=document.createElement("dialog");
    dialog.className="wallet25-editor";
    dialog.innerHTML=`<form>
      <header><strong>Wallet</strong><button type="button" aria-label="Close">×</button></header>
      <p></p><div class="coins25-fields"></div>
      <output aria-live="polite"></output>
      <aside><button type="button">Exchange</button><small>Use the fewest coins</small></aside>
      <div role="alert"></div><footer><button type="button">Cancel</button><button type="submit">Save</button></footer>
    </form>`;
    const form=dialog.querySelector("form"),grid=form.querySelector(".coins25-fields"),error=form.querySelector('[role="alert"]');
    const exchange=form.querySelector("aside button"),save=form.querySelector('[type="submit"]');
    form.querySelector("p").textContent=multi?
        '1 P = '+units[0]/units[1]+' G　·　1 G = '+units[1]/units[2]+' S　·　1 S = '+units[2]+' C':
        'Other coins are held in reserve. Switch to four coins to edit them.';
    form.querySelector("aside").hidden=!multi;
    const inputs=labels.map((name,i)=>{
        const label=document.createElement("label"),input=document.createElement("input");
        label.textContent=!multi&&i===2?currency.label:name;input.type="number";input.step="1";input.min="0";input.required=true;
        input.value=before[i];input.disabled=!multi&&i!==2;label.append(input);grid.append(label);return input;
    });
    const values=()=>inputs.map(input=>input.valueAsNumber);
    function preview(){
        const out=form.querySelector("output");error.textContent="";
        try{
            const n=total(values(),units);
            out.textContent=multi?"Total · "+money(n,units):currency.label+" · "+values()[2];
            exchange.disabled=save.disabled=false;
        }catch(e){error.textContent=e.message;out.textContent="";exchange.disabled=save.disabled=true;}
    }
    form.oninput=preview;
    exchange.onclick=()=>{
        change(total(values(),units),units).forEach((v,i)=>inputs[i].value=v);
        preview();
    };
    form.querySelector("header button").onclick=form.querySelector("footer button").onclick=()=>dialog.close();
    dialog.onclose=()=>dialog.remove();
    form.onsubmit=async e=>{
        e.preventDefault();if(save.disabled)return;
        try{
            const counts=values();total(counts,units);
            if(!canEdit(actor)||read(actor).some((n,i)=>n!==before[i])||rates().some((n,i)=>n!==units[i]))
                throw Error("Wallet changed. Reopen it before saving.");
            const patch={};
            counts.forEach((v,i)=>{if(v!==before[i]&&(multi||i===2))patch["system.currency."+keys[i]]=v;});
            if(Object.keys(patch).length){
                save.disabled=true;form.inert=true;dialog.oncancel=e=>e.preventDefault();
                await actor.update(patch);paint();
            }
            dialog.close();
        }catch(err){form.inert=false;dialog.oncancel=null;save.disabled=false;error.textContent=err.message;}
    };
    document.body.append(dialog);preview();dialog.showModal();inputs[2].focus();inputs[2].select();
}
