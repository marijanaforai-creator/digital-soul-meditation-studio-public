export type VoiceModel = "eleven_v3" | "eleven_v4";
export type VoiceOptions = {model:VoiceModel;stability:"default"|"creative"|"natural"|"robust";delivery:"default"|"calm"|"gentle"|"slow"};
export const DEFAULT_VOICE:VoiceOptions={model:"eleven_v3",stability:"default",delivery:"default"};
export type PronunciationRule={word:string;spokenAs:string};
export const DICTIONARY_KEY="digital-soul-owner-pronunciation-v1";
export const MAX_RULES=60;
const normalized=(s:string)=>s.normalize("NFC").trim();
const lookup=(s:string)=>normalized(s).toLocaleLowerCase("sr-Latn");
export function normalizeRule(word:string,spokenAs:string):PronunciationRule|null {
  const w=normalized(word),s=normalized(spokenAs);
  if(!w||w.length>80||!s||s.length>160||!/^\p{L}(?:[\p{L}\p{M}\p{N}\s'-]*[\p{L}\p{M}\p{N}])?$/u.test(w)||/[\r\n]/.test(w)||/[\r\n\[\]]/.test(s))return null;
  return {word:w,spokenAs:s};
}
export function sanitizeRules(raw:unknown):PronunciationRule[]{
  if(!Array.isArray(raw))return [];
  const map=new Map<string,PronunciationRule>();
  for(const item of raw.slice(0,MAX_RULES*2)){
    if(!item||typeof item.word!=="string"||typeof item.spokenAs!=="string")continue;
    const rule=normalizeRule(item.word,item.spokenAs);
    if(rule)map.set(lookup(rule.word),rule);
    if(map.size>=MAX_RULES)break;
  }
  return [...map.values()];
}
export function upsertRule(rules:PronunciationRule[],rule:PronunciationRule){
  const next=rules.filter(x=>lookup(x.word)!==lookup(rule.word));
  return sanitizeRules([...next,rule]);
}
const escapeRegExp=(s:string)=>s.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
export function applyPronunciation(text:string,rules:PronunciationRule[]):string{
  if(!rules.length)return text;
  const list=sanitizeRules(rules).sort((a,b)=>b.word.length-a.word.length);
  if(!list.length)return text;
  const map=new Map(list.map(r=>[lookup(r.word),r.spokenAs]));
  const pattern=new RegExp("(?<![\\p{L}\\p{M}\\p{N}])(?:"+list.map(r=>escapeRegExp(r.word)).join("|")+")(?![\\p{L}\\p{M}\\p{N}])","giu");
  // Replace once, in a single pass. Never re-apply substitutions to generated phonetic text.
  return text.normalize("NFC").replace(pattern,match=>map.get(lookup(match))??match);
}
export function voiceCacheKey(index:number,original:string,spoken:string,options:VoiceOptions){
  return JSON.stringify([index,original,spoken,options.model,options.stability,options.delivery]);
}
