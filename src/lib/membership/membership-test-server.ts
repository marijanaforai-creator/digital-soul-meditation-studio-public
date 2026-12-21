import {trustedClient} from "./admin-server";
import {emptyTestState,type TestMutation,type TestSnapshot} from "./membership-test-core";
export async function getMembershipTest(actor:string,userId:string):Promise<TestSnapshot>{
  const db=trustedClient(actor);
  const [target,account,events]=await Promise.all([
    db.auth.admin.getUserById(userId),
    db.from("studio_membership_test_accounts").select("plan,status,balance,version,period_start,period_end").eq("user_id",userId).maybeSingle(),
    db.from("studio_membership_test_events").select("id,action,plan,delta,balance_after,rollover,period_start,period_end,created_at").eq("user_id",userId).order("id",{ascending:false}).limit(20)
  ]);
  if(target.error||!target.data.user||account.error||events.error)throw new Error("Unavailable");
  return {state:account.data??emptyTestState,events:events.data??[]};
}
export async function applyMembershipTest(actor:string,input:TestMutation){
  const {data,error}=await trustedClient(actor).rpc("studio_membership_test_apply",{
    p_actor_id:actor,p_user_id:input.userId,p_request_id:input.requestId,p_expected_version:input.expectedVersion,
    p_action:input.action,p_plan:input.plan,p_amount:input.amount
  });
  if(error){
    if(error.message==="Stale membership test"||error.message==="Test request conflict")return {status:409,error:"Stanje je promenjeno. Osveži simulaciju."};
    if(error.message==="Insufficient test credits")return {status:422,error:"Nema dovoljno simuliranih kredita."};
    if(error.message==="Invalid test transition"||error.message==="Invalid test action"||error.message==="Unknown user")return {status:422,error:"Ova promena nije dozvoljena."};
    return {status:503,error:"Zahtev nije potvrđen. Ponovi isti zahtev."};
  }
  if(typeof data?.applied!=="boolean")throw new Error("Unconfirmed");
  return {status:200,applied:data.applied};
}
