import test from "node:test";
import assert from "node:assert/strict";
import {splitScript,suggestPauses,estimateSeconds} from "../src/lib/meditation/script.ts";
import {audioBufferToWav,getMixDuration,DEFAULT_MIX} from "../src/lib/meditation/audio.ts";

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
