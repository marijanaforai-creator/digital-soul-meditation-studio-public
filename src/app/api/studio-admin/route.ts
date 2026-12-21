import {getAuthenticatedUser} from "@/lib/supabase/server";
import {isStudioOwner} from "@/lib/supabase/owner";
import {authOrigin} from "@/lib/supabase/config";
import {isUuid,validateAdminMutation} from "@/lib/membership/admin-core";
import {adminAvailable,getAdminSnapshot,updateAdminAccount} from "@/lib/membership/admin-server";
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
  const params=new URL(request.url).searchParams;
  const page=Number(params.get("page")??1),selected=params.get("user")??undefined;
  if(!Number.isSafeInteger(page)||page<1||page>10000||(selected!==undefined&&!isUuid(selected)))return json({error:"Neispravan zahtev."},400);
  try{return json(await getAdminSnapshot(auth.user.id,page,selected),200);}
  catch{return json({error:"Pregled nije dostupan. Proveri povezivanje baze i instalaciju studio-admin.sql."},503);}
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
    input=validateAdminMutation(JSON.parse(body+decoder.decode()));
  }catch{return json({error:"Neispravan zahtev."},400);}
  if(!input)return json({error:"Proveri iznos, paket i razlog promene."},400);
  try{const {status,...body}=await updateAdminAccount(auth.user.id,input);return json(body,status);}
  catch{return json({error:"Promena nije potvrđena. Ponovi isti zahtev ili proveri istoriju."},503);}
}
