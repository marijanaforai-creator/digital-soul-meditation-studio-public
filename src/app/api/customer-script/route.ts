import {getAuthenticatedUser} from "@/lib/supabase/server";
import {authOrigin} from "@/lib/supabase/config";
import {STYLES} from "@/lib/meditation/script";
import {pilotAvailable,reservePilot,generatePilotScript} from "@/lib/membership/pilot-server";
import {executePilot,validatePilotInput} from "@/lib/membership/pilot-core";
export const runtime="nodejs";
export const maxDuration=90;
const json=(body:object,status:number)=>Response.json(body,{status,headers:{"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
async function readSmallJson(request:Request){
  const reader=request.body?.getReader();if(!reader)throw new Error("Missing body");
  let size=0,data="";const decoder=new TextDecoder();
  try{
    while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>4096){await reader.cancel();throw new Error("Body too large");}data+=decoder.decode(value,{stream:true});}
    return JSON.parse(data+decoder.decode()) as unknown;
  }finally{reader.releaseLock();}
}
export async function POST(request:Request){
  const user=await getAuthenticatedUser();
  if(!user)return json({error:"Prijavi se."},401);
  if(!pilotAvailable(user.id))return json({error:"Ova AI funkcija je trenutno dostupna samo vlasničkom testnom nalogu u probnoj verziji."},403);
  if(request.headers.get("origin")!==authOrigin())return json({error:"Otvori probni studio sa njegove zvanične adrese."},403);
  if(request.headers.get("content-type")?.split(";")[0].trim().toLowerCase()!=="application/json")return json({error:"Nepodržan format zahteva."},415);
  let raw:unknown;try{raw=await readSmallJson(request);}catch{return json({error:"Neispravan ili prevelik zahtev."},400);}
  const input=validatePilotInput(raw,STYLES);
  if(!input)return json({error:"Unesi temu do 500 znakova i izaberi stil."},400);
  const outcome=await executePilot(input,id=>reservePilot(user.id,id),generatePilotScript);
  return json(outcome.body,outcome.status);
}
