import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import {DEFAULT_MIX,eqPlan,peakNormalizationGain,quietVoiceEnvelope,captureProductionPreset} from "../src/lib/meditation/audio.ts";
import {inspectWebmOpus,opusPacketMilliseconds,pcm16Wav} from "../src/lib/meditation/recording-quality.ts";

test("EQ is opt-in, independently bounded, and highpass is only enabled for cleanup",()=>{
  assert.deepEqual(eqPlan({low:0,mid:0,high:0}),[]);
  assert.deepEqual(eqPlan({low:3,mid:-2,high:-24,cleanup:true}),[
    {type:"highpass",frequency:75,Q:.707},{type:"lowshelf",frequency:150,gain:3},{type:"peaking",frequency:1200,gain:-2,Q:.8},{type:"highshelf",frequency:4500,gain:-12}
  ]);
  const older=captureProductionPreset({duration:5},4).settings;
  for(const key of ["voiceLow","voiceMid","voiceHigh","musicLow","musicMid","musicHigh"])assert.equal(older[key],0);
  assert.equal(older.voiceCleanup,false);assert.equal(older.voiceNormalize,false);
  const p=captureProductionPreset({...DEFAULT_MIX,voiceHigh:-4,musicHigh:-7,voiceNormalize:true,voiceCleanup:true},4).settings;
  assert.equal(p.voiceHigh,-4);assert.equal(p.musicHigh,-7);assert.equal(p.voiceNormalize,true);assert.equal(p.voiceCleanup,true);
});
test("normalization uses a single gain for all speech, targets -6 dBFS, caps boosts and handles silence",()=>{
  const speech=(...values)=>({type:"speech",buffer:{numberOfChannels:1,getChannelData:()=>Float32Array.from(values)}});
  assert.ok(Math.abs(peakNormalizationGain([speech(.2,-.25),speech(.4)])-1.25)<1e-5);
  assert.equal(peakNormalizationGain([speech(.02)]),2);
  assert.equal(peakNormalizationGain([speech(0)]),1);
  assert.equal(peakNormalizationGain([speech(-1)]),.5);
});
test("quiet envelope reduces quiet background but does not mute or cut speech beginnings",()=>{
 const data=new Float32Array(1000).fill(.001);data.fill(.1,500,600);
 const e=quietVoiceEnvelope({length:data.length,sampleRate:1000,numberOfChannels:1,getChannelData:()=>data});
 assert.equal(e[0].gain,.4);
 assert.equal(e[8].gain,1);assert.equal(e[10].gain,1);
 assert.ok(e.every(p=>p.gain>=.4&&p.gain<=1));
 assert.equal(data[0],Math.fround(.001));
});
test("Opus TOC frame-duration parsing covers 60ms Chrome blocks, short and multiple frames",()=>{
  assert.equal(opusPacketMilliseconds(Uint8Array.of(0x18)),60);
  assert.equal(opusPacketMilliseconds(Uint8Array.of(0x80)),2.5);
  assert.equal(opusPacketMilliseconds(Uint8Array.of(0x99)),40);
  assert.equal(opusPacketMilliseconds(Uint8Array.of(0x9b,3)),60);
});
const elm=(id,data)=>[...id,0x80|data.length,...data];
const block=(ms)=>elm([0xa3],[0x81,ms>>8,ms&255,0x80,0x18,0x00]);
test("WebM diagnostic detects a real timecode gap without mistaking adjacent blocks for gaps",()=>{
  const cluster=elm([0x1f,0x43,0xb6,0x75],[...elm([0xe7],[0]),...block(0),...block(60),...block(1176)]);
  const b=Uint8Array.from(elm([0x18,0x53,0x80,0x67],cluster));
  const r=inspectWebmOpus(b.buffer);
  assert.equal(r.checked,true);assert.equal(r.gaps.length,1);assert.ok(Math.abs(r.gaps[0].at-.12)<1e-6);assert.ok(Math.abs(r.gaps[0].seconds-1.056)<1e-6);
  assert.deepEqual(inspectWebmOpus(Uint8Array.of(0,1,2).buffer),{checked:false,gaps:[]});
});
test("raw WAV header contains exact mono PCM sample rate, size and sample bytes",async()=>{
  const blob=pcm16Wav([new Int16Array([123,-456]).buffer,new Int16Array([789]).buffer],48000);
  const v=new DataView(await blob.arrayBuffer());assert.equal(blob.type,"audio/wav");assert.equal(v.getUint16(22,true),1);assert.equal(v.getUint32(24,true),48000);assert.equal(v.getUint32(40,true),6);assert.equal(v.getInt16(46,true),-456);
});
test("AudioWorklet writes samples, excludes manual pauses, detects timing gaps and releases at cap",()=>{
 const messages=[];let C;
 const ctx=vm.createContext({AudioWorkletProcessor:class{constructor(){this.port={postMessage:m=>messages.push(m),onmessage:null};}},sampleRate:1000,currentFrame:0,registerProcessor:(_,klass)=>{C=klass;}});
 vm.runInContext(fs.readFileSync(new URL("../public/audio/pcm-capture.js",import.meta.url),"utf8"),ctx);
 const p=new C({processorOptions:{maxFrames:512}});const frame=new Float32Array(128).fill(.25);
 p.process([[frame]]);p.port.onmessage({data:"pause"});ctx.currentFrame=128;p.process([[frame]]);
 p.port.onmessage({data:"resume"});ctx.currentFrame=256;p.process([[frame]]);
 ctx.currentFrame=500;p.process([[frame]]);
 ctx.currentFrame=628;assert.equal(p.process([[frame]]),false);
 const done=messages.find(x=>x.kind==="done");assert.equal(done.frames,512);assert.equal(done.gaps.length,1);assert.ok(Math.abs(done.gaps[0].seconds-.116)<1e-8);
 assert.equal(messages.filter(x=>x.kind==="pcm").reduce((n,x)=>n+x.data.byteLength,0),1024);
});

