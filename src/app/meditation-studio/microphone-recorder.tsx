"use client";
import {useEffect,useRef,useState} from "react";
import {Mic2,Pause,Play,Square,Download,Check,Trash2} from "lucide-react";
import {decodeAudio} from "@/lib/meditation/audio";
import {LocalMicrophoneCapture,MAX_RECORDING_BYTES,MAX_RECORDING_SECONDS,audioExtension} from "@/lib/meditation/recorder";
import {formatTime} from "@/lib/meditation/script";
import s from "./studio.module.css";

type Phase="idle"|"requesting"|"recording"|"paused"|"finishing"|"review";
export type RecordedTake={blob:Blob;buffer:AudioBuffer;name:string};
type Draft={blob:Blob;url:string;name:string;buffer:AudioBuffer|null};
export default function MicrophoneRecorder({disabled,hasNarration,lock,unlock,accept}:{
  disabled:boolean;hasNarration:boolean;lock:()=>boolean;unlock:()=>void;accept:(take:RecordedTake)=>void;
}){
  const [phase,setPhase]=useState<Phase>("idle"),[elapsed,setElapsed]=useState(0),[draft,setDraft]=useState<Draft|null>(null),[error,setError]=useState("");
  const capture=useRef<LocalMicrophoneCapture|null>(null),token=useRef(0),ownsLock=useRef(false);
  const unlockRef=useRef(unlock);unlockRef.current=unlock;
  function release(){if(ownsLock.current){ownsLock.current=false;unlockRef.current();}}
  useEffect(()=>()=>{token.current++;capture.current?.dispose();capture.current=null;if(ownsLock.current){ownsLock.current=false;unlockRef.current();}},[]);
  useEffect(()=>()=>{if(draft)URL.revokeObjectURL(draft.url);},[draft]);
  useEffect(()=>{
    if(phase==="idle")return;
    const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue="";};
    window.addEventListener("beforeunload",warn);
    return ()=>window.removeEventListener("beforeunload",warn);
  },[phase]);
  function reset(){
    token.current++;capture.current?.dispose();capture.current=null;
    setDraft(null);setPhase("idle");setElapsed(0);release();
  }
  function start(){
    if(disabled||phase!=="idle"||ownsLock.current)return;
    setError("");
    if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia||typeof MediaRecorder==="undefined"){
      setError("Snimanje zahteva HTTPS i pregledač sa podrškom za mikrofon. Koristi noviji Chrome, Edge ili Firefox.");return;
    }
    if(!lock())return;
    ownsLock.current=true;const id=++token.current;
    setElapsed(0);
    const valid=()=>id===token.current;
    const session=new LocalMicrophoneCapture({
      phase:p=>{if(valid())setPhase(p);},
      elapsed:seconds=>{if(valid())setElapsed(seconds);},
      error:message=>{if(valid()){setError(message);reset();}},
      complete:blob=>{if(valid())void prepare(blob,id);}
    });
    capture.current=session;void session.start();
  }
  async function prepare(blob:Blob,id:number){
    setPhase("finishing");
    const name="digital-soul-snimak-"+new Date().toISOString().replace(/[:.]/g,"-")+(audioExtension(blob.type)||".audio");
    let buffer:AudioBuffer|null=null,error="";
    try{
      if(blob.size>MAX_RECORDING_BYTES)throw new Error("Snimak prelazi 80 MB. Preuzmi ga i podeli na kraće delove.");
      buffer=await decodeAudio(await blob.arrayBuffer());
      if(!Number.isFinite(buffer.duration)||buffer.duration<=0||buffer.duration>MAX_RECORDING_SECONDS+2){buffer=null;throw new Error("Snimak mora trajati do 30 minuta. Preuzmi ga i podeli na kraće delove.");}
    }catch(e){error=e instanceof Error?e.message:"Pregledač ne može da obradi ovaj format. Preuzmi originalni snimak.";}
    if(id!==token.current)return;
    setDraft({blob,buffer,url:URL.createObjectURL(blob),name});
    if(buffer)setElapsed(buffer.duration);
    setError(error);setPhase("review");
  }
  function useTake(){
    if(!draft?.buffer)return;
    if(hasNarration&&!window.confirm("Zameni trenutnu naraciju ovim snimkom? Prethodni snimak ostaje u ranije sačuvanom projektu."))return;
    accept({blob:draft.blob,buffer:draft.buffer,name:draft.name});
    reset();
  }
  const active=phase==="recording"||phase==="paused";
  const message={idle:"Spreman za snimanje",requesting:"Čekam dozvolu za mikrofon",recording:"Snimanje je u toku",paused:"Snimanje je pauzirano",finishing:"Pripremam snimak",review:"Preslušaj snimak"}[phase];
  return <div className={s.inset+" "+s.recorder} id="microphone-recorder">
    <h3><Mic2 size={18}/> Snimi sopstveni glas</h3>
    <p>Čitaj tekst svojim glasom, do 30 minuta po snimku. Snimanje, preslušavanje i miks rade lokalno, bez AI kredita.</p>
    <div className={s.recordometer} data-phase={phase}>
      <span className={s.recordDot} aria-hidden="true"/><div><strong>{formatTime(elapsed)}</strong><span role="status">{message}</span></div>
    </div>
    <div className={s.row}>
      {phase==="idle"&&<button className={s.recordButton} disabled={disabled} onClick={start}><Mic2 size={18}/> Započni snimanje</button>}
      {phase==="requesting"&&<button onClick={reset}>Otkaži zahtev</button>}
      {phase==="finishing"&&<button onClick={()=>{if(window.confirm("Otkaži pripremu i odbaci snimak?"))reset();}}>Otkaži pripremu</button>}
      {phase==="recording"&&<button onClick={()=>capture.current?.pause()}><Pause size={16}/> Pauza</button>}
      {phase==="paused"&&<button onClick={()=>capture.current?.resume()}><Play size={16}/> Nastavi</button>}
      {active&&<button className={s.recordButton} onClick={()=>capture.current?.stop()}><Square size={15}/> Zaustavi snimanje</button>}
    </div>
    {active&&<p className={s.small}>Koristi slušalice i ne napuštaj stranicu tokom snimanja. Pauza ne ulazi u trajanje snimka.</p>}
    {error&&<p className={s.error} role="alert">{error}</p>}
    {phase==="review"&&draft&&<div className={s.track}>
      <p><Check size={15}/> {formatTime(elapsed)} · {Math.max(.1,draft.blob.size/1024/1024).toFixed(1)} MB</p>
      <audio src={draft.url} controls preload="metadata"/>
      <div className={s.row}>
        <button className={s.primary} disabled={!draft.buffer} onClick={useTake}><Check size={16}/> {hasNarration?"Zameni naraciju":"Koristi kao naraciju"}</button>
        <a href={draft.url} download={draft.name}><Download size={15}/> Preuzmi original</a>
        <button onClick={()=>{if(window.confirm("Odbaci ovaj snimak?"))reset();}}><Trash2 size={15}/> Odbaci</button>
      </div>
      <p className={s.small}>Tek nakon prihvatanja snimak ulazi u projekat. Sačuvaj projekat ili preuzmi snimak pre izlaska.</p>
    </div>}
  </div>;
}
