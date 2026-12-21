import {createClient,type User} from "@supabase/supabase-js";
import {isStudioOwner} from "@/lib/supabase/owner";
import {adminPreview,ADMIN_PAGE_SIZE,isPlan,type AdminMutation,type AdminUser,type AdminSnapshot} from "./admin-core";
function config(){
  if(!adminPreview(process.env.VERCEL_ENV,process.env.VERCEL_GIT_COMMIT_REF))return null;
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret=process.env.SUPABASE_SECRET_KEY||process.env.meditation_studio_credits;
  return url&&secret?.startsWith("sb_secret_")?{url,secret}:null;
}
export function adminAvailable(userId:string|undefined){return isStudioOwner(userId)&&Boolean(config());}
export function trustedClient(actor:string){
  const c=config();
  if(!c||!isStudioOwner(actor))throw new Error("Unavailable");
  return createClient(c.url,c.secret,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:(input,init)=>fetch(input,{...init,cache:"no-store",signal:AbortSignal.timeout(15000)})}});
}
type Account={user_id:string;plan:unknown;credits:unknown};
function summarize(user:User,account:Account|undefined):AdminUser{
  if(account&&(!isPlan(account.plan)||typeof account.credits!=="number"||!Number.isSafeInteger(account.credits)||account.credits<0||account.credits>1e9))throw new Error("Invalid account");
  return {id:user.id,email:user.email??"Nalog bez e-pošte",created_at:user.created_at,plan:account?.plan as AdminUser["plan"]??"free",balance:account?.credits as number??0};
}
export async function getAdminSnapshot(actor:string,page:number,selected?:string):Promise<AdminSnapshot>{
  const client=trustedClient(actor);
  const [listing,probe]=await Promise.all([client.auth.admin.listUsers({page,perPage:ADMIN_PAGE_SIZE}),client.from("studio_admin_audit").select("id").limit(1)]);
  if(listing.error)throw new Error("Unavailable");
  const users=listing.data.users;
  const accounts=users.length?await client.from("studio_credit_accounts").select("user_id,plan,credits").in("user_id",users.map(u=>u.id)):{data:[],error:null};
  if(accounts.error)throw new Error("Unavailable");
  const map=new Map((accounts.data??[]).map(a=>[a.user_id,a]));
  const result:AdminSnapshot={users:users.map(u=>summarize(u,map.get(u.id))),page,hasNext:Boolean(listing.data.nextPage),migrationReady:!probe.error};
  if(selected){
    const [target,account,ledger]=await Promise.all([
      client.auth.admin.getUserById(selected),
      client.from("studio_credit_accounts").select("user_id,plan,credits").eq("user_id",selected).maybeSingle(),
      client.from("studio_credit_ledger").select("id,delta,kind,balance_after,created_at").eq("user_id",selected).order("id",{ascending:false}).limit(30)
    ]);
    if(target.error||!target.data.user||account.error||ledger.error)throw new Error("Unavailable");
    const audit=result.migrationReady?await client.from("studio_admin_audit").select("id,delta,previous_plan,new_plan,previous_balance,balance_after,reason,created_at").eq("user_id",selected).order("id",{ascending:false}).limit(20):{data:[],error:null};
    if(audit.error)throw new Error("Unavailable");
    result.detail={user:summarize(target.data.user,account.data??undefined),ledger:ledger.data??[],audit:audit.data??[]};
  }
  return result;
}
export async function updateAdminAccount(actor:string,input:AdminMutation){
  const client=trustedClient(actor);
  const {data,error}=await client.rpc("studio_admin_update",{p_actor_id:actor,p_user_id:input.userId,p_request_id:input.requestId,p_delta:input.delta,p_plan:input.plan,p_reason:input.reason});
  if(error){
    if(error.message==="Insufficient credits")return {status:422,error:"Nalog nema dovoljno kredita za ovu korekciju."};
    if(error.message==="Credit limit exceeded")return {status:422,error:"Prekoračen je dozvoljeni iznos kredita."};
    if(error.code==="PGRST202"||error.code==="42883")return {status:503,error:"Najpre instaliraj studio-admin.sql u Supabase SQL Editoru."};
    return {status:503,error:"Promena nije potvrđena. Ponovi isti zahtev ili proveri istoriju."};
  }
  if(!data||typeof data.applied!=="boolean"||!Number.isSafeInteger(data.balance)||data.balance<0||!isPlan(data.plan))throw new Error("Unconfirmed");
  return {status:200,applied:data.applied,balance:data.balance,plan:data.plan};
}
