"use client";

import {useEffect,useRef,useState} from "react";
import {AudioLines,Check,Download,FileAudio,Music2,Pause,RotateCcw,SlidersHorizontal,Sparkles,Upload,AudioWaveform,Mic2} from "lucide-react";
import {DURATIONS,STYLES,MAX_SCRIPT,splitScript,suggestPauses,estimateSeconds,formatTime} from "@/lib/meditation/script";
import {AudioPart,DEFAULT_MIX,MixSettings,decodeAudio,renderMix,renderNarration,renderMusicBed,audioBufferToWav} from "@/lib/meditation/audio";
import {voiceBlockReason} from "@/lib/meditation/readiness";
import {VoiceControls,usePronunciationDictionary} from "@/components/voice-controls";
import {DEFAULT_VOICE,applyPronunciation,voiceCacheKey,type VoiceOptions} from "@/lib/voice/pronunciation";
import s from "./studio.module.css";

type Ready={script:boolean;voice:boolean;music:boolean};
type Track={url:string;name:string;buffer:AudioBuffer};
const sample="Pronađi položaj koji ti odgovara. Polako udahni i primeti kako se tvoje telo opušta.\n[PAUZA: 4s]\nSa svakim izdahom dozvoli sebi malo više prostora.\n[PAUZA: 5s]\nOstani u ovom trenutku, bez žurbe.";
const musicSample="Topla ambijentalna instrumentalna podloga, nežni klavirski tonovi, meki synth padovi, bez vokala, bez ritmičkih udara i naglih promena.";

function Range({label,value,min,max,step=1,suffix,onChange,disabled}:{label:string;value:number;min:number;max:number;step?:number;suffix:string;onChange:(v:number)=>void;disabled:boolean}){
  return <label className={s.range}><span>{label}<b>{value}{suffix}</b></span><input type="range" value={value} min={min} max={max} step={step} disabled={disabled} onChange={e=>onChange(Number(e.target.value))}/></label>;
}

