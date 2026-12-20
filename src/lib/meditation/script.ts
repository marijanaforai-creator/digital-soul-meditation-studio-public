export const DURATIONS = [1, 3, 5, 10, 20, 30] as const;
export const STYLES = ["Mirna meditacija", "Duboko opuštanje", "Večernja meditacija", "Jutarnja meditacija", "Samorefleksija", "Vizualizacija"] as const;
export const MAX_SCRIPT = 24000;
export type ScriptPart = { type: "speech"; text: string } | { type: "silence"; seconds: number };
const marker = /\[\s*PAUZA\s*:\s*(\d+(?:\.\d+)?)\s*s\s*\]/gi;
function splitSpeech(text: string): ScriptPart[] {
  const result: ScriptPart[] = [];
  let remaining = text.trim();
  while (remaining.length > 1000) {
    const slice = remaining.slice(0, 1000);
    const sentence = Math.max(slice.lastIndexOf(". "), slice.lastIndexOf("? "), slice.lastIndexOf("! "), slice.lastIndexOf("\n"));
    const space = slice.lastIndexOf(" ");
    const cut = sentence > 450 ? sentence + 1 : space > 0 ? space : 1000;
    result.push({type:"speech",text:remaining.slice(0,cut).trim()});
    remaining = remaining.slice(cut).trim();
  }
  if (remaining) result.push({type:"speech",text:remaining});
  return result;
}
function speechParts(text:string,perSentence:boolean){
  if(!perSentence)return splitSpeech(text);
  // Segment before synthesis, so each sentence has an independent cached audio take.
  const chunks=typeof Intl.Segmenter==="function"?Array.from(new Intl.Segmenter("sr",{granularity:"sentence"}).segment(text),s=>s.segment):text.split(/(?<=[.!?…])\s+/u);
  return chunks.flatMap(splitSpeech);
}
export function splitScript(text: string, perSentence=false): ScriptPart[] {
  if (text.length > MAX_SCRIPT) throw new Error("Skripta je predugačka (najviše 24.000 znakova).");
  const parts: ScriptPart[] = [];
  let cursor = 0;
  for (const match of text.matchAll(marker)) {
    parts.push(...speechParts(text.slice(cursor, match.index),perSentence));
    parts.push({type:"silence",seconds:Math.max(.25,Math.min(60,Number(match[1])))});
    cursor = match.index! + match[0].length;
  }
  parts.push(...speechParts(text.slice(cursor),perSentence));
  if (parts.length > 250 || parts.filter(p=>p.type==="speech").length > 120) throw new Error("Previše segmenata. Isključi podelu po rečenicama ili smanji broj pauza u skripti.");
  return parts;
}
export function suggestPauses(text: string, seconds: number) {
  return text.replace(/([.!?])([ \t\n]+)(?![ \t\n]*\[\s*PAUZA)(?=\p{Lu})/gu, `$1\n[PAUZA: ${seconds}s]\n`);
}
export function estimateSeconds(text: string, speed = 1) {
  const parts = splitScript(text);
  return parts.reduce((s,p)=>s+(p.type==="silence"?p.seconds:p.text.split(/\s+/).filter(Boolean).length*60/105/speed),0);
}
export function formatTime(seconds: number) {
  const s = Math.max(0,Math.round(seconds));
  return `${Math.floor(s/60)}:${String(s%60).padStart(2,"0")}`;
}


// Editing an existing silence marker preserves speech text and segment cache keys.
export function editPause(text:string,index:number,seconds:number){
  if(!Number.isInteger(index)||index<0||!Number.isFinite(seconds)||seconds<.25||seconds>60)return text;
  let count=0;
  return text.replace(marker,match=>count++===index?`[PAUZA: ${Math.round(seconds*100)/100}s]`:match);
}
