"use client";

import {useEffect,useRef,useState} from "react";
import {AudioLines,Check,Download,FileAudio,Music2,Pause,RotateCcw,SlidersHorizontal,Sparkles,Upload,AudioWaveform,Mic2} from "lucide-react";
import {DURATIONS,STYLES,MAX_SCRIPT,splitScript,suggestPauses,estimateSeconds,formatTime} from "@/lib/meditation/script";
import {AudioPart,DEFAULT_MIX,MixSettings,decodeAudio,renderMix} from "@/lib/meditation/audio";
import s from "./studio.module.css";

type Ready={script:boolean;voice:boolean;music:boolean};
type Track={url:string;name:string;buffer:AudioBuffer};
const sample="Pronađi položaj koji ti odgovara. Polako udahni i primeti kako se tvoje telo opušta.\n[PAUZA: 4s]\nSa svakim izdahom dozvoli sebi malo više prostora.\n[PAUZA: 5s]\nOstani u ovom trenutku, bez žurbe.";
const musicSample="Topla ambijentalna instrumentalna podloga, nežni klavirski tonovi, meki synth padovi, bez vokala, bez ritmičkih udara i naglih promena.";

function Range({label,value,min,max,step=1,suffix,onChange,disabled}:{label:string;value:number;min:number;max:number;step?:number;suffix:string;onChange:(v:number)=>void;disabled:boolean}){
  return <label className={s.range}><span>{label}<b>{value}{suffix}</b></span><input type="range" value={value} min={min} max={max} step={step} disabled={disabled} onChange={e=>onChange(Number(e.target.value))}/></label>;
}

