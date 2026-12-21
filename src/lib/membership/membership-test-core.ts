import type {PlanId} from "./catalog";
export type PaidPlan=Exclude<PlanId,"free">;
export type TestAction="start"|"spend"|"renew"|"end";
export type TestState={plan:PlanId;status:"idle"|"active"|"ended";balance:number;version:number;period_start:string|null;period_end:string|null};
export type TestEvent={id:number;action:TestAction;plan:PaidPlan;delta:number;balance_after:number;rollover:number;period_start:string;period_end:string;created_at:string};
export type TestSnapshot={state:TestState;events:TestEvent[]};
export type TestMutation={userId:string;requestId:string;expectedVersion:number;action:TestAction;plan:PaidPlan|null;amount:number|null};
export const emptyTestState:TestState={plan:"free",status:"idle",balance:0,version:0,period_start:null,period_end:null};
const uuid=(v:unknown):v is string=>typeof v==="string"&&/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(v);
export function validateTestMutation(raw:unknown):TestMutation|null{
  if(!raw||typeof raw!=="object"||Array.isArray(raw))return null;
  const {userId,requestId,expectedVersion,action,plan,amount}=raw as Record<string,unknown>;
  if(!uuid(userId)||!uuid(requestId)||typeof expectedVersion!=="number"||!Number.isSafeInteger(expectedVersion)||expectedVersion<0||expectedVersion>=1000000000)return null;
  if(action==="start"&&(plan==="basic"||plan==="pro")&&amount===null)return {userId,requestId,expectedVersion,action,plan,amount};
  if(action==="spend"&&plan===null&&typeof amount==="number"&&Number.isSafeInteger(amount)&&amount>=1&&amount<=1800)return {userId,requestId,expectedVersion,action,plan,amount};
  if((action==="renew"||action==="end")&&plan===null&&amount===null)return {userId,requestId,expectedVersion,action,plan,amount};
  return null;
}
