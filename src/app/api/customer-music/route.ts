import {getAuthenticatedUser} from "@/lib/supabase/server";
import {authOrigin} from "@/lib/supabase/config";
import {musicPilotAvailable,reservePilot,generatePilotMusic} from "@/lib/membership/pilot-server";
import {executeMusicPilot,validatePilotMusicInput} from "@/lib/membership/pilot-core";
export const runtime="nodejs";
export const maxDuration=150;
const json=(body:object,status:number)=>Response.json(body,{status,headers:{"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
async function readSmallJson(request:Request){
  const reader=request.body?.getReader();if(!reader)throw new Error("Missing body");
  let size=0,data="";const decoder=new TextDecoder();
  try{
    while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>8192){await reader.cancel();throw new Error("Body too large");}data+=decoder.decode(value,{stream:true});}
    return JSON.parse(data+decoder.decode()) as unknown;
  }finally{reader.releaseLock();}
}
export async function POST(request:Request){
  const user=await getAuthenticatedUser();
  if(!user)return json({error:"Prijavi se."},401);
  if(!musicPilotAvailable(user.id))return json({error:"Ova AI funkcija je trenutno dostupna samo vlasničkom testnom nalogu u probnoj verziji."},403);
  if(request.headers.get("origin")!==authOrigin())return json({error:"Otvori probni studio sa njegove zvanične adrese."},403);
  if(request.headers.get("content-type")?.split(";")[0].trim().toLowerCase()!=="application/json")return json({error:"Nepodržan format zahteva."},415);
  let raw:unknown;try{raw=await readSmallJson(request);}catch{return json({error:"Neispravan ili prevelik zahtev."},400);}
  const input=validatePilotMusicInput(raw);
  if(!input)return json({error:"Opiši muziku do 1200 znakova i izaberi 30, 60 ili 120 sekundi."},400);
  const outcome=await executeMusicPilot(input,id=>reservePilot(user.id,id,"ai_music",input.seconds),generatePilotMusic);
  if("audio" in outcome)return new Response(outcome.audio,{status:200,headers:{"Content-Type":"audio/mpeg","Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","X-Studio-Balance":String(outcome.balance),"X-Studio-Request-Id":outcome.requestId}});
  return json(outcome.body,outcome.status);
}
