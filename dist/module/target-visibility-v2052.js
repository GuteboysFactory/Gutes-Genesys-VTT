import { isGenesysActor } from '../domain/adversaries/actor-types.js';

// Reuse Foundry's existing permissions and local canvas visibility. These
// functions filter discovery/selection; they are not a new authorization layer.
export function currentTargetTokens() {
    return globalThis.canvas?.ready !== false && Array.isArray(globalThis.canvas?.tokens?.placeables) ? canvas.tokens.placeables : [];
}

export function worldTargetAllowed(actor, user = globalThis.game?.user) {
    if (!user || !isGenesysActor(actor) || actor.isToken) return false;
    return !!(user.isGM || actor.testUserPermission?.(user, 'OBSERVER') ||
        (user === globalThis.game?.user && actor.isOwner === true));
}

export function sceneTargetAllowed(token, user = globalThis.game?.user) {
    if (!user || token?.destroyed || !isGenesysActor(token?.actor)) return false;
    if (token.document?.parent?.id && globalThis.canvas?.scene?.id && token.document.parent.id !== canvas.scene.id) return false;
    if (user.isGM) return true;
    return !!token.document && token.document.hidden !== true && token.visible === true && token.isVisible !== false;
}

export function actorTargetAllowed(actor) {
    if (globalThis.game?.user?.isGM) return isGenesysActor(actor);
    if (worldTargetAllowed(actor)) return true;
    return isGenesysActor(actor) && currentTargetTokens().some(token =>
        sceneTargetAllowed(token) && (token.actor === actor || !!actor.uuid && token.actor.uuid === actor.uuid));
}

export function discoverableTargetActors() {
    const world = Array.from(globalThis.game?.actors?.contents ?? globalThis.game?.actors?.values?.() ?? []).filter(actor => worldTargetAllowed(actor));
    const scene = currentTargetTokens().filter(token => sceneTargetAllowed(token)).map(token => token.actor);
    return [...new Map([...world, ...scene].map(actor => [actor.uuid ?? actor.id, actor])).values()];
}