export default function MeditationEditor({ready}:{ready:Ready}){
  const [topic,setTopic]=useState(""),[style,setStyle]=useState<string>(STYLES[0]),[source,setSource]=useState(""),[suggestion,setSuggestion]=useState(""),[script,setScript]=useState(""),[pause,setPause]=useState(4);
  const [settings,setSettings]=useState<MixSettings>(DEFAULT_MIX),[code,setCode]=useState(""),[busy,setBusy]=useState(""),[status,setStatus]=useState(""),[error,setError]=useState("");
  const [musicPrompt,setMusicPrompt]=useState(musicSample),[musicDuration,setMusicDuration]=useState(60),[music,setMusic]=useState<Track|null>(null),[imported,setImported]=useState<Track|null>(null);
  const [result,setResult]=useState<{url:string;seconds:number;rate:number}|null>(null),[revision,setRevision]=useState(0),[resultRevision,setResultRevision]=useState(-1);
  const [voiceProgress,setVoiceProgress]=useState(0);
  const locked=useRef(false),cancel=useRef(false),controller=useRef<AbortController|null>(null);
  const finalRef=useRef<HTMLTextAreaElement>(null),playerRef=useRef<HTMLAudioElement>(null);
  const speechCache=useRef(new Map<string,AudioBuffer>());
  const disabled=Boolean(busy),canPay=code.length>=24&&code.length<=256;
  useEffect(()=>()=>{if(music)URL.revokeObjectURL(music.url);},[music]);
  useEffect(()=>()=>{if(imported)URL.revokeObjectURL(imported.url);},[imported]);
  useEffect(()=>()=>{if(result)URL.revokeObjectURL(result.url);},[result]);
  useEffect(()=>()=>controller.current?.abort(),[]);
  const dirty=()=>setRevision(v=>v+1);
  function updateScript(value:string){setScript(value);dirty();setVoiceProgress(0);}
  function mix<K extends keyof MixSettings>(key:K,value:MixSettings[K]){setSettings(old=>({...old,[key]:value}));dirty();}
  function begin(name:string){if(locked.current)return false;locked.current=true;cancel.current=false;controller.current=new AbortController();setBusy(name);setError("");setStatus("");return true;}
  function end(){locked.current=false;controller.current=null;setBusy("");}
  async function api(path:string,body:object){
    if(cancel.current)throw new Error("Radnja je zaustavljena.");
    const r=await fetch(path,{method:"POST",headers:{"Content-Type":"application/json","x-studio-access":code},body:JSON.stringify(body),cache:"no-store",signal:controller.current?.signal});
    if(!r.ok){const data=await r.json().catch(()=>null);throw new Error(typeof data?.error==="string"?data.error:"Servis nije završio zahtev. Proveri stanje pre ponavljanja.");}
    return r;
  }
  function report(e:unknown){setError(cancel.current?"Radnja je zaustavljena. Već poslati API zahtevi mogu biti naplaćeni.":e instanceof Error?e.message:"Radnja nije završena.");}
  async function write(mode:"full"|"continue"|"finish"|"rewrite"){
    const text=mode==="full"?topic.trim():script.trim()||source.trim();
    if(!ready.script||!canPay||!text||!begin("Pisanje meditacije"))return;
    try{const r=await api("/api/meditation",{action:"script",mode,text,style,duration:settings.duration});const data=await r.json();if(cancel.current)return;setSuggestion(data.script);setSuggestionFull(mode==="full");setStatus(mode==="full"?"Nova skripta je spremna. Pregledaj je pre prihvatanja.":"Predlog je spreman. Originalni tekst nije promenjen.");}
    catch(e){report(e);}finally{end();}
  }
  async function upload(file:File|undefined,kind:"music"|"voice"){
    if(!file||!begin("Učitavanje zvuka"))return;
    try{if(file.size>80*1024*1024)throw new Error("Izaberi audio fajl do 80 MB.");const buffer=await decodeAudio(await file.arrayBuffer());if(buffer.duration>2100)throw new Error("Audio fajl je duži od 35 minuta.");if(cancel.current)return;const track={url:URL.createObjectURL(file),name:file.name,buffer};if(kind==="music")setMusic(track);else setImported(track);dirty();setStatus("Audio je učitan. Možeš da ga preslušaš i miksuješ.");}catch(e){report(e);}finally{end();}
  }
  async function generateMusic(){
    if(!ready.music||!canPay||!musicPrompt.trim()||!begin("Generisanje muzike"))return;
    try{const r=await api("/api/meditation",{action:"music",prompt:musicPrompt,seconds:musicDuration});const blob=await r.blob();const buffer=await decodeAudio(await blob.arrayBuffer());if(cancel.current)return;setMusic({url:URL.createObjectURL(blob),name:"digital-soul-ai-podloga.mp3",buffer});dirty();setStatus("AI podloga je spremna za preslušavanje i miks.");}catch(e){report(e);}finally{end();}
  }
  function insertPause(){
    const field=finalRef.current;if(!field)return;const tag=`\n[PAUZA: ${pause}s]\n`;const start=field.selectionStart,end=field.selectionEnd;
    updateScript(script.slice(0,start)+tag+script.slice(end));requestAnimationFrame(()=>{field.focus();field.setSelectionRange(start+tag.length,start+tag.length);});
  }
  let parts:ReturnType<typeof splitScript>=[],estimated=0,scriptError="";
  try{parts=splitScript(script);estimated=estimateSeconds(script,settings.speed);}catch(e){scriptError=e instanceof Error?e.message:"Proveri skriptu.";}
  const speech=parts.filter(p=>p.type==="speech");
  const missing=speech.filter(p=>p.type==="speech"&&!speechCache.current.has(p.text)).length;
  const voiceUsable=Boolean(imported)||(!scriptError&&speech.length>0&&(missing===0||(ready.voice&&canPay)));
  async function build(){
    if(!voiceUsable||!begin("Priprema završnog miksa"))return;
    try{
      const audioParts:AudioPart[]=[];
      if(imported){audioParts.push({type:"speech",buffer:imported.buffer});}
      else{
        let count=0;
        for(const part of parts){
          if(cancel.current)throw new Error("Radnja je zaustavljena.");
          if(part.type==="silence"){audioParts.push(part);continue;}
          let buffer=speechCache.current.get(part.text);
          if(!buffer){setBusy(`Glas: segment ${count+1} od ${speech.length}`);const r=await api("/api/voice",{text:part.text});buffer=await decodeAudio(await r.arrayBuffer());speechCache.current.set(part.text,buffer);}
          audioParts.push({type:"speech",buffer});count++;setVoiceProgress(count);
        }
      }
      if(cancel.current)return;
      setBusy("Miksujem glas, pauze i muziku");
      const output=await renderMix(audioParts,music?.buffer??null,settings);
      if(cancel.current)return;
      setResult({url:URL.createObjectURL(output.blob),seconds:output.seconds,rate:output.rate});setResultRevision(revision);setStatus("Meditacija je spremna za preslušavanje i WAV izvoz.");
    }catch(e){report(e);}finally{end();}
  }
  function stop(){cancel.current=true;controller.current?.abort();playerRef.current?.pause();setStatus("Zaustavljanje u toku. Već poslati zahtevi mogu biti naplaćeni.");}
  const speakerReady=ready.voice?"Povezan ključ i profil":"Čeka aktivaciju";
  const [suggestionFull,setSuggestionFull]=useState(false);
  function ask(mode:"full"|"continue"|"finish"|"rewrite"){void write(mode);}
  const applySuggestion=(replace:boolean)=>{const next=replace?suggestion:[script.trim()||source.trim(),suggestion].filter(Boolean).join("\n\n");if(next.length>MAX_SCRIPT){setError("Predlog i skripta zajedno premašuju 24.000 znakova. Skrati ih pre spajanja.");return;}updateScript(next);setSuggestion("");setStatus("Predlog je dodat u finalnu skriptu.");};
  return <>
    <section className={s.access}>
      <div><strong><Mic2 size={18}/> Marijanin glas</strong><small>{speakerReady} · privatni ElevenLabs profil</small></div>
      <div><label htmlFor="access">Privatni pristupni kod</label><input id="access" type="password" autoComplete="off" placeholder="Kod studija (ne API ključ)" value={code} minLength={24} maxLength={256} disabled={disabled} onChange={e=>setCode(e.target.value)}/></div>
      <div className={s.services}><span>AI pisanje: {ready.script?"podešeno":"nije podešeno"}</span><span>AI glas: {ready.voice?"podešeno":"nije podešeno"}</span><span>AI muzika: {ready.music?"ključ podešen":"nije podešeno"}</span></div>
    </section>
    <p className={s.small}>AI zahtevi troše kredite na odgovarajućem servisu. Učitavanje sopstvenog zvuka, obrada efekata i WAV izvoz rade lokalno bez API ključa. Projekat se za sada ne čuva u oblaku.</p>
    <div className={s.activity} aria-live="polite">{busy&&<span>{busy}…</span>}{!busy&&error&&<span role="alert" className={s.activityError}>{error}</span>}{!busy&&!error&&status&&<span>{status}</span>}{busy&&<button onClick={stop}>Zaustavi</button>}</div>
    <div className={s.grid}>
      <section className={s.card}>
        <div className={s.cardHead}><span className={s.icon}><Sparkles size={21}/></span><div><h2>Tekst i naracija</h2><p>Napiši ili generiši meditaciju i odobri finalnu skriptu.</p></div></div>
        <div className={s.formGrid}><label>Stil<select value={style} disabled={disabled} onChange={e=>setStyle(e.target.value)}>{STYLES.map(v=><option key={v}>{v}</option>)}</select></label><label>Ciljano trajanje<select value={settings.duration} disabled={disabled} onChange={e=>mix("duration",Number(e.target.value))}>{DURATIONS.map(v=><option key={v} value={v}>{v} min</option>)}</select></label></div>
        <label>Tema meditacije<input value={topic} maxLength={1000} disabled={disabled} onChange={e=>setTopic(e.target.value)} placeholder="Npr. miran san, unutrašnja sigurnost"/></label>
        <button className={s.primary} disabled={disabled||!ready.script||!canPay||!topic.trim()} onClick={()=>ask("full")}><Sparkles size={17}/> Generiši celu meditaciju</button>
        <label>Moj početni tekst<textarea rows={4} value={source} maxLength={MAX_SCRIPT} disabled={disabled} placeholder="Upiši početak ili nalepi tekst..." onChange={e=>setSource(e.target.value)}/></label>
        <div className={s.row}><button disabled={disabled||!source.trim()} onClick={()=>updateScript(source)}>Prebaci u finalnu skriptu</button><button disabled={disabled||!ready.script||!canPay||!(source.trim()||script.trim())} onClick={()=>ask("continue")}>Nastavi meditaciju</button><button disabled={disabled||!ready.script||!canPay||!(source.trim()||script.trim())} onClick={()=>ask("finish")}>Dovrši meditaciju</button></div>
        {suggestion&&<div className={s.suggestion}><label>AI predlog<textarea rows={6} value={suggestion} maxLength={MAX_SCRIPT} disabled={disabled} onChange={e=>setSuggestion(e.target.value)}/></label><div className={s.row}><button disabled={disabled} onClick={()=>applySuggestion(suggestionFull)}>{suggestionFull?"Prihvati novu skriptu":"Dodaj nastavak"}</button><button disabled={disabled||!ready.script||!canPay} onClick={()=>ask(suggestionFull?"full":"rewrite")}>Prepravi predlog</button><button disabled={disabled} onClick={()=>setSuggestion("")}>Odbaci</button></div></div>}
        <div className={s.textTop}><label htmlFor="final-script">Finalna skripta</label><button className={s.linkButton} disabled={disabled} onClick={()=>updateScript(sample)}>Ubaci primer</button></div>
        <textarea id="final-script" ref={finalRef} rows={11} value={script} maxLength={MAX_SCRIPT} disabled={disabled} onChange={e=>updateScript(e.target.value)} placeholder="Ovde pripremaš tekst koji će tvoj glas govoriti."/>
        <div className={s.meta}><span>{script.length.toLocaleString("sr-RS")} / 24.000 znakova</span><span>Procena glasa i pauza: {formatTime(estimated)}</span></div>
        {scriptError&&<p className={s.error}>{scriptError}</p>}
        <div className={s.inset}><h3><Pause size={17}/> Precizne pauze</h3><p>Oznake u skripti postaju stvarna tišina između generisanih delova, ne izgovaraju se.</p><div className={s.row}><select aria-label="Trajanje pauze" value={pause} disabled={disabled} onChange={e=>setPause(Number(e.target.value))}>{[1,2,3,4,5,10,15,30,60].map(v=><option key={v} value={v}>{v} s</option>)}</select><button disabled={disabled} onClick={insertPause}>Umetni pauzu</button><button disabled={disabled||!script.trim()} onClick={()=>updateScript(suggestPauses(script,pause))}>Predloži pauze</button></div></div>
        <div className={s.inset}><h3><FileAudio size={17}/> Ili uvezi snimljenu naraciju</h3><p>Uvezeni glas koristi se umesto AI skripte. Pauze iz teksta ne menjaju već snimljen audio.</p><label className={s.upload}><Upload size={17}/> Izaberi audio<input type="file" accept="audio/*" disabled={disabled} onChange={e=>{void upload(e.target.files?.[0],"voice");e.target.value="";}}/></label>{imported&&<><p>{imported.name} · {formatTime(imported.buffer.duration)}</p><audio src={imported.url} controls preload="metadata"/><button disabled={disabled} onClick={()=>{setImported(null);dirty();}}>Ukloni snimak</button></>}</div>
      </section>
      <div className={s.right}>
        <section className={s.card}>
          <div className={s.cardHead}><span className={s.icon}><Music2 size={21}/></span><div><h2>Muzička podloga</h2><p>Instrumentalna AI muzika ili tvoj postojeći audio.</p></div></div>
          <label>Opis AI muzike<textarea rows={3} value={musicPrompt} maxLength={1200} disabled={disabled} onChange={e=>setMusicPrompt(e.target.value)}/></label>
          <div className={s.row}><select aria-label="Dužina AI podloge" value={musicDuration} disabled={disabled} onChange={e=>setMusicDuration(Number(e.target.value))}><option value={30}>30 sekundi</option><option value={60}>1 minut</option><option value={120}>2 minuta</option></select><button className={s.primary} disabled={disabled||!ready.music||!canPay||!musicPrompt.trim()} onClick={generateMusic}><Sparkles size={16}/> Generiši AI muziku</button></div><p className={s.small}>Podloga se ponavlja do kraja meditacije. U ovoj testnoj verziji AI podloga je ograničena na 2 minuta po zahtevu.</p>
          <label className={s.upload}><Upload size={17}/> Učitaj sopstvenu muziku<input type="file" accept="audio/*" disabled={disabled} onChange={e=>{void upload(e.target.files?.[0],"music");e.target.value="";}}/></label>
          {music&&<div className={s.track}><span>{music.name} · {formatTime(music.buffer.duration)}</span><audio src={music.url} controls preload="metadata"/><div className={s.row}><a href={music.url} download={music.name}><Download size={15}/> Preuzmi podlogu</a><button disabled={disabled} onClick={()=>{setMusic(null);dirty();}}>Ukloni</button></div></div>}
          <div className={s.controls}><Range label="Jačina muzike" value={settings.musicLevel} min={0} max={60} suffix="%" onChange={v=>mix("musicLevel",v)} disabled={disabled}/><Range label="Postepeni ulaz" value={settings.fadeIn} min={0} max={20} suffix=" s" onChange={v=>mix("fadeIn",v)} disabled={disabled}/><Range label="Postepeni završetak" value={settings.fadeOut} min={0} max={30} suffix=" s" onChange={v=>mix("fadeOut",v)} disabled={disabled}/><label className={s.check}><input type="checkbox" checked={settings.duck} disabled={disabled} onChange={e=>mix("duck",e.target.checked)}/> Automatski stišaj muziku tokom govora</label></div>
        </section>
        <section className={s.card}>
          <div className={s.cardHead}><span className={s.icon}><SlidersHorizontal size={21}/></span><div><h2>Profesionalna obrada</h2><p>Podesi odnos glasa, prostora, muzike i tišine.</p></div></div>
          <button className={s.preset} disabled={disabled} onClick={()=>{setSettings(old=>({...DEFAULT_MIX,duration:old.duration,speed:.95,echo:0,reverb:12,musicLevel:10,fadeIn:5,fadeOut:9}));dirty();}}><RotateCcw size={15}/> Primeni miran produkcijski preset</button>
          <Range label="Brzina glasa" value={settings.speed} min={.8} max={1.15} step={.05} suffix="×" onChange={v=>mix("speed",v)} disabled={disabled}/><p className={s.small}>Brzina obrade utiče i na visinu tona.</p>
          <Range label="Jačina glasa" value={settings.voiceLevel} min={40} max={120} suffix="%" onChange={v=>mix("voiceLevel",v)} disabled={disabled}/>
          <Range label="Reverb · prostorni efekat" value={settings.reverb} min={0} max={40} suffix="%" onChange={v=>mix("reverb",v)} disabled={disabled}/>
          <Range label="Echo · odjek / smanjenje" value={settings.echo} min={-100} max={35} suffix="%" onChange={v=>mix("echo",v)} disabled={disabled}/>
          <p className={s.small}>Negativna vrednost smanjuje dodate efekte, ne uklanja odjek iz originalnog snimka.</p>
          <Range label="Dužina prostora" value={settings.decay} min={.5} max={4} step={.1} suffix=" s" onChange={v=>mix("decay",v)} disabled={disabled}/>
          <div className={s.formGrid}><Range label="Uvod bez glasa" value={settings.intro} min={0} max={30} suffix=" s" onChange={v=>mix("intro",v)} disabled={disabled}/><Range label="Završetak bez glasa" value={settings.outro} min={0} max={60} suffix=" s" onChange={v=>mix("outro",v)} disabled={disabled}/></div>
        </section>
      </div>
    </div>
    <section className={s.output}>
      <div className={s.cardHead}><span className={s.icon}><AudioLines size={24}/></span><div><h2>Finalna meditacija</h2><p>{imported?"Uvezeni glas":`${speech.length} govornih segmenata · ${missing} novih AI zahteva`} · cilj najmanje {settings.duration} min</p></div></div>
      <p className={s.small}>Miks ne skraćuje sadržaj ako je naracija duža od cilja. Kraći snimak se dopunjava muzikom ili tišinom. Već generisani segmenti ostaju u memoriji dok je stranica otvorena, pa ih ne plaćaš ponovo kada promeniš efekte.</p>
      <div className={s.row}>
        <button className={s.primary} disabled={disabled||!voiceUsable} onClick={build}><AudioWaveform size={18}/>{imported||missing===0?"Obradi i napravi miks":"Generiši glas i obradi"}</button>
        {disabled&&<button onClick={stop}>Zaustavi</button>}
        {result&&<a className={s.primary} href={result.url} download="digital-soul-meditacija.wav"><Download size={18}/> {resultRevision===revision?"Preuzmi WAV":"Preuzmi prethodni WAV"}</a>}
      </div>
      <div aria-live="polite">{busy&&<p className={s.status}>{busy}… {voiceProgress>0&&!imported?`(${voiceProgress}/${speech.length})`:""}</p>}{error&&<p role="alert" className={s.error}>{error}</p>}{status&&<p className={s.status}>{status}</p>}</div>
      {result&&<div className={s.track}><p><Check size={15}/> {formatTime(result.seconds)} · WAV PCM 16-bit · {result.rate/1000} kHz stereo</p>{resultRevision!==revision&&<p className={s.status}>Podešavanja su izmenjena. Obradi ponovo da bi novi miks uključio promene.</p>}<audio ref={playerRef} key={result.url} src={result.url} controls preload="metadata"/></div>}
    </section>
  </>;
}
