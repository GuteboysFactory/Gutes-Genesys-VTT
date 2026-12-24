import {isGenesysActor} from '../domain/adversaries/actor-types.js';
import { uuidResolver } from "./m1-platform.js";
import { discoverableTargetActors, actorTargetAllowed, worldTargetAllowed, currentTargetTokens, sceneTargetAllowed } from './target-visibility-v2052.js';
import { localLabel } from './privacy27.js';
const SYSTEM_ID = "genesys-vtt";
const INBOX_FLAG = "narrativeDiceInbox";
const SOCKET_CHANNEL = `system.${SYSTEM_ID}`;
const SOCKET_PROTOCOL = "genesys-narrative-dice-transfer-v1";
const REQUEST_TIMEOUT_MS = 7000;
const pendingRequests = new Map();

function text(value, fallback = "") {
    const normalized = String(value ?? fallback).trim();
    return normalized || fallback;
}

function integer(value, fallback = 0, min = 0, max = 20) {
    const number = Math.trunc(Number(value));
    return Number.isFinite(number) ? Math.max(min, Math.min(max, number)) : fallback;
}

function transferId() {
    return `transfer:${Date.now()}:${Math.random().toString(36).slice(2, 9)}`;
}

function requestId() {
    return `request:${Date.now()}:${Math.random().toString(36).slice(2, 9)}`;
}

export function normalizeNarrativeDieTransfer(raw = {}) {
    const dieType = raw.dieType === "setback" ? "setback" : "boost";
    return {
        id: text(raw.id, transferId()),
        dieType,
        count: raw.count===-1&&dieType==='setback'?-1:integer(raw.count, 1, 1, 5),
        ...(raw.attackOnly===true?{attackOnly:true,against:text(raw.against)}:{}),
        ...(['session','any'].includes(raw.reserve44)?{reserve44:raw.reserve44,session44:raw.session44,armed44:raw.armed44===true}:{}),
        sourceActorId: text(raw.sourceActorId),
        sourceActorUuid: text(raw.sourceActorUuid),
        sourceActorName: text(raw.sourceActorName, "Unknown sender"),
        sourceUserId: text(raw.sourceUserId),
        createdAt: integer(raw.createdAt, Date.now(), 0, Number.MAX_SAFE_INTEGER)
    };
}

export function normalizeNarrativeDiceInbox(raw) {
    if (!Array.isArray(raw))
        return [];
    return raw.map(normalizeNarrativeDieTransfer);
}

export function applyNarrativeDiceTransfers(pool = {}, inbox = []) {
    const normalizedInbox = normalizeNarrativeDiceInbox(inbox);
    const adjustedPool = {
        boost: integer(pool.boost),
        ability: integer(pool.ability),
        proficiency: integer(pool.proficiency),
        setback: integer(pool.setback),
        difficulty: integer(pool.difficulty),
        challenge: integer(pool.challenge)
    };
    for (const transfer of normalizedInbox)
        adjustedPool[transfer.dieType] += transfer.count;
    adjustedPool.setback=Math.max(0,adjustedPool.setback);
    return { pool: adjustedPool, consumed: normalizedInbox };
}

export function summarizeNarrativeDiceInbox(inbox = []) {
    return normalizeNarrativeDiceInbox(inbox).reduce((summary, transfer) => {
        summary[transfer.dieType] += transfer.count;
        return summary;
    }, { boost: 0, setback: 0 });
}

export function readNarrativeDiceInbox(actor) {
    return allDice44(actor).filter(t=>!t.reserve44||t.armed44);
}
export function allDice44(actor){
    const session=globalThis.game?.settings?.get?.(SYSTEM_ID,'sessionState');
    return normalizeNarrativeDiceInbox(actor?.getFlag?.(SYSTEM_ID, INBOX_FLAG)).filter(t=>t.reserve44!=='session'||session?.active&&session.number===t.session44);
}

async function resolveActor(reference) {
    if (!reference)
        return null;
    if (typeof reference === "object" && reference.documentName === "Actor")
        return reference;
    const value = text(reference);
    const direct = globalThis.game?.actors?.get?.(value);
    if (direct)
        return direct;
    if (typeof uuidResolver() === "function") {
        const document = await uuidResolver()(value);
        if (document?.documentName === "Actor")
            return document;
    }
    return null;
}