test("final mix routes separate EQ chains and normalization without altering original sample buffers",async()=>{
 const {renderMix}=await import("../src/lib/meditation/audio.ts");
 const filters=[],sources=[],gains=[];
 const param=()=>({value:0,setValueAtTime(){},linearRampToValueAtTime(){},setTargetAtTime(){}});
 const node=()=>({targets:[],connect(t){this.targets.push(t);return t;}});
 const prior=globalThis.OfflineAudioContext;
 globalThis.OfflineAudioContext=class{
  constructor(){this.destination=node();}
  createGain(){const n={...node(),gain:param()};gains.push(n);return n;}
  createDynamicsCompressor(){return {...node(),threshold:param(),knee:param(),ratio:param(),attack:param(),release:param()};}
  createBiquadFilter(){const n={...node(),type:"",frequency:param(),Q:param(),gain:param()};filters.push(n);return n;}
  createBufferSource(){const n={...node(),playbackRate:param(),start(){},stop(){}};sources.push(n);return n;}
  async startRendering(){return {numberOfChannels:1,length:1,sampleRate:44100,duration:60,getChannelData:()=>new Float32Array([0])};}
 };
 try{
  const data=new Float32Array(1000).fill(.25);
  const voice={duration:1,numberOfChannels:1,length:data.length,sampleRate:1000,getChannelData:()=>data};
  await renderMix([{type:"speech",buffer:voice}],{duration:90},{...DEFAULT_MIX,duration:1,reverb:0,echo:0,voiceCleanup:true,voiceNormalize:true,voiceHigh:-4,musicLow:3});
  assert.deepEqual(filters.map(f=>[f.type,f.gain.value]),[["highpass",0],["highshelf",-4],["lowshelf",3]]);
  assert.equal(gains[0].gain.value,2);assert.equal(sources[0].targets[0],gains[2]);assert.equal(gains[2].targets[0],filters[0]);assert.equal(filters[1].targets[0],gains[0]);
  assert.equal(filters[2].targets[0],gains[1]);assert.ok(data.every(v=>v===.25));
 }finally{if(prior)globalThis.OfflineAudioContext=prior;else delete globalThis.OfflineAudioContext;}
});
