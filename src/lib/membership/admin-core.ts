import type {CreditEntry,PlanId} from "./catalog";

export const ADMIN_PAGE_SIZE=25;
export const ADMIN_ADJUST_MAX=100000;
export const isUuid=(value:unknown):value is string=>typeof value==="string"&&/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(value);
export const isPlan=(value:unknown):value is PlanId=>value==="free"||value==="basic"||value==="pro";
export function adminPreview(env:string|undefined,branch:string|undefined){return env==="preview"&&branch==="feature/creator-landing-and-leads";}
export type AdminMutation={userId:string;requestId:string;delta:number;plan:PlanId|null;reason:string};
export function validateAdminMutation(raw:unknown):AdminMutation|null{
  if(!raw||typeof raw!=="object"||Array.isArray(raw))return null;
  const {userId,requestId,delta,plan,reason}=raw as Record<string,unknown>;
  if(!isUuid(userId)||!isUuid(requestId)||typeof delta!=="number"||!Number.isSafeInteger(delta)||Math.abs(delta)>ADMIN_ADJUST_MAX||
    !(plan===null||isPlan(plan))||(delta===0&&plan===null)||typeof reason!=="string"||reason.trim().length<3||reason.trim().length>200)return null;
  return {userId,requestId,delta,plan,reason:reason.trim()};
}
export type AdminUser={id:string;email:string;created_at:string;plan:PlanId;balance:number};
export type AdminAudit={id:number;delta:number;previous_plan:PlanId;new_plan:PlanId;previous_balance:number;balance_after:number;reason:string;created_at:string};
export type AdminDetail={user:AdminUser;ledger:CreditEntry[];audit:AdminAudit[]};
export type AdminSnapshot={users:AdminUser[];page:number;hasNext:boolean;migrationReady:boolean;detail?:AdminDetail};
export const creditLabels:Record<string,string>={manual_test:"Testni krediti",ai_voice:"AI glas",ai_music:"AI muzika",ai_script:"AI pisanje",refund:"Povraćaj kredita",admin_adjust:"Ručna korekcija"};
