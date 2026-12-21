import assert from "node:assert/strict";
import {test} from "node:test";
import {executePilot,validatePilotInput,PILOT_SCRIPT_COST} from "../src/lib/membership/pilot-core.ts";
const input={requestId:"c4039185-8420-4fd5-9251-4bf4491d5e40",topic:"mir",style:"Mirna meditacija"};
test("validate limits, allowed styles and a v4 request identifier",()=>{
  assert.deepEqual(validatePilotInput(input,[input.style]),input);
  for(const value of [null,[],{...input,requestId:"not-id"},{...input,topic:" "},{...input,style:"other"},{...input,topic:"x".repeat(501)}])assert.equal(validatePilotInput(value,[input.style]),null);
  assert.equal(PILOT_SCRIPT_COST,10);
});
test("insufficient, failed or repeated reservations never contact provider",async()=>{
  for(const reservation of [{status:"insufficient"},{status:"unavailable"},{status:"duplicate",balance:90}]){
    let calls=0;const outcome=await executePilot(input,async()=>reservation,async()=>{calls++;return "text";});
    assert.equal(calls,0);assert.ok(outcome.status>=400);
  }
  let calls=0;const outcome=await executePilot(input,async()=>{throw Error("timeout")},async()=>{calls++;return "text";});
  assert.equal(calls,0);assert.equal(outcome.status,503);
});
test("one successful reservation precedes provider call and returns balance",async()=>{
  const order=[];const outcome=await executePilot(input,async id=>{assert.equal(id,input.requestId);order.push("reserve");return {status:"applied",balance:80}},async()=>{order.push("generate");return "Miran udah."});
  assert.deepEqual(order,["reserve","generate"]);assert.equal(outcome.status,200);assert.equal(outcome.body.balance,80);assert.equal(outcome.body.charged,true);assert.equal(outcome.body.script,"Miran udah.");
});
test("uncertain provider result is reserved for manual review; no silent refund/retry",async()=>{
  let calls=0;const outcome=await executePilot(input,async()=>({status:"applied",balance:80}),async()=>{calls++;throw Error("timeout")});
  assert.equal(calls,1);assert.equal(outcome.status,502);assert.equal(outcome.body.charged,true);assert.equal(outcome.body.balance,80);
});
