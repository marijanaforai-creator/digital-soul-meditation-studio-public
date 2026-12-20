import test from "node:test";
import assert from "node:assert/strict";
import {splitScript,suggestPauses,estimateSeconds} from "../src/lib/meditation/script.ts";
import {audioBufferToWav,getMixDuration,getNarrationDuration,getMusicPlaybackPlan,DEFAULT_MIX} from "../src/lib/meditation/audio.ts";

test("pauses remain as silence, including intro and outro",()=>{
  assert.deepEqual(splitScript("[PAUZA: 2s] Zdravo. [PAUZA: 4s] Opuštanje. [PAUZA: 5s]"),[{type:"silence",seconds:2},{type:"speech",text:"Zdravo."},{type:"silence",seconds:4},{type:"speech",text:"Opuštanje."},{type:"silence",seconds:5}]);
});
test("long speech never exceeds voice route limit",()=>{
  const source="Opuštam se, polako dišem. ".repeat(250);
  const parts=splitScript(source);
  assert.ok(parts.every(p=>p.type==="speech"&&p.text.length<=1000));
  assert.equal(parts.map(p=>p.text).join(" ").replace(/\s+/g," "),source.trim().replace(/\s+/g," "));
});
test("pause suggestions do not duplicate existing markers",()=>{
  const once=suggestPauses("Udahni. Izdahni. [PAUZA: 4s] Odmori.",3);
  assert.equal(once,"Udahni.\n[PAUZA: 3s]\nIzdahni. [PAUZA: 4s] Odmori.");
  assert.equal(suggestPauses(once,3),once);
});
test("estimates include real pauses",()=>assert.ok(estimateSeconds("Udahni. [PAUZA: 7s]")>7));
test("mix extends rather than truncates speech",()=>{
  const voice=[{type:"speech",buffer:{duration:230}}];
  assert.equal(getMixDuration(voice,DEFAULT_MIX),237);
  assert.equal(getMixDuration(voice,{...DEFAULT_MIX,duration:10}),600);
});
test("WAV export writes valid 16-bit stereo header and correct samples",async()=>{
  const result=audioBufferToWav({numberOfChannels:2,length:2,sampleRate:44100,getChannelData:c=>new Float32Array(c?[.2,-.2]:[.5,-.5])});
  const bytes=await result.arrayBuffer(),v=new DataView(bytes);
  assert.equal(new TextDecoder().decode(bytes.slice(0,4)),"RIFF");
  assert.equal(v.getUint16(22,true),2);
  assert.equal(v.getUint32(24,true),44100);
  assert.equal(v.getUint16(34,true),16);
  assert.equal(v.getUint32(40,true),8);
  assert.equal(v.getInt16(44,true),16383);
  assert.equal(v.getInt16(48,true),-16384);
});

test("dry narration preserves exact speech and pause duration without mix padding",()=>{
  const parts=[{type:"speech",buffer:{duration:2}},{type:"silence",seconds:4},{type:"speech",buffer:{duration:3.5}}];
  assert.equal(getNarrationDuration(parts),9.5);
  assert.equal(getMixDuration(parts,DEFAULT_MIX),180);
});

import {voiceBlockReason} from "../src/lib/meditation/readiness.ts";
const voiceReady={imported:false,scriptError:"",speechCount:2,invalidCount:0,missingCount:2,voiceReady:true,hasCode:true};
test("manual narration works independently of AI writing configuration",()=>{
  assert.equal(voiceBlockReason(voiceReady),"");
  assert.match(voiceBlockReason({...voiceReady,speechCount:0}),/Unesi tekst/);
  assert.match(voiceBlockReason({...voiceReady,hasCode:false}),/pristupni kod/);
});
test("cached audio and imported narration do not require a provider key",()=>{
  assert.equal(voiceBlockReason({...voiceReady,missingCount:0,voiceReady:false,hasCode:false}),"");
  assert.equal(voiceBlockReason({...voiceReady,imported:true,speechCount:0,voiceReady:false,hasCode:false}),"");
  assert.match(voiceBlockReason({...voiceReady,voiceReady:false}),/AI glas nije podešen/);
});

test("30 minute mix repeats the original without new AI generation",()=>{
  assert.deepEqual(getMusicPlaybackPlan(60,1800,300,true),{seconds:1800,loop:true});
  assert.deepEqual(getMusicPlaybackPlan(120,1800,600,true),{seconds:1800,loop:true});
});
test("turning off full-meditation repetition respects chosen local duration",()=>{
  assert.deepEqual(getMusicPlaybackPlan(60,1800,300,false),{seconds:300,loop:true});
  assert.deepEqual(getMusicPlaybackPlan(30,1800,600,false),{seconds:600,loop:true});
  assert.deepEqual(getMusicPlaybackPlan(60,1800,0,false),{seconds:60,loop:false});
});
test("music never extends past the final meditation",()=>{
  assert.deepEqual(getMusicPlaybackPlan(120,45,600,true),{seconds:45,loop:false});
  assert.deepEqual(getMusicPlaybackPlan(120,45,300,false),{seconds:45,loop:false});
});