function activePrimaryGm() {
    return Array.from(globalThis.game?.users?.contents ?? globalThis.game?.users ?? [])
        .filter((user) => user?.active && user?.isGM)
        .sort((a, b) => String(a.id).localeCompare(String(b.id)))[0] ?? null;
}

async function appendTransfer(targetActor, transfer) {
    if (!targetActor?.setFlag)
        throw new Error("The receiving Actor could not be updated.");
    const inbox = allDice44(targetActor);
    inbox.push(normalizeNarrativeDieTransfer(transfer));
    await targetActor.setFlag(SYSTEM_ID, INBOX_FLAG, inbox);
    return inbox;
}

function makeTransfer(sourceActor, dieType, count, scope={}) {
    const session=game.settings.get(SYSTEM_ID,'sessionState');
    if(scope.reserve44==='session'&&!session?.active)throw Error('Start a session or choose Once any time.');
    return normalizeNarrativeDieTransfer({
        reserve44:scope.reserve44,session44:session?.number,
        attackOnly:scope.attackOnly,against:scope.against,
        id: transferId(),
        dieType,
        count,
        sourceActorId: sourceActor?.id,
        sourceActorUuid: sourceActor?.uuid,
        sourceActorName: sourceActor?.name,
        sourceUserId: globalThis.game?.user?.id,
        createdAt: Date.now()
    });
}

async function relayTransfer(sourceActor, targetActor, transfer) {
    const gm = activePrimaryGm();
    if (!gm)
        throw new Error("A GM must be online to send dice to an Actor you do not own.");
    const id = requestId();
    const response = new Promise((resolve, reject) => {
        const timer = globalThis.setTimeout(() => {
            pendingRequests.delete(id);
            reject(new Error("The GM relay did not answer. Please try again."));
        }, REQUEST_TIMEOUT_MS);
        pendingRequests.set(id, { resolve, reject, timer });
    });
    globalThis.game.socket.emit(SOCKET_CHANNEL, {
        protocol: SOCKET_PROTOCOL,
        type: "transfer-request",
        requestId: id,
        requesterUserId: globalThis.game.user.id,
        sourceActorUuid: sourceActor.uuid ?? sourceActor.id,
        targetActorUuid: targetActor.uuid ?? targetActor.id,
        transfer
    });
    await response;
}

export async function sendNarrativeDice(sourceActorReference, targetActorReference, dieType, count = 1, scope={}) {
    const sourceActor = await resolveActor(sourceActorReference);
    const targetActor = await resolveActor(targetActorReference);
    if (!sourceActor)
        throw new Error("The sending Actor could not be resolved.");
    if (!targetActor)
        throw new Error("The receiving Actor could not be resolved.");
    if (!globalThis.game?.user?.isGM && !sourceActor.isOwner)
        throw new Error("You must own the sending Actor.");
    if (!actorTargetAllowed(targetActor)) throw new Error("The receiving Actor is not available.");
    const transfer = makeTransfer(sourceActor, dieType, count, scope);
    if(sourceActor.system?.role!=='pc'&&targetActor.system?.role==='pc'){
      transfer.sourceActorName='GM';transfer.sourceActorId='';transfer.sourceActorUuid='';
    }
    if (globalThis.game?.user?.isGM || targetActor.isOwner)
        await appendTransfer(targetActor, transfer);
    else
        await relayTransfer(sourceActor, targetActor, transfer);
    globalThis.Hooks?.callAll?.("genesysVttNarrativeDiceTransferred", sourceActor, targetActor, transfer);
    return transfer;
}

