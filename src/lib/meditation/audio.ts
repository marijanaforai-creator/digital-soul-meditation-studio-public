export type AudioPart = {type:"speech";buffer:AudioBuffer}|{type:"silence";seconds:number};
export type MixSettings={duration:number;speed:number;reverb:number;echo:number;decay:number;voiceLevel:number;musicLevel:number;musicBedSeconds:0|300|600;musicRepeat:boolean;musicStart:number;musicEnd:number;fadeIn:number;fadeOut:number;duck:boolean;intro:number;outro:number;voiceLow:number;voiceMid:number;voiceHigh:number;musicLow:number;musicMid:number;musicHigh:number;voiceCleanup:boolean;voiceNormalize:boolean};
export const DEFAULT_MIX:MixSettings={duration:3,speed:1,reverb:12,echo:0,decay:2,voiceLevel:100,musicLevel:15,musicBedSeconds:0,musicRepeat:true,musicStart:0,musicEnd:0,fadeIn:4,fadeOut:8,duck:true,intro:2,outro:5,voiceLow:0,voiceMid:0,voiceHigh:0,musicLow:0,musicMid:0,musicHigh:0,voiceCleanup:false,voiceNormalize:false};

export async function decodeAudio(data: ArrayBuffer) {
  const ctx=new AudioContext();
  try {return await ctx.decodeAudioData(data);}
  finally {await ctx.close();}
}
function impulse(ctx:OfflineAudioContext,seconds:number){
  const length=Math.ceil(ctx.sampleRate*seconds),buffer=ctx.createBuffer(2,length,ctx.sampleRate);
  let seed=123456;
  for(let c=0;c<2;c++){const data=buffer.getChannelData(c);for(let i=0;i<length;i++){seed=(Math.imul(seed,1664525)+1013904223)|0;data[i]=(seed/2147483648)*Math.pow(1-i/length,2.5);}}
  return buffer;
}
export function audioBufferToWav(buffer:Pick<AudioBuffer,"numberOfChannels"|"length"|"sampleRate"|"getChannelData">) {
  const {numberOfChannels:channels,length,sampleRate:rate}=buffer;
  const block=channels*2, size=length*block, bytes=new ArrayBuffer(44+size), view=new DataView(bytes);
  const ascii=(offset:number,s:string)=>{for(let i=0;i<s.length;i++)view.setUint8(offset+i,s.charCodeAt(i));};
  ascii(0,"RIFF");view.setUint32(4,36+size,true);ascii(8,"WAVE");ascii(12,"fmt ");view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,channels,true);view.setUint32(24,rate,true);view.setUint32(28,rate*block,true);view.setUint16(32,block,true);view.setUint16(34,16,true);ascii(36,"data");view.setUint32(40,size,true);
  const data=Array.from({length:channels},(_,c)=>buffer.getChannelData(c));let peak=0;
  for(const samples of data)for(let i=0;i<length;i++)peak=Math.max(peak,Math.abs(samples[i]));
  // Attenuate only when needed, to keep the chosen narration/music loudness ratio.
  const gain=peak>.95?.95/peak:1;let off=44;
  for(let i=0;i<length;i++)for(let c=0;c<channels;c++){const x=Math.max(-1,Math.min(1,data[c][i]*gain));view.setInt16(off,x<0?x*32768:x*32767,true);off+=2;}
  return new Blob([bytes],{type:"audio/wav"});
}
// Find a useful repeat region without changing the original audio. AI music
// often starts/ends with a fade or silence; repeating those edges makes holes.
type SampleBuffer=Pick<AudioBuffer,"length"|"sampleRate"|"numberOfChannels"|"getChannelData">;
export function musicLoopRegion(buffer:SampleBuffer){
  const {length,sampleRate}=buffer;
  const block=Math.max(1,Math.round(sampleRate*.25));
  const levels:number[]=[];
  const channels=Array.from({length:buffer.numberOfChannels},(_,c)=>buffer.getChannelData(c));
  const stride=Math.max(1,Math.floor(sampleRate/8000));
  for(let start=0;start<length;start+=block){
    let sum=0,n=0;
    for(const samples of channels)for(let i=start;i<Math.min(length,start+block);i+=stride){sum+=samples[i]*samples[i];n++;}
    levels.push(Math.sqrt(sum/Math.max(1,n)));
  }
  const sorted=[...levels].sort((a,b)=>a-b),typical=sorted[Math.floor(sorted.length*.65)]??0;
  if(length<sampleRate*4||typical<.0001)return {start:0,end:length};
  const limit=Math.min(Math.floor(length*.18/block),Math.floor(sampleRate*12/block));
  const threshold=typical*.55;
  let first=0,last=levels.length-1;
  while(first<limit&&levels[first]<threshold)first++;
  while(last>=levels.length-limit&&levels[last]<threshold)last--;
  const start=first*block,end=Math.min(length,(last+1)*block);
  return end-start>=sampleRate*2?{start,end}:{start:0,end:length};
}
export function loopMusic(buffer:AudioBuffer){
  const {start,end}=musicLoopRegion(buffer);
  const frames=Math.floor(Math.min(3*buffer.sampleRate,(end-start)/4));
  if(frames<2)return buffer;
  const length=end-start-frames;
  const loop=new AudioBuffer({length,numberOfChannels:buffer.numberOfChannels,sampleRate:buffer.sampleRate});
  // Equal-power transition for unrelated sounds; compensate for positively
  // correlated sections to avoid a sudden increase in loudness at the join.
  let xy=0,xx=0,yy=0;
  for(let c=0;c<buffer.numberOfChannels;c++){
    const src=buffer.getChannelData(c);
    for(let i=0;i<frames;i+=4){const a=src[end-frames+i],b=src[start+i];xy+=a*b;xx+=a*a;yy+=b*b;}
  }
  const correlation=xx>0&&yy>0?Math.max(0,Math.min(1,xy/Math.sqrt(xx*yy))):0;
  for(let c=0;c<buffer.numberOfChannels;c++){
    const src=buffer.getChannelData(c),dst=loop.getChannelData(c);
    dst.set(src.subarray(start+frames,end));
    for(let i=0;i<frames;i++){
      const fade=i/(frames-1),a=Math.cos(fade*Math.PI/2),b=Math.sin(fade*Math.PI/2);
      dst[length-frames+i]=(src[end-frames+i]*a+src[start+i]*b)/Math.sqrt(1+2*correlation*a*b);
    }
  }
  return loop;
}
export function getMusicPlaybackPlan(sourceSeconds:number,mixSeconds:number,bedSeconds:0|300|600,repeat:boolean){
  if(!Number.isFinite(sourceSeconds)||sourceSeconds<=0||!Number.isFinite(mixSeconds)||mixSeconds<=0)return {seconds:0,loop:false};
  const seconds=Math.min(mixSeconds,repeat?mixSeconds:bedSeconds||sourceSeconds);
  return {seconds,loop:seconds>sourceSeconds};
}
function configureMusic(source:AudioBufferSourceNode,buffer:AudioBuffer,seconds:number){
  const loop=seconds>buffer.duration;
  source.buffer=loop?loopMusic(buffer):buffer;
  source.loop=loop;
}
function fadeMusic(gain:AudioParam,seconds:number,fadeInSeconds:number,fadeOutSeconds:number,start=0){
  const fadeIn=Math.min(Math.max(0,fadeInSeconds),seconds/3);
  const fadeOut=Math.min(Math.max(.02,fadeOutSeconds),seconds/3);
  gain.setValueAtTime(fadeIn?0:1,start);
  if(fadeIn)gain.linearRampToValueAtTime(1,start+fadeIn);
  gain.setValueAtTime(1,start+seconds-fadeOut);
  gain.linearRampToValueAtTime(0,start+seconds);
}
// Local-only extension. Use the same crossfade loop as the final mixer.
export async function renderMusicBed(buffer:AudioBuffer,seconds:300|600){
  if(![300,600].includes(seconds))throw new Error("Izaberi 5 ili 10 minuta.");
  if(!Number.isFinite(buffer.duration)||buffer.duration<=0)throw new Error("Muzička podloga nije dostupna.");
  const rate=44100;
  const ctx=new OfflineAudioContext(2,Math.ceil(seconds*rate),rate);
  const source=ctx.createBufferSource(),gain=ctx.createGain();
  configureMusic(source,buffer,seconds);
  source.connect(gain);gain.connect(ctx.destination);
  fadeMusic(gain.gain,seconds,1,2);
  source.start(0);source.stop(seconds);
  const rendered=await ctx.startRendering();
  return {blob:audioBufferToWav(rendered),seconds:rendered.duration,rate};
}
export type TimelinePart={kind:"speech"|"pause";seconds:number;estimated?:boolean};
export type TimelineClip={kind:"speech"|"pause";index:number;start:number;end:number;estimated:boolean};
export type MixTimeline={duration:number;clips:TimelineClip[];voiceEnd:number;music:{start:number;end:number;seconds:number;loop:boolean}|null;estimated:boolean};
export function planMixTimeline(parts:TimelinePart[],settings:MixSettings,musicSourceSeconds=0):MixTimeline{
  let cursor=settings.intro,speechIndex=0,pauseIndex=0;
  const clips:TimelineClip[]=parts.map(part=>{
    const start=cursor;
    cursor+=part.kind==="speech"?part.seconds/settings.speed:part.seconds;
    return {kind:part.kind,index:part.kind==="speech"?speechIndex++:pauseIndex++,start,end:cursor,estimated:Boolean(part.estimated)};
  });
  const tail=Math.max(settings.outro,(settings.reverb>0&&settings.echo>-100)?settings.decay+1:1);
  const duration=Math.max(settings.duration*60,cursor+tail);
  const start=Math.min(duration,Math.max(0,settings.musicStart??0));
  const requestedEnd=settings.musicEnd??0;
  const endLimit=requestedEnd>0?Math.min(duration,requestedEnd):duration;
  const playback=getMusicPlaybackPlan(musicSourceSeconds,Math.max(0,endLimit-start),settings.musicBedSeconds,settings.musicRepeat);
  const music=playback.seconds>0?{start,end:start+playback.seconds,...playback}:null;
  return {duration,clips,voiceEnd:cursor,music,estimated:clips.some(c=>c.estimated)};
}
function toTimelineParts(parts:AudioPart[]):TimelinePart[]{
  return parts.map(p=>p.type==="silence"?{kind:"pause",seconds:p.seconds}:{kind:"speech",seconds:p.buffer.duration});
}
export function getMixDuration(parts:AudioPart[],settings:MixSettings){
  return planMixTimeline(toTimelineParts(parts),settings).duration;
}
export function musicDuckWindows(windows:{start:number;end:number}[]){
  const merged:{start:number;end:number}[]=[];
  for(const w of windows){
    const last=merged[merged.length-1];
    // Preserve a steady bed in natural speech pauses instead of cycling volume.
    if(last&&w.start-last.end<=2.5)last.end=Math.max(last.end,w.end);
    else merged.push({...w});
  }
  return merged;
}
// Optional clean-up is deliberately conservative: no hard noise gate and
// no gain boost above 6 dB. Original source buffers are never modified.
export function peakNormalizationGain(parts:AudioPart[]){
  let peak=0;
  for(const part of parts)if(part.type==="speech"){
    for(let c=0;c<part.buffer.numberOfChannels;c++){
      const data=part.buffer.getChannelData(c);
      for(let i=0;i<data.length;i++)peak=Math.max(peak,Math.abs(data[i]));
    }
  }
  return Number.isFinite(peak)&&peak>0.0001?Math.min(2,.5/peak):1;
}
export function quietVoiceEnvelope(buffer:SampleBuffer){
  const block=Math.max(1,Math.round(buffer.sampleRate*.05));
  const levels:number[]=[],channels=Array.from({length:buffer.numberOfChannels},(_,c)=>buffer.getChannelData(c));
  for(let i=0;i<buffer.length;i+=block){
    let sum=0,count=0;for(const c of channels)for(let j=i;j<Math.min(i+block,buffer.length);j++){sum+=c[j]*c[j];count++;}
    levels.push(Math.sqrt(sum/Math.max(1,count)));
  }
  return levels.map((level,i)=>{
    // Preserve syllable beginnings and tails; the quietest frames never mute.
    const nearby=Math.max(level,levels[i-1]??0,levels[i+1]??0,levels[i+2]??0);
    const db=20*Math.log10(Math.max(nearby,.000001));
    return {seconds:i*block/buffer.sampleRate,gain:Math.max(.4,Math.min(1,.4+(db+55)*.6/15))};
  });
}
type EQ={low:number;mid:number;high:number;cleanup?:boolean};
export function eqPlan(eq:EQ){
  const bands:{type:BiquadFilterType;frequency:number;gain?:number;Q?:number}[]=[];
  if(eq.cleanup)bands.push({type:"highpass",frequency:75,Q:.707});
  for(const [type,frequency,gain] of [["lowshelf",150,eq.low],["peaking",1200,eq.mid],["highshelf",4500,eq.high]] as const){
    if(Number.isFinite(gain)&&gain!==0)bands.push({type,frequency,gain:Math.max(-12,Math.min(12,gain)),...(type==="peaking"?{Q:.8}:{})});
  }
  return bands;
}
function eqChain(ctx:OfflineAudioContext,eq:EQ){
  const bands=eqPlan(eq);
  if(!bands.length)return null;
  const filters=bands.map(b=>{const f=ctx.createBiquadFilter();f.type=b.type;f.frequency.value=b.frequency;if(b.gain!==undefined)f.gain.value=b.gain;if(b.Q!==undefined)f.Q.value=b.Q;return f;});
  for(let i=1;i<filters.length;i++)filters[i-1].connect(filters[i]);
  return {input:filters[0],output:filters[filters.length-1]};
}
export async function renderMix(parts:AudioPart[],music:AudioBuffer|null,settings:MixSettings){
  if(!parts.some(p=>p.type==="speech"))throw new Error("Prvo učitaj ili generiši naraciju.");
  const timeline=planMixTimeline(toTimelineParts(parts),settings,music?.duration??0);
  const duration=timeline.duration;
  if(duration>2100)throw new Error("Miks je duži od 35 minuta. Podeli ga na dva dela.");
  // For longer projects, reduce memory pressure without resampling short exports.
  const rate=duration<=600?44100:32000;
  const ctx=new OfflineAudioContext(2,Math.ceil(duration*rate),rate);
  const voice=ctx.createGain(),comp=ctx.createDynamicsCompressor(),master=ctx.createGain();
  voice.gain.value=settings.voiceLevel/100*(settings.voiceNormalize?peakNormalizationGain(parts):1);master.gain.value=.88;comp.threshold.value=-10;comp.knee.value=12;comp.ratio.value=3;comp.attack.value=.004;comp.release.value=.24;
  voice.connect(comp);comp.connect(master);master.connect(ctx.destination);
  const echo=Math.max(0,settings.echo)/100,reverb=settings.reverb/100*(1-Math.max(0,-settings.echo)/100);
  let convolver:ConvolverNode|null=null,delay:DelayNode|null=null;
  if(reverb>0){convolver=ctx.createConvolver();convolver.buffer=impulse(ctx,settings.decay);const gain=ctx.createGain();gain.gain.value=reverb*.55;convolver.connect(gain);gain.connect(voice);}
  if(echo>0){delay=ctx.createDelay(2);delay.delayTime.value=.42;const gain=ctx.createGain(),feedback=ctx.createGain();gain.gain.value=echo*.48;feedback.gain.value=Math.min(.5,echo*1.35);delay.connect(gain);gain.connect(voice);delay.connect(feedback);feedback.connect(delay);}
  const voiceEQ=eqChain(ctx,{low:settings.voiceLow,mid:settings.voiceMid,high:settings.voiceHigh,cleanup:settings.voiceCleanup});
  function connectVoice(node:AudioNode){node.connect(voice);if(convolver)node.connect(convolver);if(delay)node.connect(delay);}
  if(voiceEQ)connectVoice(voiceEQ.output);
  const windows:{start:number;end:number}[]=[];
  for(const [i,part] of parts.entries()){
    if(part.type==="silence")continue;
    const {start,end}=timeline.clips[i];
    const source=ctx.createBufferSource();source.buffer=part.buffer;source.playbackRate.value=settings.speed;
    let signal:AudioNode=source;
    if(settings.voiceCleanup){
      const gate=ctx.createGain();source.connect(gate);signal=gate;
      const envelope=quietVoiceEnvelope(part.buffer);
      if(envelope.length){gate.gain.setValueAtTime(envelope[0].gain,start);
        for(const point of envelope.slice(1))gate.gain.linearRampToValueAtTime(point.gain,start+point.seconds/settings.speed);}
    }
    if(voiceEQ)signal.connect(voiceEQ.input);else connectVoice(signal);
    source.start(start);windows.push({start,end});
  }
  if(music&&timeline.music){
    const bed=ctx.createBufferSource(),gain=ctx.createGain(),volume=ctx.createGain(),duck=ctx.createGain();
    const playback=timeline.music;
    configureMusic(bed,music,playback.seconds);bed.connect(gain);gain.connect(duck);duck.connect(volume);const musicEQ=eqChain(ctx,{low:settings.musicLow,mid:settings.musicMid,high:settings.musicHigh});if(musicEQ){volume.connect(musicEQ.input);musicEQ.output.connect(master);}else volume.connect(master);volume.gain.value=settings.musicLevel/100;
    fadeMusic(gain.gain,playback.seconds,settings.fadeIn,settings.fadeOut,playback.start);
    duck.gain.value=1;
    if(settings.duck){
      // Gentle ducking: never reduce more than 28%, with slow recovery.
      // The music bypasses the voice compressor so loud words do not pump the bed.
      for(const w of musicDuckWindows(windows)){
        duck.gain.setTargetAtTime(.72,Math.max(0,w.start-.35),.22);
        duck.gain.setTargetAtTime(1,w.end,.8);
      }
    }
    bed.start(playback.start);bed.stop(playback.end);
  }
  const rendered=await ctx.startRendering();
  return {blob:audioBufferToWav(rendered),seconds:rendered.duration,rate};
}

