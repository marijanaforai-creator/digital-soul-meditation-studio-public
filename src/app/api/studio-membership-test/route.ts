import {getAuthenticatedUser} from "@/lib/supabase/server";
import {isStudioOwner} from "@/lib/supabase/owner";
import {authOrigin} from "@/lib/supabase/config";
import {isUuid} from "@/lib/membership/admin-core";
import {adminAvailable} from "@/lib/membership/admin-server";
import {validateTestMutation} from "@/lib/membership/membership-test-core";
import {getMembershipTest,applyMembershipTest} from "@/lib/membership/membership-test-server";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const json=(body:object,status:number)=>Response.json(body,{status,headers:{"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
async function authorize(){
  const user=await getAuthenticatedUser();
  if(!user)return {response:json({error:"Prijavi se."},401)};
  if(!isStudioOwner(user.id))return {response:json({error:"Pristup samo vlasniku."},403)};
  if(!adminAvailable(user.id))return {response:json({error:"Administracija je dostupna samo u povezanoj probnoj verziji."},503)};
  return {user};
}
export async function GET(request:Request){
  const auth=await authorize();if(auth.response)return auth.response;
  const userId=new URL(request.url).searchParams.get("user");
  if(!isUuid(userId))return json({error:"Neispravan zahtev."},400);
  try{return json(await getMembershipTest(auth.user.id,userId),200);}
  catch{return json({error:"Simulacija nije dostupna. Proveri instalaciju studio-membership-test.sql i vezu sa bazom."},503);}
}
export async function POST(request:Request){
  const auth=await authorize();if(auth.response)return auth.response;
  if(request.headers.get("origin")!==authOrigin())return json({error:"Otvori studio sa zvanične probne adrese."},403);
  if(request.headers.get("content-type")?.split(";")[0].trim().toLowerCase()!=="application/json")return json({error:"Nepodržan format."},415);
  let input;
  try{
    const reader=request.body?.getReader();if(!reader)throw new Error("Missing body");
    let size=0,body="";const decoder=new TextDecoder();
    try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>4096){await reader.cancel();throw new Error("Too large");}body+=decoder.decode(value,{stream:true});}}
    finally{reader.releaseLock();}
    input=validateTestMutation(JSON.parse(body+decoder.decode()));
  }catch{return json({error:"Neispravan zahtev."},400);}
  if(!input)return json({error:"Neispravna testna promena."},400);
  try{const {status,...body}=await applyMembershipTest(auth.user.id,input);return json(body,status);}
  catch{return json({error:"Promena nije potvrđena. Ponovi isti zahtev ili proveri istoriju."},503);}
}
