export type PlanId = "free"|"basic"|"pro";
// Business proposal only. These values do not grant credits, enable AI access,
// create subscriptions, or define a renewal/expiry policy.
export const PLANNED_PACKAGES={
  free:{priceCents:0,monthlyCredits:0},
  basic:{priceCents:990,monthlyCredits:300},
  pro:{priceCents:1990,monthlyCredits:900}
} as const satisfies Record<PlanId,{priceCents:number;monthlyCredits:number}>;
export function proposedPrice(plan:PlanId){
  return new Intl.NumberFormat("sr-RS",{style:"currency",currency:"EUR",minimumFractionDigits:plan==="free"?0:2,maximumFractionDigits:plan==="free"?0:2}).format(PLANNED_PACKAGES[plan].priceCents/100);
}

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
