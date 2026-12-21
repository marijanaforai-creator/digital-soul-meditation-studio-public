export const PILOT_SCRIPT_COST = 10;
export const PILOT_TOPIC_LIMIT = 500;
export const PILOT_OUTPUT_LIMIT = 6000;
export type PilotInput={requestId:string;topic:string;style:string};
export type Reservation =
  | {status:"applied";balance:number}
  | {status:"duplicate";balance:number}
  | {status:"insufficient"}
  | {status:"unavailable"};
export type PilotResponse={status:number;body:{script?:string;error?:string;balance?:number;charged?:boolean;requestId?:string}};
export function validatePilotInput(body:unknown,styles:readonly string[]):PilotInput|null{
  if(!body||typeof body!=="object"||Array.isArray(body))return null;
  const {requestId,topic,style}=body as Record<string,unknown>;
  if(typeof requestId!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId))return null;
  if(typeof topic!=="string"||!topic.trim()||topic.length>PILOT_TOPIC_LIMIT||typeof style!=="string"||!styles.includes(style))return null;
  return {requestId,topic:topic.trim(),style};
}
// Reserve before calling the provider. An uncertain reservation never triggers AI.
// A repeated request ID never calls AI again, even if the prior response was lost.
export async function executePilot(input:PilotInput,reserve:(id:string)=>Promise<Reservation>,generate:(input:PilotInput)=>Promise<string>):Promise<PilotResponse>{
  let result:Reservation;
  try{result=await reserve(input.requestId);}catch{return {status:503,body:{error:"Stanje kredita nije potvrđeno. Proveri istoriju pre novog pokušaja.",requestId:input.requestId}};}
  if(result.status==="insufficient")return {status:402,body:{error:"Nema dovoljno kredita za ovaj zahtev.",charged:false}};
  if(result.status==="unavailable")return {status:503,body:{error:"Stanje kredita nije potvrđeno. Proveri istoriju pre novog pokušaja.",requestId:input.requestId}};
  if(result.status==="duplicate")return {status:409,body:{error:"Ovaj zahtev je već evidentiran. Nije ponovo naplaćen niti poslat AI servisu.",balance:result.balance,charged:false,requestId:input.requestId}};
  try{
    const script=(await generate(input)).trim();
    if(!script||script.length>PILOT_OUTPUT_LIMIT)throw new Error("Invalid script");
    return {status:200,body:{script,balance:result.balance,charged:true,requestId:input.requestId}};
  }catch{
    // A provider timeout or invalid response may still incur real usage. Keep the
    // reservation for manual reconciliation during this owner-only pilot.
    return {status:502,body:{error:"AI nije vratio upotrebljiv tekst. Testni krediti su rezervisani; proverićemo zahtev u istoriji pre ponavljanja.",balance:result.balance,charged:true,requestId:input.requestId}};
  }
}

export const PILOT_VOICE_COST=20;
export const PILOT_VOICE_LIMIT=1000;
export const PILOT_VOICES=[{id:"talia",label:"Talia — nežan glas"},{id:"darian",label:"Darian — smiren glas"}] as const;
export type PilotVoiceId=typeof PILOT_VOICES[number]["id"];
export type VoicePilotInput={requestId:string;text:string;voice:PilotVoiceId};
export const PILOT_VOICE_AUDIO_LIMIT=3_500_000;
export function stripPilotPauses(text:string){return text.replace(/\[PAUZA:\s*\d+(?:[.,]\d+)?\s*s\]/gi," ").replace(/[ \t]+/g," ").trim();}
export function validatePilotVoiceInput(body:unknown):VoicePilotInput|null{
  if(!body||typeof body!=="object"||Array.isArray(body))return null;
  const {requestId,text,voice}=body as Record<string,unknown>;
  if(typeof requestId!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId))return null;
  if(typeof text!=="string"||text.length>PILOT_VOICE_LIMIT||!stripPilotPauses(text)||!PILOT_VOICES.some(v=>v.id===voice))return null;
  return {requestId,text:stripPilotPauses(text),voice:voice as PilotVoiceId};
}
export const PILOT_MUSIC_LIMIT=1200;
export const PILOT_MUSIC_DURATIONS=[30,60,120] as const;
export type PilotMusicDuration=typeof PILOT_MUSIC_DURATIONS[number];
export type MusicPilotInput={requestId:string;prompt:string;seconds:PilotMusicDuration};
export function pilotMusicCost(seconds:unknown):number|null{
  return typeof seconds==="number"&&PILOT_MUSIC_DURATIONS.some(v=>v===seconds)?seconds:null;
}
export function validatePilotMusicInput(body:unknown):MusicPilotInput|null{
  if(!body||typeof body!=="object"||Array.isArray(body))return null;
  const {requestId,prompt,seconds}=body as Record<string,unknown>;
  if(typeof requestId!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId))return null;
  if(typeof prompt!=="string"||!prompt.trim()||prompt.length>PILOT_MUSIC_LIMIT||pilotMusicCost(seconds)===null)return null;
  return {requestId,prompt:prompt.trim(),seconds:seconds as PilotMusicDuration};
}
export type AudioPilotResponse={status:200;audio:ArrayBuffer;balance:number;requestId:string}|PilotResponse;
export type VoicePilotResponse=AudioPilotResponse;
async function executeAudioPilot<T extends {requestId:string}>(input:T,reserve:(id:string)=>Promise<Reservation>,generate:(input:T)=>Promise<ArrayBuffer>,label:string):Promise<AudioPilotResponse>{
  let result:Reservation;
  try{result=await reserve(input.requestId);}catch{return {status:503,body:{error:"Stanje kredita nije potvrđeno. Proveri istoriju pre novog pokušaja.",requestId:input.requestId}};}
  if(result.status==="insufficient")return {status:402,body:{error:"Nema dovoljno kredita za "+label+".",charged:false}};
  if(result.status==="unavailable")return {status:503,body:{error:"Stanje kredita nije potvrđeno. Proveri istoriju pre novog pokušaja.",requestId:input.requestId}};
  if(result.status==="duplicate")return {status:409,body:{error:"Ovaj zahtev je već evidentiran. Nije ponovo naplaćen niti poslat AI servisu.",balance:result.balance,charged:false,requestId:input.requestId}};
  try{
    const audio=await generate(input);
    if(!audio.byteLength||audio.byteLength>PILOT_VOICE_AUDIO_LIMIT)throw new Error("Invalid audio");
    return {status:200,audio,balance:result.balance,requestId:input.requestId};
  }catch{
    return {status:502,body:{error:"AI nije vratio upotrebljiv zvuk. Testni krediti su rezervisani; proverićemo istoriju pre ponavljanja zahteva.",balance:result.balance,charged:true,requestId:input.requestId}};
  }
}

export function executeVoicePilot(input:VoicePilotInput,reserve:(id:string)=>Promise<Reservation>,generate:(input:VoicePilotInput)=>Promise<ArrayBuffer>):Promise<VoicePilotResponse>{
  return executeAudioPilot(input,reserve,generate,"AI glas");
}
export function executeMusicPilot(input:MusicPilotInput,reserve:(id:string)=>Promise<Reservation>,generate:(input:MusicPilotInput)=>Promise<ArrayBuffer>):Promise<AudioPilotResponse>{
  return executeAudioPilot(input,reserve,generate,"AI muziku");
}
