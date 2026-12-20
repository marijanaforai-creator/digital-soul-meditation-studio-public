// Browser-only recording. There is no provider, network or upload call.
export const MAX_RECORDING_SECONDS=30*60;
export const MAX_RECORDING_BYTES=80*1024*1024;
export const RECORDING_TYPES=["audio/webm;codecs=opus","audio/mp4","audio/ogg;codecs=opus"] as const;
export function audioExtension(mime:string){
  const type=mime.toLowerCase().split(";")[0].trim();
  return ({"audio/webm":".webm","video/webm":".webm","audio/mp4":".m4a","audio/x-m4a":".m4a","audio/ogg":".ogg","application/ogg":".ogg","audio/mpeg":".mp3","audio/mp3":".mp3","audio/wav":".wav","audio/x-wav":".wav","audio/flac":".flac","audio/aac":".aac"} as Record<string,string>)[type]??"";
}
export function recordingMime(supports:(type:string)=>boolean){return RECORDING_TYPES.find(supports);}
export class RecordingClock{
  private total=0;
  private since:number|null=null;
  resume(now:number){if(this.since===null)this.since=now;}
  pause(now:number){if(this.since!==null){this.total+=Math.max(0,now-this.since);this.since=null;}}
  seconds(now:number){return (this.total+(this.since===null?0:Math.max(0,now-this.since)))/1000;}
}
export function microphoneError(error:unknown){
  const name=error instanceof Error||error instanceof DOMException?error.name:"";
  if(name==="NotAllowedError"||name==="SecurityError")return "Mikrofon nije dozvoljen. Klikni na ikonicu dozvola pored adrese sajta i dozvoli mikrofon.";
  if(name==="NotFoundError"||name==="DevicesNotFoundError")return "Nije pronađen mikrofon. Poveži ili uključi mikrofon pa pokušaj ponovo.";
  if(name==="NotReadableError"||name==="TrackStartError")return "Mikrofon nije dostupan. Zatvori drugi program koji ga koristi ili proveri podešavanja zvuka.";
  return "Snimanje nije uspelo. Proveri mikrofon i koristi ažuriran pregledač.";
}
type CapturePhase="requesting"|"recording"|"paused"|"finishing";
export type CaptureCallbacks={phase:(state:CapturePhase)=>void;elapsed:(seconds:number)=>void;complete:(blob:Blob,quality?:import("./recording-quality").RecordingQuality)=>void;error:(message:string)=>void};
type Platform={
  request:()=>Promise<MediaStream>;
  create:(stream:MediaStream)=>MediaRecorder;
  now:()=>number;
  interval:(fn:()=>void)=>ReturnType<typeof setInterval>;
  clear:(id:ReturnType<typeof setInterval>)=>void;
};
function browserPlatform():Platform{
  return {
    request:()=>navigator.mediaDevices.getUserMedia({audio:{channelCount:{ideal:1},echoCancellation:false,noiseSuppression:false,autoGainControl:false},video:false}),
    create:stream=>{
      const mime=recordingMime(type=>MediaRecorder.isTypeSupported(type));
      try{return new MediaRecorder(stream,{...(mime?{mimeType:mime}:{}),audioBitsPerSecond:128000});}
      catch{return new MediaRecorder(stream);}
    },
    now:()=>performance.now(),
    interval:fn=>setInterval(fn,200),
    clear:id=>clearInterval(id)
  };
}
// One capture per instance; cancel invalidates pending permission and stops all tracks.
export class LocalMicrophoneCapture{
  private disposed=false;
  private started=false;
  private finishing=false;
  private stream:MediaStream|null=null;
  private recorder:MediaRecorder|null=null;
  private chunks:Blob[]=[];
  private size=0;
  private timer:ReturnType<typeof setInterval>|null=null;
  private clock=new RecordingClock();
  private callbacks:CaptureCallbacks;
  private platform:Platform;
  constructor(callbacks:CaptureCallbacks,platform:Platform=browserPlatform()){this.callbacks=callbacks;this.platform=platform;}
  async start(){
    if(this.disposed||this.started)return;
    this.started=true;
    this.callbacks.phase("requesting");
    try{
      const stream=await this.platform.request();
      if(this.disposed){stream.getTracks().forEach(t=>t.stop());return;}
      this.stream=stream;
      const recorder=this.platform.create(stream);this.recorder=recorder;
      recorder.ondataavailable=event=>{
        if(this.disposed||!event.data.size)return;
        this.chunks.push(event.data);this.size+=event.data.size;
        if(this.size>=MAX_RECORDING_BYTES)this.stop();
      };
      recorder.onerror=()=>this.fail("Snimanje je prekinuto zbog greške mikrofona ili pregledača.");
      recorder.onstop=()=>{
        if(this.disposed)return;
        const seconds=this.clock.seconds(this.platform.now());
        const type=recorder.mimeType||this.chunks.find(c=>c.type)?.type||"";
        const blob=new Blob(this.chunks,{type});
        this.dispose();
        this.callbacks.elapsed(seconds);
        if(!blob.size){this.callbacks.error("Snimak je prazan. Pokušaj ponovo.");return;}
        this.callbacks.complete(blob);
      };
      stream.getAudioTracks().forEach(t=>t.addEventListener("ended",()=>this.stop(),{once:true}));
      recorder.start(1000);this.clock.resume(this.platform.now());
      this.callbacks.phase("recording");
      this.timer=this.platform.interval(()=>{
        const seconds=this.clock.seconds(this.platform.now());
        this.callbacks.elapsed(seconds);
        if(seconds>=MAX_RECORDING_SECONDS)this.stop();
      });
    }catch(e){if(!this.disposed)this.fail(microphoneError(e));}
  }
  pause(){
    if(this.disposed||this.finishing||this.recorder?.state!=="recording")return;
    try{this.recorder.pause();this.clock.pause(this.platform.now());this.callbacks.elapsed(this.clock.seconds(this.platform.now()));this.callbacks.phase("paused");}
    catch(e){this.fail(microphoneError(e));}
  }
  resume(){
    if(this.disposed||this.finishing||this.recorder?.state!=="paused")return;
    try{this.recorder.resume();this.clock.resume(this.platform.now());this.callbacks.phase("recording");}
    catch(e){this.fail(microphoneError(e));}
  }
  stop(){
    if(this.disposed||this.finishing||!this.recorder||this.recorder.state==="inactive")return;
    this.finishing=true;this.clock.pause(this.platform.now());
    this.callbacks.phase("finishing");
    try{this.recorder.stop();}
    catch(e){this.fail(microphoneError(e));}
  }
  private fail(message:string){this.dispose();this.callbacks.error(message);}
  dispose(){
    if(this.disposed)return;
    this.disposed=true;
    if(this.timer!==null)this.platform.clear(this.timer);
    const r=this.recorder;
    if(r){r.ondataavailable=r.onstop=r.onerror=null;if(r.state!=="inactive")try{r.stop();}catch{/* tracks still closed */}}
    this.stream?.getTracks().forEach(t=>t.stop());
    this.stream=null;this.recorder=null;this.chunks=[];
  }
}
