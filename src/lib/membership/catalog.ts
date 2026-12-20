export type PlanId = "free"|"basic"|"pro";
export type CreditEntry = {id:number;delta:number;kind:string;balance_after:number;created_at:string};
export type Membership = {available:boolean;plan:PlanId;credits:number|null;history:CreditEntry[]};
export function customerStorageScope(userId:string){return "customer-"+userId;}
export function membershipFallback():Membership{return {available:false,plan:"free",credits:null,history:[]};}
export function normalizeMembership(account:{plan:unknown;credits:unknown}|null,history:CreditEntry[]):Membership{
  if(!account)return {available:true,plan:"free",credits:0,history:[]};
  const {plan,credits}=account;
  if((plan!=="free"&&plan!=="basic"&&plan!=="pro")||typeof credits!=="number"||!Number.isSafeInteger(credits)||credits<0||credits>1_000_000_000)return membershipFallback();
  return {available:true,plan,credits,history};
}
