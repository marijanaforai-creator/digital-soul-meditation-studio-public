import assert from "node:assert/strict";
import {test} from "node:test";
import {AMBIENT_PRESETS,AMBIENT_RATE,DEFAULT_AMBIENT,AMBIENT_MINUTES,createAmbientSynth,validateAmbient,wavHeader,ambientFileBytes} from "../src/lib/meditation/ambient.ts";
test("ambient settings validate all supported lengths and reject silent/out of range inputs",()=>{
 for(const seconds of [15,60,...AMBIENT_MINUTES.map(m=>m*60)])assert.equal(validateAmbient(DEFAULT_AMBIENT,seconds),true);
 for(const entry of [{...DEFAULT_AMBIENT,tone:0},{...DEFAULT_AMBIENT,volume:0},{...DEFAULT_AMBIENT,frequency:999},{...DEFAULT_AMBIENT,seed:0},{...DEFAULT_AMBIENT,seed:1.5},{...DEFAULT_AMBIENT,rain:NaN}])assert.equal(validateAmbient(entry,15),false);
 assert.equal(validateAmbient(DEFAULT_AMBIENT,3601),false);
});
test("WAV header is mono 16-bit little-endian with exact sample rate and size",()=>{
 const frames=AMBIENT_RATE*15,header=wavHeader(frames),v=new DataView(header);
 assert.equal(Buffer.from(header).toString("ascii",0,4),"RIFF");assert.equal(Buffer.from(header).toString("ascii",8,12),"WAVE");
 assert.equal(v.getUint16(22,true),1);assert.equal(v.getUint32(24,true),AMBIENT_RATE);assert.equal(v.getUint16(34,true),16);assert.equal(v.getUint32(40,true),frames*2);assert.equal(ambientFileBytes(15),44+frames*2);
 assert.equal(ambientFileBytes(3600),158760044);
});
test("every preset produces non-silent bounded audio and smooth fade endpoints",()=>{
 for(const preset of AMBIENT_PRESETS){
   const synth=createAmbientSynth(preset.settings,15),v=new DataView(synth.next(synth.total));let peak=0,energy=0;
   for(let i=0;i<synth.total;i++){const x=v.getInt16(i*2,true)/32767;peak=Math.max(peak,Math.abs(x));energy+=x*x;}
   assert.ok(peak>0.005&&peak<=.85);assert.ok(energy>0.05);assert.equal(v.getInt16(0,true),0);assert.equal(v.getInt16((synth.total-1)*2,true),0);assert.equal(synth.next(1).byteLength,0);
 }
});
test("deterministic rendering is continuous across chunk boundaries",()=>{
 const settings={...DEFAULT_AMBIENT,rain:50,forest:30,ocean:30};
 const a=createAmbientSynth(settings,15),b=createAmbientSynth(settings,15);
 const single=Buffer.from(a.next(22050)),parts=Buffer.concat([Buffer.from(b.next(1000)),Buffer.from(b.next(21050))]);
 assert.deepEqual(single,parts);
 const c=createAmbientSynth({...settings,seed:settings.seed+1},15);
 assert.notDeepEqual(single,Buffer.from(c.next(22050)));
});
test("60-minute render allocates only requested PCM chunk initially",()=>{
 const s=createAmbientSynth(DEFAULT_AMBIENT,3600);
 assert.equal(s.total,AMBIENT_RATE*3600);assert.equal(s.next(AMBIENT_RATE*3).byteLength,AMBIENT_RATE*6);assert.equal(s.position,AMBIENT_RATE*3);
});
test("new seed also changes the tone-only preset",()=>{
 const a=createAmbientSynth(DEFAULT_AMBIENT,15),b=createAmbientSynth({...DEFAULT_AMBIENT,seed:DEFAULT_AMBIENT.seed+1},15);
 assert.notDeepEqual(Buffer.from(a.next(22050)),Buffer.from(b.next(22050)));
});
