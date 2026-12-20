// Writing, voice and music are separate services. Missing script-writing credentials
// must never prevent narration of manually supplied text.
export function voiceBlockReason({imported,scriptError,speechCount,invalidCount,missingCount,voiceReady,hasCode}:{
  imported:boolean;scriptError:string;speechCount:number;invalidCount:number;missingCount:number;voiceReady:boolean;hasCode:boolean;
}){
  if(imported)return "";
  if(scriptError)return scriptError;
  if(!speechCount)return "Unesi tekst u polje „Tekst meditacije“ ili ubaci primer.";
  if(invalidCount)return "Ispravi označene segmente.";
  if(missingCount>0&&!voiceReady)return "AI glas nije podešen. Uvezi snimak ili poveži ElevenLabs.";
  if(missingCount>0&&!hasCode)return "Unesi privatni pristupni kod na vrhu stranice.";
  return "";
}
