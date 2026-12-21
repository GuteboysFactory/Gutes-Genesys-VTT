export function documentClass(name) {
    return globalThis.foundry?.documents?.[name] ?? globalThis[name];
}
export function uuidResolver() {
    return globalThis.foundry?.utils?.fromUuid ?? globalThis.fromUuid;
}
export function uploadPicker() {
    const picker = globalThis.foundry?.applications?.apps?.FilePicker;
    return [picker?.implementation, picker, globalThis.FilePicker].find(p => typeof p?.upload === "function");
}
