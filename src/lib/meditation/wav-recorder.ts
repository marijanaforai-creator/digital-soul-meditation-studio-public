import {RecordingClock,microphoneError,MAX_RECORDING_BYTES,type CaptureCallbacks} from "./recorder";
import {pcm16Wav,type RecordingGap} from "./recording-quality";
export const MAX_WAV_SECONDS=600;
// Capture raw PCM on the audio rendering thread, rather than re-encoding Opus.
export class WavMicrophoneCapture{
  private disposed=false;private stopping=false;private paused=false;private context:AudioContext|null=null;private stream:MediaStream|null=null;
  private source:MediaStreamAudioSourceNode|null=null;private node:AudioWorkletNode|null=null;private silent:GainNode|null=null;
  private clock=new RecordingClock();private chunks:ArrayBuffer[]=[];private timer:ReturnType<typeof setInterval>|null=null;private deadline:ReturnType<typeof setTimeout>|null=null;
  private maxSeconds=MAX_WAV_SECONDS;private callbacks:CaptureCallbacks;
  constructor(callbacks:CaptureCallbacks){this.callbacks=callbacks;}
  async start(){
    if(this.disposed||this.context)return;
    this.callbacks.phase("requesting");
    try{
      const ctx=new AudioContext();this.context=ctx;
      if(!ctx.audioWorklet)throw new Error("WAV snimanje nije podržano.");
      await ctx.resume();
      if(this.disposed)return;
      const stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:{ideal:1},echoCancellation:false,noiseSuppression:false,autoGainControl:false},video:false});
      if(this.disposed){stream.getTracks().forEach(t=>t.stop());return;}
      this.stream=stream;await ctx.audioWorklet.addModule("/audio/pcm-capture.js");
      if(this.disposed)return;
      const cap=Math.min(MAX_WAV_SECONDS*ctx.sampleRate,Math.floor((MAX_RECORDING_BYTES-44)/2));
      this.maxSeconds=cap/ctx.sampleRate;
      const node=new AudioWorkletNode(ctx,"digital-soul-pcm-capture",{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[1],processorOptions:{maxFrames:cap}});
      this.node=node;this.source=ctx.createMediaStreamSource(stream);this.silent=ctx.createGain();this.silent.gain.value=0;
      node.port.onmessage=e=>{
        if(this.disposed)return;
        if(e.data?.kind==="pcm"&&e.data.data instanceof ArrayBuffer)this.chunks.push(e.data.data);
        else if(e.data?.kind==="done")this.complete(Array.isArray(e.data.gaps)?e.data.gaps:[]);
      };
      node.onprocessorerror=()=>this.fail("WAV snimanje je prekinuto. Probaj kraći snimak ili WebM.");
      stream.getAudioTracks().forEach(track=>track.addEventListener("ended",()=>this.stop(),{once:true}));
      this.source.connect(node);node.connect(this.silent);this.silent.connect(ctx.destination);
      this.clock.resume(performance.now());this.callbacks.phase("recording");
      this.timer=setInterval(()=>{const seconds=this.clock.seconds(performance.now());this.callbacks.elapsed(seconds);if(seconds>=this.maxSeconds)this.stop();},200);
    }catch(e){if(!this.disposed)this.fail(e instanceof Error&&e.message==="WAV snimanje nije podržano."?e.message:microphoneError(e));}
  }
  pause(){if(!this.node||this.disposed||this.stopping||this.paused)return;this.node.port.postMessage("pause");this.paused=true;this.clock.pause(performance.now());this.callbacks.phase("paused");}
  resume(){if(!this.node||this.disposed||this.stopping||!this.paused)return;this.node.port.postMessage("resume");this.paused=false;this.clock.resume(performance.now());this.callbacks.phase("recording");}
  stop(){if(!this.node||this.disposed||this.stopping)return;this.stopping=true;this.clock.pause(performance.now());this.callbacks.phase("finishing");this.node.port.postMessage("stop");this.deadline=setTimeout(()=>this.complete([],"Pregledač nije potvrdio kraj snimanja; sačuvan je samo primljeni deo."),3000);}
  private complete(gaps:RecordingGap[],note?:string){
    if(this.disposed||!this.context)return;
    this.clock.pause(performance.now());
    const rate=this.context.sampleRate,seconds=this.chunks.reduce((n,b)=>n+b.byteLength/2,0)/rate,wall=this.clock.seconds(performance.now());
    try{
      const blob=pcm16Wav(this.chunks,rate);
      if(wall-seconds>.5)note=(note?note+" ":"")+"Trajanje primljenog zvuka je kraće od aktivnog vremena snimanja (oko "+(wall-seconds).toFixed(1)+" s); preslušaj snimak.";
      this.dispose();this.callbacks.elapsed(seconds);this.callbacks.complete(blob,{checked:!note,gaps,note});
    }catch(e){this.fail(e instanceof Error?e.message:"WAV snimak nije spreman.");}
  }
  private fail(message:string){this.dispose();this.callbacks.error(message);}
  dispose(){
    if(this.disposed)return;this.disposed=true;
    if(this.timer!==null)clearInterval(this.timer);if(this.deadline!==null)clearTimeout(this.deadline);
    if(this.node){this.node.port.onmessage=null;this.node.port.close();this.node.disconnect();}
    this.source?.disconnect();this.silent?.disconnect();this.stream?.getTracks().forEach(t=>t.stop());
    if(this.context&&this.context.state!=="closed")void this.context.close().catch(()=>{});
    this.chunks=[];this.stream=null;this.context=null;this.node=null;
  }
}
