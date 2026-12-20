import { createSupabaseServerClient } from "@/lib/supabase/server";
import {membershipFallback,normalizeMembership,type Membership} from "./catalog";

// Access is through the authenticated user's session and row-level security.
export async function getMembership(userId:string):Promise<Membership>{
  const client=await createSupabaseServerClient();
  if(!client)return membershipFallback();
  try{
    const [account,ledger]=await Promise.all([
      client.from("studio_credit_accounts").select("plan,credits").eq("user_id",userId).maybeSingle(),
      client.from("studio_credit_ledger").select("id,delta,kind,balance_after,created_at").eq("user_id",userId).order("id",{ascending:false}).limit(20)
    ]);
    if(account.error||ledger.error)return membershipFallback();
    return normalizeMembership(account.data,ledger.data??[]);
  }catch{return membershipFallback();}
}
