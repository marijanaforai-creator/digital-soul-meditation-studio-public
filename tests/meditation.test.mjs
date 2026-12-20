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

import {planMixTimeline,renderMix} from "../src/lib/meditation/audio.ts";
import {editPause} from "../src/lib/meditation/script.ts";
test("timeline uses actual speech duration adjusted for speed and unscaled pause durations",()=>{
  const parts=[{kind:"speech",seconds:8},{kind:"pause",seconds:3},{kind:"speech",seconds:4,estimated:true}];
  const plan=planMixTimeline(parts,{...DEFAULT_MIX,intro:2,speed:.8,duration:1});
  assert.deepEqual(plan.clips.map(c=>[c.kind,c.index,c.start,c.end,c.estimated]),[["speech",0,2,12,false],["pause",0,12,15,false],["speech",1,15,20,true]]);
  assert.equal(plan.duration,60);
  assert.equal(plan.voiceEnd,20);
  assert.equal(plan.estimated,true);
});
test("music positioning and repeat options never exceed chosen mix interval",()=>{
  const settings={...DEFAULT_MIX,duration:5,musicStart:20,musicEnd:90};
  assert.deepEqual(planMixTimeline([],settings,30).music,{start:20,end:90,seconds:70,loop:true});
  assert.deepEqual(planMixTimeline([],{...settings,musicRepeat:false},30).music,{start:20,end:50,seconds:30,loop:false});
  assert.deepEqual(planMixTimeline([],{...settings,musicEnd:0},30).music,{start:20,end:300,seconds:280,loop:true});
  assert.equal(planMixTimeline([],{...settings,musicEnd:10},30).music,null);
  assert.equal(planMixTimeline([],{...settings,musicStart:310},30).music,null);
  assert.equal(planMixTimeline([],settings,0).music,null);
});
test("previous project settings without new timeline fields retain original music behavior",()=>{
  const {musicStart,musicEnd,...oldSettings}=DEFAULT_MIX;
  assert.deepEqual(planMixTimeline([],oldSettings,30).music,{start:0,end:180,seconds:180,loop:true});
});
test("editing one pause preserves speech segmentation and text, including leading silence",()=>{
  const script="[PAUZA: 2s] Udahni. [PAUZA: 4s] Izdahni.";
  const changed=editPause(script,1,7.5);
  assert.equal(changed,"[PAUZA: 2s] Udahni. [PAUZA: 7.5s] Izdahni.");
  assert.deepEqual(splitScript(script).filter(p=>p.type==="speech"),splitScript(changed).filter(p=>p.type==="speech"));
  assert.equal(splitScript(changed)[2].seconds,7.5);
  assert.equal(editPause(script,0,61),script);
  assert.equal(editPause(script,3,2),script);
});
test("renderer schedules positioned music and fades on the same clock as the timeline",async()=>{
  const nodes=[],gains=[],compressors=[];
  const param=()=>({value:0,events:[],setValueAtTime(v,t){this.events.push(["set",v,t]);},linearRampToValueAtTime(v,t){this.events.push(["ramp",v,t]);},setTargetAtTime(v,t,tau){this.events.push(["target",v,t,tau]);}});
  globalThis.OfflineAudioContext=class{
    constructor(){this.destination={};}
    createGain(){const n={gain:param(),connect(target){this.target=target}};gains.push(n);return n;}
    createDynamicsCompressor(){const n={threshold:param(),knee:param(),ratio:param(),attack:param(),release:param(),connect(){}};compressors.push(n);return n;}
    createBufferSource(){const n={playbackRate:param(),starts:[],stops:[],connect(){},start(t){this.starts.push(t)},stop(t){this.stops.push(t)}};nodes.push(n);return n;}
    async startRendering(){return {numberOfChannels:1,length:4,sampleRate:44100,duration:60,getChannelData(){return new Float32Array(4)}};}
  };
  try{
    const settings={...DEFAULT_MIX,duration:1,reverb:0,echo:0,intro:2,musicStart:10,musicEnd:25,fadeIn:3,fadeOut:4};
    await renderMix([{type:"speech",buffer:{duration:2}},{type:"silence",seconds:3},{type:"speech",buffer:{duration:4}}],{duration:30},settings);
    assert.deepEqual(nodes.map(n=>[n.starts,n.stops]),[[[2],[]],[[7],[]],[[10],[25]]]);
    assert.deepEqual(gains[2].gain.events,[["set",0,10],["ramp",1,13],["set",1,21],["ramp",0,25]]);
    assert.equal(nodes[2].loop,false);
    assert.equal(gains[0].target,compressors[0]);
    assert.equal(gains[3].target,gains[1]);
    assert.deepEqual(gains[4].gain.events.filter(e=>e[0]==="target").map(e=>e[1]),[.72,1,.72,1]);
  }finally{delete globalThis.OfflineAudioContext;}
});

import {musicLoopRegion,loopMusic,musicDuckWindows} from "../src/lib/meditation/audio.ts";
test("repeat region avoids quiet AI music edges but leaves a normal track unchanged",()=>{
  const sampleRate=1000,length=30000;
  const samples=new Float32Array(length);
  for(let i=0;i<length;i++){
    const envelope=Math.min(1,Math.max(0,(i-2000)/1000),Math.max(0,(length-2000-i)/1000));
    samples[i]=.3*Math.sin(i*2*Math.PI*13/sampleRate)*envelope;
  }
  const buffer={length,sampleRate,numberOfChannels:1,getChannelData:()=>samples};
  const region=musicLoopRegion(buffer);
  assert.ok(region.start>=2000&&region.start<4000);
  assert.ok(region.end<=28000&&region.end>26000);
  samples.fill(.2);
  assert.deepEqual(musicLoopRegion(buffer),{start:0,end:length});
  samples.fill(0);
  assert.deepEqual(musicLoopRegion(buffer),{start:0,end:length});
});
test("loop removes long edge silence and does not amplify identical overlap",()=>{
  const previous=globalThis.AudioBuffer;
  globalThis.AudioBuffer=class {
    constructor({length,numberOfChannels,sampleRate}){
      Object.assign(this,{length,numberOfChannels,sampleRate,duration:length/sampleRate});
      this.channels=Array.from({length:numberOfChannels},()=>new Float32Array(length));
    }
    getChannelData(c){return this.channels[c];}
  };
  try{
    const buffer=new AudioBuffer({length:30000,numberOfChannels:2,sampleRate:1000});
    for(let c=0;c<2;c++)buffer.getChannelData(c).fill(.4,2000,28000);
    const loop=loopMusic(buffer);
    assert.equal(loop.length,23000);
    for(let c=0;c<2;c++){
      const samples=loop.getChannelData(c);
      assert.ok(samples.every(x=>Math.abs(x-.4)<.00001));
      assert.ok(Math.abs(samples[0]-samples.at(-1))<.00001);
      assert.equal(buffer.getChannelData(c)[0],0);
      assert.equal(buffer.getChannelData(c).at(-1),0);
    }
  }finally{if(previous)globalThis.AudioBuffer=previous;else delete globalThis.AudioBuffer;}
});
test("gentle ducking merges speech across normal pauses but recovers during longer pauses",()=>{
  assert.deepEqual(musicDuckWindows([{start:1,end:3},{start:5,end:8},{start:12,end:15}]),[{start:1,end:8},{start:12,end:15}]);
});
