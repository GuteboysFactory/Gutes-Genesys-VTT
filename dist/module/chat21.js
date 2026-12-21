// Keep Foundry author, whisper recipients, roll mode and module flags intact.
function explicitSpeaker(){
 const chat=globalThis.ui?.chat;
 const field=globalThis.document?.querySelector?.('#chat [name="speakAs"], #chat-form [name="speaker"], #chat-controls [name="speaker"], #chat-message [data-speaker-alias], #chat [data-speaker-alias]');
 const value=chat?.speakAs??chat?.speaker?.alias??field?.dataset?.speakerAlias??field?.value;
 const alias=typeof value==='string'?value:value?.alias??value?.name;
 if(!alias||[game.user.id,game.user.name,'Gamemaster','GM','default'].includes(alias))return '';
 return game.actors?.get?.(alias)?.name??field?.selectedOptions?.[0]?.textContent?.trim()??alias;
}
export function createGenesysChat(data,...options){
 if(globalThis.game?.user?.isGM){
  const alias=data.speaker?.alias;
  const generic=!alias||alias===game.user.name||['Genesys','GM','Gamemaster','Encounter','Story Points','Critical Injury','Initiative','Genesys Roll','Genesys Combat','Genesys Talent'].includes(alias);
  const name=explicitSpeaker()||(generic?'Gamemaster':alias);
  data={...data,speaker:{...data.speaker,alias:name}};
 }
 return foundry.documents.ChatMessage.create(data,...options);
}