// A dry narration export preserves the exact speech/pause sequence, with no music,
// duration padding, pitch changes, spatial effects or additional provider calls.
export function getNarrationDuration(parts:AudioPart[]){
  return parts.reduce((sum,p)=>sum+(p.type==="silence"?p.seconds:p.buffer.duration),0);
}
export async function renderNarration(parts:AudioPart[]){
  if(!parts.some(p=>p.type==="speech"))throw new Error("Prvo učitaj ili generiši naraciju.");
  const duration=getNarrationDuration(parts);
  if(!Number.isFinite(duration)||duration<=0||duration>2100)throw new Error("Naracija mora biti kraća od 35 minuta.");
  const rate=duration<=600?44100:32000;
  const ctx=new OfflineAudioContext(2,Math.ceil(duration*rate),rate);
  let start=0;
  for(const part of parts){
    if(part.type==="silence"){start+=part.seconds;continue;}
    const source=ctx.createBufferSource();source.buffer=part.buffer;source.connect(ctx.destination);source.start(start);start+=part.buffer.duration;
  }
  const rendered=await ctx.startRendering();
  return {blob:audioBufferToWav(rendered),seconds:rendered.duration,rate};
}

// Production presets are configuration only. Never capture scripts, audio, credentials,
// personal voice options or pronunciation rules when making a reusable preset.
export type ProductionPreset={settings:MixSettings;defaultPause:number};
export type BuiltInPreset=ProductionPreset&{id:string;name:string;description:string};
const durations=[1,3,5,10,20,30];
const pauseChoices=[1,2,3,4,5,10,15,30,60];
export function captureProductionPreset(raw:unknown,defaultPause:unknown):ProductionPreset{
  const r=raw&&typeof raw==="object"?raw as Record<string,unknown>:{};
  const number=(key:keyof MixSettings,min:number,max:number)=>typeof r[key]==="number"&&Number.isFinite(r[key])?Math.min(max,Math.max(min,r[key] as number)):DEFAULT_MIX[key] as number;
  const choice=(key:keyof MixSettings,choices:readonly number[])=>typeof r[key]==="number"&&choices.includes(r[key] as number)?r[key] as number:DEFAULT_MIX[key] as number;
  const bool=(key:"musicRepeat"|"duck"|"voiceCleanup"|"voiceNormalize")=>typeof r[key]==="boolean"?r[key] as boolean:DEFAULT_MIX[key];
  return {settings:{
    duration:choice("duration",durations),speed:number("speed",.8,1.15),
    reverb:number("reverb",0,40),echo:number("echo",-100,35),decay:number("decay",.5,4),
    voiceLevel:number("voiceLevel",40,120),musicLevel:number("musicLevel",0,60),
    musicBedSeconds:choice("musicBedSeconds",[0,300,600]) as 0|300|600,musicRepeat:bool("musicRepeat"),
    musicStart:number("musicStart",0,2100),musicEnd:number("musicEnd",0,2100),
    fadeIn:number("fadeIn",0,20),fadeOut:number("fadeOut",0,30),duck:bool("duck"),
    intro:number("intro",0,30),outro:number("outro",0,60),
    voiceLow:number("voiceLow",-12,12),voiceMid:number("voiceMid",-12,12),voiceHigh:number("voiceHigh",-12,12),musicLow:number("musicLow",-12,12),musicMid:number("musicMid",-12,12),musicHigh:number("musicHigh",-12,12),voiceCleanup:bool("voiceCleanup"),voiceNormalize:bool("voiceNormalize")
  },defaultPause:typeof defaultPause==="number"&&pauseChoices.includes(defaultPause)?defaultPause:4};
}
export function applyProductionPreset(current:MixSettings,preset:ProductionPreset,includeTiming:boolean):ProductionPreset{
  const safe=captureProductionPreset(preset.settings,preset.defaultPause);
  if(includeTiming)return safe;
  return {...safe,settings:{...safe.settings,duration:current.duration,musicBedSeconds:current.musicBedSeconds,musicRepeat:current.musicRepeat,musicStart:current.musicStart??0,musicEnd:current.musicEnd??0}};
}
const production=(id:string,name:string,description:string,settings:Partial<MixSettings>,pause:number):BuiltInPreset=>({id,name,description,...captureProductionPreset({...DEFAULT_MIX,...settings},pause)});
export const PRODUCTION_PRESETS:readonly BuiltInPreset[]=[
  production("calm","Mirna meditacija","Ujednačen, blizak glas i diskretna ambijentalna podloga.",{duration:10,speed:.95,reverb:12,echo:0,decay:2,voiceLevel:100,musicLevel:10,fadeIn:5,fadeOut:9,intro:4,outro:10},4),
  production("sleep","Priprema za san","Sporija naracija, tiša muzika i dug, postepen završetak.",{duration:20,speed:.85,reverb:8,echo:0,decay:2.5,voiceLevel:92,musicLevel:8,fadeIn:12,fadeOut:25,intro:15,outro:45},10),
  production("affirmations","Afirmacije","Jasno izgovorene rečenice i nenametljiva pratnja.",{duration:5,speed:1,reverb:5,echo:0,decay:1,voiceLevel:105,musicLevel:10,fadeIn:3,fadeOut:6,intro:3,outro:8},4),
  production("relax","Duboko opuštanje","Malo sporiji glas, mekan prostor i više vremena između uputstava.",{duration:10,speed:.9,reverb:15,echo:0,decay:3,voiceLevel:98,musicLevel:12,fadeIn:8,fadeOut:15,intro:8,outro:25},10),
  production("visualize","Vođena vizualizacija","Prostraniji zvuk, lagana podloga i pauze za zamišljanje.",{duration:10,speed:.95,reverb:20,echo:5,decay:3,voiceLevel:100,musicLevel:14,fadeIn:8,fadeOut:12,intro:10,outro:20},10),
  production("reflect","Samorefleksija","Prirodan, neposredan glas i duže pauze za lično razmišljanje.",{duration:10,speed:.95,reverb:3,echo:0,decay:1,voiceLevel:105,musicLevel:6,fadeIn:5,fadeOut:8,intro:3,outro:15},15),
  production("morning","Jutarnji fokus","Razgovetan glas, življi tempo i lagan uvod.",{duration:5,speed:1.05,reverb:5,echo:0,decay:1,voiceLevel:105,musicLevel:12,fadeIn:3,fadeOut:5,intro:3,outro:5},3),
  production("breathing","Disanje i prisutnost","Diskretna muzika, prirodan glas i prostor između rečenica.",{duration:5,speed:.95,reverb:6,echo:0,decay:1.5,voiceLevel:100,musicLevel:8,fadeIn:5,fadeOut:10,intro:5,outro:15},5)
];
