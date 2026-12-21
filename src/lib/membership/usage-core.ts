export type UsageBucket={requests:number;credits:number};
export type UsageReport={from:string;until:string;active_accounts:number;script:UsageBucket;voice:UsageBucket;music:UsageBucket & {known_seconds:number;unknown_requests:number}};
export type Rates={script:number|null;voice:number|null;music:number|null};
const nonnegative=(v:unknown):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=0;
function bucket(v:unknown):v is UsageBucket {
  if(!v||typeof v!=="object")return false;
  const r=v as Record<string,unknown>;
  return nonnegative(r.requests)&&nonnegative(r.credits)&&r.credits>=r.requests&&(r.requests!==0||r.credits===0);
}
export function normalizeUsageReport(value:unknown):UsageReport|null {
  if(!value||typeof value!=="object")return null;
  const r=value as Record<string,unknown>;
  if(typeof r.from!=="string"||typeof r.until!=="string"||!Number.isFinite(Date.parse(r.from))||!Number.isFinite(Date.parse(r.until))||Date.parse(r.from)>Date.parse(r.until)||!nonnegative(r.active_accounts)||!bucket(r.script)||!bucket(r.voice)||!bucket(r.music))return null;
  const m=r.music as Record<string,unknown>;
  if(!nonnegative(m.known_seconds)||!nonnegative(m.unknown_requests)||m.unknown_requests>r.music.requests||m.known_seconds>r.music.credits)return null;
  return r as UsageReport;
}
export function parseRate(value:string):number|null{
  const v=value.trim().replace(",",".");
  if(!/^\d{1,4}(?:\.\d{1,6})?$/.test(v))return null;
  const n=Number(v);return Number.isFinite(n)&&n>=0&&n<=1000?n:null;
}
const cost=(units:number,rate:number|null)=>units===0?0:rate===null?null:units*rate;
export function estimateUsage(r:UsageReport,rates:Rates){
  const script=cost(r.script.requests,rates.script);
  const voice=cost(r.voice.requests,rates.voice);
  const music=r.music.unknown_requests>0?null:cost(r.music.known_seconds/60,rates.music);
  return {script,voice,music,total:script===null||voice===null||music===null?null:script+voice+music};
}
export function estimatePackage(credits:number,price:number,rates:Rates,costs:{script:number;voice:number;musicPerMinute:number}){
  if(rates.script===null||rates.voice===null||rates.music===null)return null;
  // Whole requests only. Per-credit maximum gives a conservative modeled bound,
  // not the provider's actual maximum charge.
  const maxRate=Math.max(rates.script/costs.script,rates.voice/costs.voice,rates.music/costs.musicPerMinute);
  const ai=credits*maxRate;
  return {ai,remaining:price-ai,carryExposure:credits*2*maxRate};
}
