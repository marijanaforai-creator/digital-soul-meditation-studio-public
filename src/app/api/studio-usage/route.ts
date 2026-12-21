import {getAuthenticatedUser} from "@/lib/supabase/server";
import {isStudioOwner} from "@/lib/supabase/owner";
import {isUuid} from "@/lib/membership/admin-core";
import {adminAvailable,trustedClient} from "@/lib/membership/admin-server";
import {normalizeUsageReport} from "@/lib/membership/usage-core";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const json=(body:object,status:number)=>Response.json(body,{status,headers:{"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
export async function GET(request:Request){
  const user=await getAuthenticatedUser();
  if(!user)return json({error:"Prijavi se."},401);
  if(!isStudioOwner(user.id))return json({error:"Pristup samo vlasniku."},403);
  if(!adminAvailable(user.id))return json({error:"Pregled je dostupan samo u povezanoj probnoj verziji."},503);
  const params=new URL(request.url).searchParams;
  const days=params.get("days")??"30",selected=params.get("user");
  if(!["7","30","90"].includes(days)||(selected!==null&&!isUuid(selected)))return json({error:"Neispravan period ili nalog."},400);
  try{
    const db=trustedClient(user.id);
    if(selected){const target=await db.auth.admin.getUserById(selected);if(target.error||!target.data.user)return json({error:"Nalog nije dostupan."},404);}
    const {data,error}=await db.rpc("studio_usage_report",{p_days:Number(days),p_user_id:selected});
    if(error) return json({error:"Pregled nije dostupan. Proveri instalaciju studio-usage-report.sql u Supabase projektu."},503);
    const report=normalizeUsageReport(data);
    if(!report)throw new Error("Invalid report");
    return json(report,200);
  }catch{return json({error:"Pregled nije dostupan. Pokušaj ponovo."},503);}
}
