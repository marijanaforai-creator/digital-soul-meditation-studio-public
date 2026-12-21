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

import {executeVoicePilot,validatePilotVoiceInput,PILOT_VOICE_COST,PILOT_VOICE_AUDIO_LIMIT} from "../src/lib/membership/pilot-core.ts";
const voiceInput={requestId:input.requestId,text:"Udahni mirno. [PAUZA: 4s] Polako izdahni.",voice:"talia"};
test("validate stock voice and strip pause markers",()=>{
  assert.deepEqual(validatePilotVoiceInput(voiceInput),{...voiceInput,text:"Udahni mirno. Polako izdahni."});
  for(const v of [null,{...voiceInput,voice:"private-id"},{...voiceInput,text:"[PAUZA: 4s]"},{...voiceInput,text:"a".repeat(1001)},{...voiceInput,requestId:"bad"}])assert.equal(validatePilotVoiceInput(v),null);
  assert.equal(PILOT_VOICE_COST,20);
});
test("voice reserves before provider and returns balance and binary audio",async()=>{
  const steps=[],audio=new ArrayBuffer(10),outcome=await executeVoicePilot(voiceInput,async()=>{steps.push("reserve");return {status:"applied",balance:60}},async()=>{steps.push("generate");return audio});
  assert.deepEqual(steps,["reserve","generate"]);assert.equal(outcome.status,200);assert.equal(outcome.balance,60);assert.equal(outcome.audio,audio);
});
test("voice duplicate, insufficient, and unavailable never contact provider",async()=>{
  for(const reservation of [{status:"duplicate",balance:60},{status:"insufficient"},{status:"unavailable"}]){
    let calls=0;const outcome=await executeVoicePilot(voiceInput,async()=>reservation,async()=>{calls++;return new ArrayBuffer(10)});
    assert.equal(calls,0);assert.ok(outcome.status>=400);
  }
});
test("voice provider failure, empty or oversized audio retains reservation for review",async()=>{
  for(const generate of [async()=>{throw Error("provider")},async()=>new ArrayBuffer(0),async()=>new ArrayBuffer(PILOT_VOICE_AUDIO_LIMIT+1)]){
    const outcome=await executeVoicePilot(voiceInput,async()=>({status:"applied",balance:60}),generate);
    assert.equal(outcome.status,502);assert.equal(outcome.body.balance,60);assert.equal(outcome.body.charged,true);
  }
});

import {executeMusicPilot,validatePilotMusicInput,pilotMusicCost,PILOT_MUSIC_DURATIONS} from "../src/lib/membership/pilot-core.ts";
const musicInput={requestId:input.requestId,prompt:"  Nežni klavir bez vokala. ",seconds:30};
test("music durations have fixed server costs; reject invalid or coerced durations",()=>{
  assert.deepEqual(PILOT_MUSIC_DURATIONS.map(pilotMusicCost),[30,60,120]);
  for(const seconds of [0,15,180,"30",null,30.01,NaN])assert.equal(pilotMusicCost(seconds),null);
});
test("music prompt and duration validation",()=>{
  assert.deepEqual(validatePilotMusicInput(musicInput),{...musicInput,prompt:musicInput.prompt.trim()});
  for(const x of [null,[],{...musicInput,requestId:"bad"},{...musicInput,prompt:" "},{...musicInput,prompt:"x".repeat(1201)},{...musicInput,seconds:"30"},{...musicInput,seconds:300}])assert.equal(validatePilotMusicInput(x),null);
});
test("music reserves credits before provider and returns binary plus balance",async()=>{
  const steps=[],audio=new ArrayBuffer(10);
  const outcome=await executeMusicPilot(musicInput,async id=>{assert.equal(id,musicInput.requestId);steps.push("reserve");return {status:"applied",balance:30}},async i=>{assert.equal(i.seconds,30);steps.push("generate");return audio});
  assert.deepEqual(steps,["reserve","generate"]);assert.equal(outcome.status,200);assert.equal(outcome.balance,30);assert.equal(outcome.audio,audio);
});
test("music does not call provider for insufficient, duplicated or uncertain reservation",async()=>{
  for(const result of [{status:"insufficient"},{status:"duplicate",balance:30},{status:"unavailable"}]){
    let calls=0;const outcome=await executeMusicPilot(musicInput,async()=>result,async()=>{calls++;return new ArrayBuffer(10)});
    assert.equal(calls,0);assert.ok(outcome.status>=400);
  }
});
test("music provider failure retains reservation for manual review",async()=>{
  for(const generate of [async()=>{throw Error("timeout")},async()=>new ArrayBuffer(0),async()=>new ArrayBuffer(PILOT_VOICE_AUDIO_LIMIT+1)]){
    const outcome=await executeMusicPilot(musicInput,async()=>({status:"applied",balance:30}),generate);
    assert.equal(outcome.status,502);assert.equal(outcome.body.balance,30);assert.equal(outcome.body.charged,true);
  }
});