export default function MeditationEditor({ready}:{ready:Ready}){
  const [topic,setTopic]=useState(""),[style,setStyle]=useState<string>(STYLES[0]),[suggestion,setSuggestion]=useState(""),[script,setScript]=useState(""),[pause,setPause]=useState(4);
  const [settings,setSettings]=useState<MixSettings>(DEFAULT_MIX),[code,setCode]=useState(""),[busy,setBusy]=useState(""),[status,setStatus]=useState(""),[error,setError]=useState("");
  const [musicPrompt,setMusicPrompt]=useState(musicSample),[musicDuration,setMusicDuration]=useState(60),[music,setMusic]=useState<Track|null>(null),[imported,setImported]=useState<Track|null>(null);
  const [extendedMusic,setExtendedMusic]=useState<{url:string;seconds:number}|null>(null);
  useEffect(()=>()=>{if(extendedMusic)URL.revokeObjectURL(extendedMusic.url);},[extendedMusic]);
  const [result,setResult]=useState<{url:string;seconds:number;rate:number}|null>(null),[revision,setRevision]=useState(0),[resultRevision,setResultRevision]=useState(-1);
  const [voiceProgress,setVoiceProgress]=useState(0);
  const [narration,setNarration]=useState<{url:string;seconds:number;revision:number}|null>(null);
  useEffect(()=>()=>{if(narration)URL.revokeObjectURL(narration.url);},[narration]);
  const locked=useRef(false),cancel=useRef(false),controller=useRef<AbortController|null>(null);
  const finalRef=useRef<HTMLTextAreaElement>(null),playerRef=useRef<HTMLAudioElement>(null);
  const speechCache=useRef(new Map<string,AudioBuffer>());
  const [voiceOptions,setVoiceOptions]=useState<VoiceOptions>(DEFAULT_VOICE);
  const dictionary=usePronunciationDictionary();
  const dictionaryVersion=JSON.stringify(dictionary.rules);
  useEffect(()=>{setSegmentPreview(null);setRevision(v=>v+1);},[dictionaryVersion]);
  const [overrides,setOverrides]=useState<Record<string,string>>({});
  const [segmentChoice,setSegmentChoice]=useState(0);
  const [perSentence,setPerSentence]=useState(false);
  const [segmentDraft,setSegmentDraft]=useState<{id:string;value:string}|null>(null);
  const [segmentPreview,setSegmentPreview]=useState<{url:string;key:string;label:string}|null>(null);
  useEffect(()=>()=>{if(segmentPreview)URL.revokeObjectURL(segmentPreview.url);},[segmentPreview]);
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
    const text=mode==="full"?topic.trim():script.trim();
    if(!ready.script||!canPay||!text||!begin("Pisanje meditacije"))return;
    try{const r=await api("/api/meditation",{action:"script",mode,text,style,duration:settings.duration});const data=await r.json();if(cancel.current)return;setSuggestion(data.script);setSuggestionFull(mode==="full");setStatus(mode==="full"?"Nova skripta je spremna. Pregledaj je pre prihvatanja.":"Predlog je spreman. Originalni tekst nije promenjen.");}
    catch(e){report(e);}finally{end();}
  }
  async function upload(file:File|undefined,kind:"music"|"voice"){
    if(!file||!begin("Učitavanje zvuka"))return;
    try{if(file.size>80*1024*1024)throw new Error("Izaberi audio fajl do 80 MB.");const buffer=await decodeAudio(await file.arrayBuffer());if(buffer.duration>2100)throw new Error("Audio fajl je duži od 35 minuta.");if(cancel.current)return;const track={url:URL.createObjectURL(file),name:file.name,buffer};if(kind==="music"){setMusic(track);setExtendedMusic(null);}else setImported(track);dirty();setStatus("Audio je učitan. Možeš da ga preslušaš i miksuješ.");}catch(e){report(e);}finally{end();}
  }
  async function generateMusic(){
    if(!ready.music||!canPay||!musicPrompt.trim()||!begin("Generisanje muzike"))return;
    try{const r=await api("/api/meditation",{action:"music",prompt:musicPrompt,seconds:musicDuration});const blob=await r.blob();const buffer=await decodeAudio(await blob.arrayBuffer());if(cancel.current)return;setMusic({url:URL.createObjectURL(blob),name:"digital-soul-ai-podloga.mp3",buffer});setExtendedMusic(null);dirty();setStatus("AI podloga je spremna za preslušavanje i miks.");}catch(e){report(e);}finally{end();}
  }
  async function extendMusic(){
    if(!music||settings.musicBedSeconds===0||!begin("Lokalno produžavanje muzike"))return;
    try{
      const output=await renderMusicBed(music.buffer,settings.musicBedSeconds);
      if(cancel.current)return;
      setExtendedMusic({url:URL.createObjectURL(output.blob),seconds:output.seconds});
      setStatus("Produžena podloga je spremna za preslušavanje i WAV preuzimanje. Nije poslat novi AI zahtev.");
    }catch(e){report(e);}finally{end();}
  }
  function insertPause(){
    const field=finalRef.current;if(!field)return;const tag=`\n[PAUZA: ${pause}s]\n`;const start=field.selectionStart,end=field.selectionEnd;
    updateScript(script.slice(0,start)+tag+script.slice(end));requestAnimationFrame(()=>{field.focus();field.setSelectionRange(start+tag.length,start+tag.length);});
  }
  let parts:ReturnType<typeof splitScript>=[],estimated=0,scriptError="";
  try{parts=splitScript(script,perSentence);estimated=estimateSeconds(script,settings.speed);}catch(e){scriptError=e instanceof Error?e.message:"Proveri skriptu.";}
  const speech=parts.filter(p=>p.type==="speech");
  const segments=speech.map((part,index)=>{
    const id=JSON.stringify([index,part.text]);
    const original=part.text;
    const spoken=overrides[id]??applyPronunciation(original,dictionary.rules);
    return {id,index,original,spoken,key:voiceCacheKey(index,original,spoken.trim(),voiceOptions)};
  });
  const selection=segments[Math.min(segmentChoice,Math.max(0,segments.length-1))];
  const draft=selection&&(segmentDraft?.id===selection.id?segmentDraft.value:selection.spoken);
  const draftValid=Boolean(draft?.trim())&&(draft?.length??0)<=1000;
  const invalid=segments.filter(p=>!p.spoken.trim()||p.spoken.length>1000);
  const missing=segments.filter(p=>!speechCache.current.has(p.key)).length;
  const voiceBlock=voiceBlockReason({imported:Boolean(imported),scriptError,speechCount:speech.length,invalidCount:invalid.length,missingCount:missing,voiceReady:ready.voice,hasCode:canPay});
  const voiceUsable=!voiceBlock;
  const scriptBlock=!ready.script?"AI pisanje još nije povezano: nedostaje OpenAI API ključ ili privatna konfiguracija. Možeš koristiti svoj tekst i generisati glas.":!canPay?"Unesi privatni pristupni kod na vrhu stranice.":!topic.trim()?"Upiši temu da bi AI napisao novu meditaciju.":"";
  const musicBlock=!ready.music?"AI muzika još nije podešena. Možeš učitati sopstvenu podlogu.":!canPay?"Unesi privatni pristupni kod na vrhu stranice.":!musicPrompt.trim()?"Opiši željenu podlogu.":"";
  const unsavedDraft=Boolean(selection&&segmentDraft?.id===selection.id&&draft!==selection.spoken);
  function changeVoiceOptions(next:VoiceOptions){setVoiceOptions(next);setSegmentPreview(null);dirty();}
  function selectSegment(index:number){setSegmentChoice(index);setSegmentDraft(null);setSegmentPreview(null);}
  function applySegmentCorrection(){
    if(!selection||!draftValid||draft===undefined)return;
    setOverrides(old=>({...old,[selection.id]:draft.trim()}));
    setSegmentDraft(null);setSegmentPreview(null);dirty();
    setStatus("Izgovor segmenta sačuvan. Originalna skripta ostaje ista.");
  }
  function resetSegmentCorrection(){
    if(!selection)return;
    setOverrides(old=>{const next={...old};delete next[selection.id];return next;});
    setSegmentDraft(null);setSegmentPreview(null);dirty();
  }
  function previewBuffer(buffer:AudioBuffer,key:string,label:string){
    const url=URL.createObjectURL(audioBufferToWav(buffer));
    setSegmentPreview({url,key,label});
  }
  function listenSegment(){
    if(!selection)return;
    const buffer=speechCache.current.get(selection.key);
    if(buffer)previewBuffer(buffer,selection.key,`Segment ${selection.index+1} · sačuvani glas`);
  }
  async function regenerateSegment(){
    if(!ready.voice||!canPay||!selection||!draftValid||draft===undefined||imported||!begin(`Generišem samo segment ${selection.index+1}`))return;
    const spoken=draft.trim();
    const key=voiceCacheKey(selection.index,selection.original,spoken,voiceOptions);
    try{
      const response=await api("/api/voice",{text:spoken,...voiceOptions});
      const buffer=await decodeAudio(await response.arrayBuffer());
      if(cancel.current)return;
      speechCache.current.set(key,buffer);
      // Store the override only after a successful request so failure never destroys the last good take.
      if(spoken!==selection.spoken.trim())setOverrides(old=>({...old,[selection.id]:spoken}));
      setSegmentDraft(null);
      previewBuffer(buffer,key,`Segment ${selection.index+1} · ${voiceOptions.model==="eleven_v4"?"Eleven v4":"Eleven v3"}`);
      dirty();
      setStatus("Samo odabrani segment je obnovljen. Preslušaj ga, pa napravi novi miks.");
    }catch(e){report(e);}finally{end();}
  }
  async function collectAudioParts():Promise<AudioPart[]>{
    if(imported)return [{type:"speech",buffer:imported.buffer}];
    const audioParts:AudioPart[]=[];
    let count=0;
    for(const part of parts){
      if(cancel.current)throw new Error("Radnja je zaustavljena.");
      if(part.type==="silence"){audioParts.push(part);continue;}
      const segment=segments[count];
      let buffer=speechCache.current.get(segment.key);
      if(!buffer){
        setBusy(`Glas: segment ${count+1} od ${speech.length}`);
        const r=await api("/api/voice",{text:segment.spoken.trim(),...voiceOptions});
        buffer=await decodeAudio(await r.arrayBuffer());
        if(cancel.current)throw new Error("Radnja je zaustavljena.");
        speechCache.current.set(segment.key,buffer);
      }
      audioParts.push({type:"speech",buffer});count++;setVoiceProgress(count);
    }
    return audioParts;
  }
  async function build(mode:"narration"|"mix"){
    if(!voiceUsable||(!imported&&unsavedDraft)||!begin(mode==="narration"?"Pripremam naraciju":"Priprema završnog miksa"))return;
    setVoiceProgress(0);
    try{
      const audioParts=await collectAudioParts();
      if(cancel.current)return;
      setBusy(mode==="narration"?"Spajam glas i pauze":"Miksujem glas, pauze i muziku");
      const output=mode==="narration"?await renderNarration(audioParts):await renderMix(audioParts,music?.buffer??null,settings);
      if(cancel.current)return;
      if(mode==="narration"){
        setNarration({url:URL.createObjectURL(output.blob),seconds:output.seconds,revision});
        setStatus("Naracija je spremna. Preslušaj je ili napravi miks bez ponovnog generisanja neizmenjenih segmenata.");
      }else{
        setResult({url:URL.createObjectURL(output.blob),seconds:output.seconds,rate:output.rate});setResultRevision(revision);
        setStatus("Meditacija je spremna za preslušavanje i WAV izvoz.");
      }
    }catch(e){report(e);}finally{end();}
  }
  function stop(){cancel.current=true;controller.current?.abort();playerRef.current?.pause();setStatus("Zaustavljanje u toku. Već poslati zahtevi mogu biti naplaćeni.");}
  const speakerReady=ready.voice?"Povezan ključ i profil":"Čeka aktivaciju";
  const [suggestionFull,setSuggestionFull]=useState(false);
  function ask(mode:"full"|"continue"|"finish"|"rewrite"){void write(mode);}
  const applySuggestion=(replace:boolean)=>{const next=replace?suggestion:[script.trim(),suggestion].filter(Boolean).join("\n\n");if(next.length>MAX_SCRIPT){setError("Predlog i skripta zajedno premašuju 24.000 znakova. Skrati ih pre spajanja.");return;}updateScript(next);setSuggestion("");setStatus("Predlog je dodat u finalnu skriptu.");};
  return <>
    <section className={s.access} id="studio-access">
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
        <div className={s.textTop}><label htmlFor="final-script">Tekst meditacije</label><button type="button" className={s.linkButton} disabled={disabled} onClick={()=>updateScript(sample)}>Ubaci primer</button></div>
        <textarea id="final-script" ref={finalRef} rows={10} value={script} maxLength={MAX_SCRIPT} disabled={disabled} onChange={e=>updateScript(e.target.value)} placeholder="Ovde napiši ili nalepi tekst. Upravo ovaj tekst će tvoj glas izgovoriti."/>
        <p className={s.small}>Za generisanje glasa dovoljan je ovaj tekst i privatni pristupni kod. AI pisanje nije obavezno.</p>
        <div className={s.quickActions}>
          <button className={s.primary} disabled={disabled||!voiceUsable||(!imported&&unsavedDraft)} onClick={()=>build("narration")}><AudioWaveform size={18}/>{imported||speech.length>0&&missing===0?"Pripremi naraciju":"Generiši naraciju"}</button>
          <a href="#voice-settings">Podesi glas i izgovor</a>
          {voiceBlock&&<p role="status" className={s.blockReason}>{voiceBlock}</p>}
          {!imported&&unsavedDraft&&<p className={s.blockReason}>Sačuvaj korekciju izgovora pre generisanja cele naracije.</p>}
          {!voiceBlock&&missing>0&&!imported&&<p className={s.small}>Potrebno: {missing} novih AI zahteva. Već sačuvani segmenti se koriste bez novih zahteva.</p>}
        </div>
        {narration&&<div className={s.track}><p><Check size={15}/> Naracija bez muzike i efekata · {formatTime(narration.seconds)}</p>{narration.revision!==revision&&<p>Prikazan je prethodni snimak. Generiši naraciju ponovo da uključiš izmene.</p>}<audio key={narration.url} src={narration.url} controls preload="metadata"/><div className={s.row}><a href={narration.url} download="digital-soul-naracija.wav"><Download size={15}/> Preuzmi naraciju WAV</a></div></div>}
        <details className={s.inset}>
          <summary className={s.detailsSummary}><Sparkles size={17}/> AI pisanje i dopuna meditacije {!ready.script&&<span className={s.unavailable}>Nije povezano</span>}</summary>
          <label>Tema meditacije<input value={topic} maxLength={1000} disabled={disabled} onChange={e=>setTopic(e.target.value)} placeholder="Npr. miran san, unutrašnja sigurnost"/></label>
          <div className={s.row}><button className={s.primary} disabled={disabled||!ready.script||!canPay||!topic.trim()} onClick={()=>ask("full")}><Sparkles size={17}/> AI napiši celu meditaciju</button><button disabled={disabled||!ready.script||!canPay||!script.trim()} onClick={()=>ask("continue")}>Nastavi meditaciju</button><button disabled={disabled||!ready.script||!canPay||!script.trim()} onClick={()=>ask("finish")}>Dovrši meditaciju</button></div>
          {scriptBlock&&<p className={s.blockReason}>{scriptBlock}</p>}
          {suggestion&&<div className={s.suggestion}><label>AI predlog<textarea rows={6} value={suggestion} maxLength={MAX_SCRIPT} disabled={disabled} onChange={e=>setSuggestion(e.target.value)}/></label><div className={s.row}><button disabled={disabled} onClick={()=>applySuggestion(suggestionFull)}>{suggestionFull?"Zameni tekst predlogom":"Dodaj nastavak"}</button><button disabled={disabled||!ready.script||!canPay} onClick={()=>ask(suggestionFull?"full":"rewrite")}>Prepravi predlog</button><button disabled={disabled} onClick={()=>setSuggestion("")}>Odbaci</button></div></div>}
        </details>
        <div className={s.meta}><span>{script.length.toLocaleString("sr-RS")} / 24.000 znakova</span><span>Procena glasa i pauza: {formatTime(estimated)}</span></div>
        {scriptError&&<p className={s.error}>{scriptError}</p>}
        <div className={s.inset}><h3><Pause size={17}/> Precizne pauze</h3><p>Oznake u skripti postaju stvarna tišina između generisanih delova, ne izgovaraju se.</p><div className={s.row}><select aria-label="Trajanje pauze" value={pause} disabled={disabled} onChange={e=>setPause(Number(e.target.value))}>{[1,2,3,4,5,10,15,30,60].map(v=><option key={v} value={v}>{v} s</option>)}</select><button disabled={disabled} onClick={insertPause}>Umetni pauzu</button><button disabled={disabled||!script.trim()} onClick={()=>updateScript(suggestPauses(script,pause))}>Predloži pauze</button></div></div>
        <div id="voice-settings" className={s.anchor}><VoiceControls options={voiceOptions} onOptions={changeVoiceOptions} dictionary={dictionary} disabled={disabled}/></div>
        <div className={s.inset}>
          <h3><Mic2 size={17}/> Ispravi izgovor segmenta</h3>
          <p>Izaberi deo skripte koji želiš da popraviš. Izmena utiče samo na odabrani zvučni segment; original ostaje nepromenjen.</p>
          <label className={s.check}><input type="checkbox" checked={perSentence} disabled={disabled||Boolean(imported)} onChange={e=>{setPerSentence(e.target.checked);selectSegment(0);dirty();}}/> Podeli glas po rečenicama</label>
          <p className={s.small}>Uključi pre prvog generisanja ako želiš da popravljaš pojedinačne rečenice. Promena podele posle generisanja može zahtevati nove AI zahteve.</p>
          {imported?<p>Ukloni uvezeni snimak da bi koristila AI korekcije.</p>:segments.length>0&&selection?<div className={s.segmentEditor}>
            <label>Segment za korekciju<select value={selection.index} disabled={disabled} onChange={e=>selectSegment(Number(e.target.value))}>{segments.map(seg=><option key={seg.id} value={seg.index}>{seg.index+1}. {seg.original.slice(0,65)}{seg.original.length>65?"…":""} {speechCache.current.has(seg.key)?"✓":""}</option>)}</select></label>
            <p className={s.originalSegment}><strong>Original</strong> {selection.original}</p>
            <label>Tekst za izgovor<textarea rows={4} value={draft??""} maxLength={1000} disabled={disabled} onChange={e=>setSegmentDraft({id:selection.id,value:e.target.value})}/></label>
            <p className={s.small}>Probaj drugačiji fonetski zapis problematične reči. Rečnik se primenjuje na delove bez ručne korekcije. Sačuvaj izmenu ili generiši ovaj segment pre prelaska na drugi segment ili miks.</p>
            <div className={s.row}>
              <button disabled={disabled||!draftValid||draft===selection.spoken} onClick={applySegmentCorrection}>Sačuvaj korekciju</button>
              <button disabled={disabled||!(selection.id in overrides)&&segmentDraft?.id!==selection.id} onClick={resetSegmentCorrection}>Vrati rečnik</button>
              <button disabled={disabled||!speechCache.current.has(selection.key)} onClick={listenSegment}>Preslušaj segment</button>
              <button className={s.primary} disabled={disabled||!draftValid||!ready.voice||!canPay} onClick={regenerateSegment}><Sparkles size={16}/> Generiši samo ovaj segment</button>
            </div>
            <p className={s.small}>Generisanje jednog segmenta koristi samo jedan novi AI zahtev. Novu verziju čujemo u okviru sledećeg miksa.</p>
            {segmentPreview&&segmentPreview.key===selection.key&&<div className={s.track}><p>{segmentPreview.label}</p><audio key={segmentPreview.url} src={segmentPreview.url} controls preload="metadata"/></div>}
          </div>:<p>Najpre unesi finalnu skriptu.</p>}
          {invalid.length>0&&<p role="alert" className={s.error}>Korekcije u segmentima {invalid.map(p=>p.index+1).join(", ")} moraju imati 1–1000 znakova.</p>}
        </div>
        <div className={s.inset}><h3><FileAudio size={17}/> Ili uvezi snimljenu naraciju</h3><p>Uvezeni glas koristi se umesto AI skripte. Pauze iz teksta ne menjaju već snimljen audio.</p><label className={s.upload}><Upload size={17}/> Izaberi audio<input type="file" accept="audio/*" disabled={disabled} onChange={e=>{void upload(e.target.files?.[0],"voice");e.target.value="";}}/></label>{imported&&<><p>{imported.name} · {formatTime(imported.buffer.duration)}</p><audio src={imported.url} controls preload="metadata"/><button disabled={disabled} onClick={()=>{setImported(null);dirty();}}>Ukloni snimak</button></>}</div>
      </section>
      <div className={s.right}>
        <section className={s.card}>
          <div className={s.cardHead}><span className={s.icon}><Music2 size={21}/></span><div><h2>Muzička podloga</h2><p>Instrumentalna AI muzika ili tvoj postojeći audio.</p></div></div>
          <label>Opis AI muzike<textarea rows={3} value={musicPrompt} maxLength={1200} disabled={disabled} onChange={e=>setMusicPrompt(e.target.value)}/></label>
          <label>Trajanje AI originala<select aria-label="Dužina AI originala" value={musicDuration} disabled={disabled} onChange={e=>setMusicDuration(Number(e.target.value))}><option value={30}>30 sekundi</option><option value={60}>1 minut</option><option value={120}>2 minuta</option></select></label><div className={s.row}><button className={s.primary} disabled={disabled||!ready.music||!canPay||!musicPrompt.trim()} onClick={generateMusic}><Sparkles size={16}/> Generiši AI muziku</button></div>{musicBlock&&<p className={s.blockReason}>{musicBlock}</p>}<p className={s.small}>AI generiše original od 30, 60 ili 120 sekundi. Ispod ga lokalno produži na 5 ili 10 minuta bez dodatnih AI kredita.</p>
          <label className={s.upload}><Upload size={17}/> Učitaj sopstvenu muziku<input type="file" accept="audio/*" disabled={disabled} onChange={e=>{void upload(e.target.files?.[0],"music");e.target.value="";}}/></label>
          {music&&<div className={s.track}><span>{music.name} · {formatTime(music.buffer.duration)}</span><audio src={music.url} controls preload="metadata"/><div className={s.row}><a href={music.url} download={music.name}><Download size={15}/> Preuzmi podlogu</a><button disabled={disabled} onClick={()=>{setMusic(null);setExtendedMusic(null);dirty();}}>Ukloni</button></div></div>}
          <div className={s.inset}>
            <h3><Music2 size={17}/> Trajanje i ponavljanje</h3>
            <label>Trajanje podloge<select value={settings.musicBedSeconds} disabled={disabled} onChange={e=>{mix("musicBedSeconds",Number(e.target.value) as 0|300|600);setExtendedMusic(null);}}><option value={0}>Originalno trajanje</option><option value={300}>5 minuta · lokalno</option><option value={600}>10 minuta · lokalno</option></select></label>
            <label className={s.check}><input type="checkbox" checked={settings.musicRepeat} disabled={disabled} onChange={e=>mix("musicRepeat",e.target.checked)}/> Ponavljaj podlogu do kraja meditacije</label>
            <p className={s.small}>{settings.musicRepeat?"Podloga se ponavlja blagim prelazima do stvarnog kraja meditacije, bez novog AI zahteva. Izabrano trajanje važi za poseban WAV izvoz.":settings.musicBedSeconds?"Podloga traje do "+settings.musicBedSeconds/60+" minuta ili do kraja kraćeg miksa. Ostatak meditacije ostaje bez muzike.":"Originalna muzika svira samo jednom i završava se postepeno."}</p>
            <button disabled={disabled||!music||settings.musicBedSeconds===0} onClick={extendMusic}><AudioWaveform size={16}/> Napravi podlogu bez AI kredita</button>
            {!music&&<p className={s.small}>Najpre generiši ili učitaj izvornu muziku.</p>}
            {extendedMusic&&<div className={s.track}><p><Check size={15}/> Lokalna podloga · {formatTime(extendedMusic.seconds)}</p><audio key={extendedMusic.url} src={extendedMusic.url} controls preload="metadata"/><div className={s.row}><a href={extendedMusic.url} download={`digital-soul-podloga-${Math.round(extendedMusic.seconds/60)}min.wav`}><Download size={15}/> Preuzmi produženu podlogu</a><button disabled={disabled} onClick={()=>setExtendedMusic(null)}>Ukloni produženi snimak</button></div></div>}
          </div>
          <div className={s.controls}><Range label="Jačina muzike" value={settings.musicLevel} min={0} max={60} suffix="%" onChange={v=>mix("musicLevel",v)} disabled={disabled}/><Range label="Postepeni ulaz" value={settings.fadeIn} min={0} max={20} suffix=" s" onChange={v=>mix("fadeIn",v)} disabled={disabled}/><Range label="Postepeni završetak" value={settings.fadeOut} min={0} max={30} suffix=" s" onChange={v=>mix("fadeOut",v)} disabled={disabled}/><label className={s.check}><input type="checkbox" checked={settings.duck} disabled={disabled} onChange={e=>mix("duck",e.target.checked)}/> Automatski stišaj muziku tokom govora</label></div>
        </section>
        <section className={s.card}>
          <div className={s.cardHead}><span className={s.icon}><SlidersHorizontal size={21}/></span><div><h2>Profesionalna obrada</h2><p>Podesi odnos glasa, prostora, muzike i tišine.</p></div></div>
          <button className={s.preset} disabled={disabled} onClick={()=>{setSettings(old=>({...DEFAULT_MIX,duration:old.duration,musicBedSeconds:old.musicBedSeconds,musicRepeat:old.musicRepeat,speed:.95,echo:0,reverb:12,musicLevel:10,fadeIn:5,fadeOut:9}));dirty();}}><RotateCcw size={15}/> Primeni miran produkcijski preset</button>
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
      <p className={s.small}>Miks ne skraćuje sadržaj ako je naracija duža od cilja. Kraći snimak se dopunjava muzikom ili tišinom. Već generisani segmenti ostaju u memoriji dok je stranica otvorena. Izmene efekata ne šalju nove AI zahteve; promene modela, stila ili izgovora mogu zahtevati novi glas za pogođene segmente.</p>
      <div className={s.row}>
        <button className={s.primary} disabled={disabled||!voiceUsable||(!imported&&unsavedDraft)} onClick={()=>build("mix")}><AudioWaveform size={18}/>{imported||speech.length>0&&missing===0?"Obradi i napravi miks":"Generiši glas i napravi miks"}</button>
        {disabled&&<button onClick={stop}>Zaustavi</button>}
        {result&&<a className={s.primary} href={result.url} download="digital-soul-meditacija.wav"><Download size={18}/> {resultRevision===revision?"Preuzmi WAV":"Preuzmi prethodni WAV"}</a>}
      </div>
      {voiceBlock&&<p role="status" className={s.blockReason}>{voiceBlock} <a className={s.backToText} href={!canPay&&speech.length>0&&ready.voice?"#studio-access":"#final-script"}>{!canPay&&speech.length>0&&ready.voice?"Idi na kod":"Idi na tekst"}</a></p>}{!imported&&unsavedDraft&&<p className={s.blockReason}>Sačuvaj korekciju izgovora pre miksa.</p>}
      <div aria-live="polite">{busy&&<p className={s.status}>{busy}… {voiceProgress>0&&!imported?`(${voiceProgress}/${speech.length})`:""}</p>}{error&&<p role="alert" className={s.error}>{error}</p>}{status&&<p className={s.status}>{status}</p>}</div>
      {result&&<div className={s.track}><p><Check size={15}/> {formatTime(result.seconds)} · WAV PCM 16-bit · {result.rate/1000} kHz stereo</p>{resultRevision!==revision&&<p className={s.status}>Podešavanja su izmenjena. Obradi ponovo da bi novi miks uključio promene.</p>}<audio ref={playerRef} key={result.url} src={result.url} controls preload="metadata"/></div>}
    </section>
  </>;
}