const consuming44=new Set();
export async function consumeNarrativeDiceForActor(actor,pool={},targetUuid="",selection){
    if(consuming44.has(actor.uuid))throw Error('Wait for the current roll.');
    consuming44.add(actor.uuid);
    try{return await consume44(actor,pool,targetUuid,selection)}finally{consuming44.delete(actor.uuid)}
}
async function consume44(actor, pool = {}, targetUuid="",selection) {
    const selected=new Set(diceSelection44(actor,selection).map(t=>t.id));
    const inbox = allDice44(actor);
    if (!inbox.length)
        return { pool: applyNarrativeDiceTransfers(pool, []).pool, consumed: [] };
    if (!globalThis.game?.user?.isGM && !actor?.isOwner)
        return { pool: applyNarrativeDiceTransfers(pool, []).pool, consumed: [] };
    const matches=t=>selected.has(t.id)&&(!t.attackOnly||!!targetUuid&&(!t.against||t.against===targetUuid));
    const adjusted=applyNarrativeDiceTransfers(pool,inbox.filter(matches));
    if(!adjusted.consumed.length)return adjusted;
    await actor.setFlag(SYSTEM_ID,INBOX_FLAG,inbox.filter(t=>!matches(t)));
    globalThis.Hooks?.callAll?.("genesysVttNarrativeDiceConsumed", actor, adjusted.consumed);
    return adjusted;
}

function actorForContext(context = {}) {
    const actorId = text(context.actorId);
    if (actorId) {
        const direct = globalThis.game?.actors?.get?.(actorId);
        if (direct)
            return direct;
    }
    const actorName = text(context.actorName ?? context.speakerAlias);
    if (!actorName)
        return null;
    const worldActors = Array.from(globalThis.game?.actors ?? []).filter((actor) => actor?.name === actorName);
    const owned = worldActors.find((actor) => actor?.isOwner);
    if (owned)
        return owned;
    const tokenActor = Array.from(globalThis.canvas?.tokens?.placeables ?? [])
        .map((token) => token?.actor)
        .find((actor) => actor?.name === actorName && actor?.isOwner);
    return tokenActor ?? worldActors[0] ?? null;
}

export async function consumeNarrativeDiceForContext(context = {}, pool = {}) {
    const actor = actorForContext(context);
    if (!actor)
        return { pool: applyNarrativeDiceTransfers(pool, []).pool, consumed: [] };
    return consumeNarrativeDiceForActor(actor, pool);
}

export function listNarrativeDiceRecipients() {
    return discoverableTargetActors()
        .map((actor) => {
            let name = localLabel(actor);
            if (!worldTargetAllowed(actor) && name === actor.name) {
                const token = currentTargetTokens().find(t => sceneTargetAllowed(t) && t.actor.uuid === actor.uuid);
                name = token?.name ?? name;
            }
            return { id: actor.id, uuid: actor.uuid ?? actor.id, name, isOwner: Boolean(actor.isOwner) };
        })
        .sort((a, b) => String(a.name).localeCompare(String(b.name)));
}

async function handleSocketMessage(message) {
    if (message?.protocol !== SOCKET_PROTOCOL)
        return;
    if (message.type === "transfer-result" && message.requesterUserId === globalThis.game?.user?.id) {
        const pending = pendingRequests.get(message.requestId);
        if (!pending)
            return;
        globalThis.clearTimeout(pending.timer);
        pendingRequests.delete(message.requestId);
        if (message.ok)
            pending.resolve(message.transfer);
        else
            pending.reject(new Error(text(message.error, "The GM relay rejected the transfer.")));
        return;
    }
    if (message.type !== "transfer-request" || !globalThis.game?.user?.isGM || activePrimaryGm()?.id !== globalThis.game.user.id)
        return;
    let response;
    try {
        const requestingUser = globalThis.game.users?.get?.(message.requesterUserId);
        const sourceActor = await resolveActor(message.sourceActorUuid);
        const targetActor = await resolveActor(message.targetActorUuid);
        if (!requestingUser || !sourceActor || !targetActor)
            throw new Error("The relay could not resolve the user or Actors.");
        if (!requestingUser.isGM && !sourceActor.testUserPermission?.(requestingUser, "OWNER"))
            throw new Error("The sender does not own the source Actor.");
        const transfer = normalizeNarrativeDieTransfer({
            id: message.transfer?.id,reserve44:message.transfer?.reserve44,session44:game.settings.get(SYSTEM_ID,"sessionState")?.number,
            dieType: message.transfer?.dieType,
            count: message.transfer?.count,attackOnly:message.transfer?.attackOnly,against:message.transfer?.against,
            sourceActorId: sourceActor.id,
            sourceActorUuid: sourceActor.uuid,
            sourceActorName: sourceActor.name,
            sourceUserId: requestingUser.id,
            createdAt: message.transfer?.createdAt
        });
        await appendTransfer(targetActor, transfer);
        response = { ok: true, transfer };
    }
    catch (error) {
        response = { ok: false, error: text(error?.message, "The transfer failed.") };
    }
    globalThis.game.socket.emit(SOCKET_CHANNEL, {
        protocol: SOCKET_PROTOCOL,
        type: "transfer-result",
        requestId: message.requestId,
        requesterUserId: message.requesterUserId,
        ...response
    });
}

