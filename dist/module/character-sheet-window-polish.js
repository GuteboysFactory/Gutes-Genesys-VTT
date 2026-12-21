// One size per local user, world and actor. Never store scaled screen coordinates.
const mounted = new WeakMap();
export function rememberSheetSize(sheet) {
    const el = sheet.element;
    if (!el || mounted.get(sheet)?.el === el) return;
    releaseSheetSize(sheet);
    const id = sheet.actor?.uuid;
    if (!id || !game.user?.id || !game.world?.id) return;
    const key = 'genesys-vtt.sheetSize.1.' + JSON.stringify([game.world.id, game.user.id, id]);
    let size;
    try { size = JSON.parse(localStorage.getItem(key)); } catch {}
    if (Number.isFinite(size?.width) && Number.isFinite(size?.height) && size.width >= 300 && size.height >= 200) {
        const width = Math.min(size.width, innerWidth);
        const height = Math.min(size.height, innerHeight);
        const left = Math.max(0, Math.min(sheet.position.left ?? 0, innerWidth - width));
        const top = Math.max(0, Math.min(sheet.position.top ?? 0, innerHeight - height));
        sheet.setPosition({width,height,left,top});
    }
    let previous = [el.offsetWidth,el.offsetHeight];
    function save() {
        const width = el.offsetWidth, height = el.offsetHeight;
        if (!el.isConnected || sheet.minimized || el.matches('.minimized,.minimizing,.minimised,.closing') ||
            width < 300 || height < 200 || (width === previous[0] && height === previous[1])) return;
        previous = [width,height];
        try { localStorage.setItem(key,JSON.stringify({width,height})); } catch {}
    }
    const observer = new ResizeObserver(save);
    observer.observe(el,{box:'border-box'});
    mounted.set(sheet,{el,observer,save});
}
export function releaseSheetSize(sheet) {
    const state = mounted.get(sheet);
    if (!state) return;
    state.observer.disconnect();
    state.save();
    mounted.delete(sheet);
}
