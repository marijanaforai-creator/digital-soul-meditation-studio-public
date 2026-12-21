"use client";
import {useEffect,useRef,useState} from "react";
import {AudioWaveform,CloudRain,Download,Music2,TreePine,Waves,Save} from "lucide-react";
import {AMBIENT_MINUTES,AMBIENT_PRESETS,AMBIENT_PREVIEW_SECONDS,AMBIENT_LOOP_SECONDS,DEFAULT_AMBIENT,ambientFileBytes,validateAmbient,type AmbientSettings} from "@/lib/meditation/ambient";
import s from "./studio.module.css";
type Output={blob:Blob;url:string;name:string;seconds:number};
type Action="preview"|"export"|"use";
type WorkerResult={type:"progress";progress:number}|{type:"done";blob:Blob;seconds:number}|{type:"error";message:string};
const icons=[Music2,CloudRain,Waves,TreePine];
const layers=[{key:"tone",label:"Ambijentalni tonovi"},{key:"rain",label:"Kiša"},{key:"ocean",label:"Talasi okeana"},{key:"forest",label:"Šumski ambijent"}] as const;
export default function AmbientGenerator({disabled=false,onUse,useLabel="Koristi u meditaciji"}:{disabled?:boolean;onUse?:(blob:Blob,name:string,seconds:number)=>Promise<void>;useLabel?:string}){
  const [settings,setSettings]=useState<AmbientSettings>(DEFAULT_AMBIENT),[preset,setPreset]=useState<string>("mir"),[minutes,setMinutes]=useState<number>(5);
  const [busy,setBusy]=useState<Action|null>(null),[progress,setProgress]=useState(0),[error,setError]=useState(""),[status,setStatus]=useState("");
  const [preview,setPreview]=useState<Output|null>(null),[output,setOutput]=useState<Output|null>(null);
  const worker=useRef<Worker|null>(null),active=useRef(false),mounted=useRef(true);
  useEffect(()=>{mounted.current=true;return ()=>{mounted.current=false;worker.current?.terminate();worker.current=null;active.current=false;};},[]);
  useEffect(()=>()=>{if(preview)URL.revokeObjectURL(preview.url);},[preview]);
  useEffect(()=>()=>{if(output)URL.revokeObjectURL(output.url);},[output]);
  const locked=disabled||busy!==null;
  const valid=validateAmbient(settings,minutes*60);
  const currentName=preset==="custom"?"moj-ambijent":preset;
  function update(key:keyof AmbientSettings,value:number){
    setSettings(old=>({...old,[key]:value}));setPreset("custom");setStatus("");setError("");setPreview(null);setOutput(null);
  }
  function selectPreset(id:string){
    const item=AMBIENT_PRESETS.find(p=>p.id===id);if(!item)return;
    setSettings({...item.settings});setPreset(id);setStatus("");setError("");setPreview(null);setOutput(null);
  }
  function finish(){active.current=false;worker.current?.terminate();worker.current=null;if(mounted.current)setBusy(null);}
  function cancel(){finish();setStatus("Generisanje je zaustavljeno. Nije potrošen nijedan kredit.");}
  function render(action:Action){
    if(locked||active.current||!valid)return;
    const seconds=action==="preview"?AMBIENT_PREVIEW_SECONDS:action==="use"?AMBIENT_LOOP_SECONDS:minutes*60;
    setError("");setStatus("");setProgress(0);setBusy(action);active.current=true;
    if(action==="export")setOutput(null);if(action==="preview")setPreview(null);
    const name="digital-soul-"+currentName+"-"+(seconds>=60?seconds/60+"min":seconds+"s")+".wav";
    try{
      const w=new Worker(new URL("../../lib/meditation/ambient.worker.ts",import.meta.url),{type:"module"});
      worker.current=w;
      w.onmessage=async (event:MessageEvent<WorkerResult>)=>{
        if(worker.current!==w||!mounted.current)return;
        const result=event.data;
        if(result.type==="progress"){setProgress(result.progress);return;}
        w.terminate();worker.current=null;
        if(result.type==="error"){setError(result.message);finish();return;}
        try{
          if(result.blob.size!==ambientFileBytes(seconds)||result.seconds!==seconds)throw new Error("Audio nije u potpunosti generisan.");
          if(action==="use"&&onUse){await onUse(result.blob,name,seconds);if(mounted.current)setStatus("Podloga je pripremljena za meditaciju. Ponavljanje ne troši kredite.");}
          else{
            const file={blob:result.blob,url:URL.createObjectURL(result.blob),name,seconds};
            if(action==="preview")setPreview(file);else setOutput(file);
            setStatus(action==="preview"?"Kratak uzorak je spreman.":"Tvoj WAV fajl je spreman za preuzimanje.");
          }
        }catch(e){if(mounted.current)setError(e instanceof Error?e.message:"Podloga nije pripremljena.");}
        finally{finish();}
      };
      w.onerror=()=>{if(worker.current!==w)return;setError("Pregledač nije završio lokalno generisanje. Pokušaj kraće trajanje.");finish();};
      w.postMessage({settings,seconds});
    }catch(e){setError(e instanceof Error?e.message:"Lokalno generisanje nije dostupno.");finish();}
  }
  return <div className={s.ambientGenerator}>
    <div className={s.ambientPresets}>{AMBIENT_PRESETS.map((item,i)=>{const Icon=icons[i];return <button className={s.ambientTile} type="button" key={item.id} disabled={locked} aria-pressed={preset===item.id} onClick={()=>selectPreset(item.id)}><Icon size={21}/><strong>{item.name}</strong><small>{item.description}</small></button>;})}</div>
    <div className={s.ambientControls}>
      {layers.map(layer=><label className={s.range} key={layer.key}><span>{layer.label}<b>{settings[layer.key]}%</b></span><input type="range" min={0} max={100} value={settings[layer.key]} disabled={locked} onChange={e=>update(layer.key,Number(e.target.value))}/></label>)}
      <label className={s.range}><span>Osnovna frekvencija tona<b>{settings.frequency} Hz</b></span><input type="range" min={80} max={528} step={1} value={settings.frequency} disabled={locked} onChange={e=>update("frequency",Number(e.target.value))}/></label>
      <label className={s.range}><span>Ukupna jačina<b>{settings.volume}%</b></span><input type="range" min={0} max={100} value={settings.volume} disabled={locked} onChange={e=>update("volume",Number(e.target.value))}/></label>
    </div>
    <p className={s.small}>Zvučni slojevi su sintetizovani, nisu snimci prirode. Frekvencija menja visinu ambijentalnog tona. Preslušaj pri nižoj jačini.</p>
    <div className={s.row}><button disabled={locked||!valid} onClick={()=>render("preview")}><AudioWaveform size={16}/> Preslušaj uzorak · 15 s</button><button disabled={locked} onClick={()=>update("seed",crypto.getRandomValues(new Uint32Array(1))[0]%2147483647+1)}>Nova varijacija</button></div>
    {preview&&<div className={s.track}><p>Uzorak izabranog ambijenta</p><audio src={preview.url} controls preload="metadata"/></div>}
    <div className={s.inset}><h3><Download size={17}/> Izvoz cele podloge</h3>
      <label>Trajanje<select disabled={locked} value={minutes} onChange={e=>{setMinutes(Number(e.target.value));setOutput(null);setStatus("");}}>{AMBIENT_MINUTES.map(m=><option key={m} value={m}>{m} min</option>)}</select></label>
      <p className={s.small}>WAV · mono · 22,05 kHz · oko {Math.ceil(ambientFileBytes(minutes*60)/1000000)} MB. Duži izvoz može potrajati i zauzeti više memorije uređaja.</p>
      <button className={s.primary} disabled={locked||!valid} onClick={()=>render("export")}><Music2 size={16}/> Generiši {minutes} min · 0 AI kredita</button>
      {output&&<div className={s.track}><p>{output.name}</p><audio src={output.url} controls preload="metadata"/><div className={s.row}><a href={output.url} download={output.name}><Download size={16}/> Preuzmi WAV</a><button disabled={locked} onClick={()=>setOutput(null)}>Ukloni</button></div></div>}
    </div>
    {onUse&&<div className={s.inset}><h3><Save size={17}/> Podloga za Meditation Studio</h3><p>Kreiraj lagani original od jednog minuta koji studio ponavlja uz blage prelaze do kraja meditacije. Ne moraš učitavati veliki fajl.</p><button className={s.primary} disabled={locked||!valid} onClick={()=>render("use")}>{useLabel} · 0 kredita</button></div>}
    {!valid&&<p className={s.small}>Uključi bar jedan zvučni sloj i jačinu iznad nule.</p>}
    {busy&&<div className={s.ambientProgress}><span role="status">{worker.current?"Generisanje "+progress+"%":"Priprema podloge…"}</span><progress value={progress} max={100}/>{worker.current&&<button onClick={cancel}>Zaustavi</button>}</div>}
    {error&&<p className={s.error} role="alert">{error}</p>}{status&&<p className={s.status} role="status">{status}</p>}
  </div>;
}