function api() {
    return Object.freeze({
        protocol: SOCKET_PROTOCOL,
        readInbox: readNarrativeDiceInbox,
        summarizeInbox: summarizeNarrativeDiceInbox,
        listRecipients: listNarrativeDiceRecipients,
        send: sendNarrativeDice,
        consumeForActor: consumeNarrativeDiceForActor
    });
}

globalThis.Hooks?.once?.("ready", () => {
    globalThis.game.socket.on(SOCKET_CHANNEL, (message) => void handleSocketMessage(message));
    Object.defineProperty(globalThis.game, "genesysNarrativeDice", { configurable: true, value: api() });
    console.log(`genesys-vtt | Narrative Dice Transfer ready (${SOCKET_PROTOCOL})`);
});

// A selection contains opaque IDs only. Never accept counts, faces or costs from the form.
export function diceSelection44(actor,encoded){
 if(encoded==null)return readNarrativeDiceInbox(actor);
 if(typeof encoded!=='string'||encoded.length>8192)throw Error('Invalid dice selection.');
 const ids=JSON.parse(encoded),all=allDice44(actor);
 if(!Array.isArray(ids)||new Set(ids).size!==ids.length||ids.some(id=>typeof id!=='string'||!all.some(d=>d.reserve44&&d.id===id)))throw Error('Saved dice changed or expired. Reopen this roll.');
 return all.filter(t=>!t.reserve44||ids.includes(t.id));
}
export function readSelection44(root){
 return JSON.stringify(Array.from(root.querySelectorAll('[data-saved44]:checked'),i=>i.value));
}
export function offer44(actor,targetUuid='',summary=''){
 const list=allDice44(actor).filter(d=>!d.attackOnly||targetUuid&&(!d.against||d.against===targetUuid));
 const saved=list.filter(d=>d.reserve44);
 const text=t=>String(t).replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');
 const row=d=>'<label class="choice44"><input type="checkbox" data-'+(d.reserve44?'saved':'auto')+'44 value="'+text(d.id)+'" '+(!d.reserve44?'checked disabled':d.armed44?'checked':'')+'><i class="fa-solid fa-dice-d6 '+d.dieType+'"></i> '+(d.count>0?'+':'')+d.count+' '+(d.dieType==='boost'?'Boost':'Setback')+'<small>'+(!d.reserve44?'Automatic':d.reserve44==='session'?'Once · this session':'Once · any time')+'</small></label>';
 const auto=list.filter(d=>!d.reserve44);
 const group=(title,rows)=>rows.length?'<b>'+title+'</b>'+rows.map(row).join(''):'';
 return '<details class="offer44"><summary>Dice Vault · '+saved.length+' saved'+(auto.length?' · '+auto.length+' automatic':'')+'</summary><div data-total44>'+text(summary)+'</div>'+group('Automatic · next eligible check',auto)+group('Saved · select for this roll',saved)+(list.length?'':'<small class="empty44">No dice stored. Dice Vault holds Boost and Setback dice for your next check or for a roll you choose. Use Shift+B to manage them.</small>')+'</details>';
}
export function totals44(pool,labels=[]){
 if(!pool)return 'Final pool unavailable';
 return ['Final pool · '+(pool.boost||0)+' Boost · '+(pool.setback||0)+' Setback',...labels.filter(Boolean)].join('\n');
}
