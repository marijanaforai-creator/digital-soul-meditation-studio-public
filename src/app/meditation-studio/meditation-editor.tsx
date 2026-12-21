"use client";

import {useEffect,useRef,useState} from "react";
import {PILOT_SCRIPT_COST,PILOT_TOPIC_LIMIT,PILOT_VOICE_COST,PILOT_VOICE_LIMIT,PILOT_VOICES,PILOT_MUSIC_DURATIONS,PILOT_MUSIC_LIMIT,pilotMusicCost,stripPilotPauses,type PilotVoiceId} from "@/lib/membership/pilot-core";
import {AudioLines,Check,Download,FileAudio,Music2,Pause,SlidersHorizontal,Sparkles,Upload,AudioWaveform,Mic2,FolderOpen,Save,LibraryBig,Plus,Trash2} from "lucide-react";
import {DURATIONS,STYLES,MAX_SCRIPT,splitScript,suggestPauses,estimateSeconds,formatTime,editPause} from "@/lib/meditation/script";
import {AudioPart,DEFAULT_MIX,MixSettings,decodeAudio,renderMix,renderNarration,renderMusicBed,audioBufferToWav,planMixTimeline,applyProductionPreset,type TimelinePart,type ProductionPreset} from "@/lib/meditation/audio";
import {voiceBlockReason} from "@/lib/meditation/readiness";
import {VoiceControls,usePronunciationDictionary} from "@/components/voice-controls";
import {DEFAULT_VOICE,applyPronunciation,voiceCacheKey,type VoiceOptions} from "@/lib/voice/pronunciation";
import {saveProject,getProject,listProjects,saveAsset,getAsset,listAssets,deleteRecord,storageError,type ProjectSnapshot,type SavedTrack,type AssetKind,type AssetInfo,type ProjectInfo} from "@/lib/meditation/storage";
import s from "./studio.module.css";
import Timeline from "./timeline";
import ProductionPresets from "./production-presets";
import AmbientGenerator from "./ambient-generator";
import MicrophoneRecorder,{type RecordedTake} from "./microphone-recorder";
import {audioExtension} from "@/lib/meditation/recorder";

type Ready={script:boolean;voice:boolean;music:boolean};
type Track={url:string;name:string;buffer:AudioBuffer;blob:Blob};
const sample="Pronađi položaj koji ti odgovara. Polako udahni i primeti kako se tvoje telo opušta.\n[PAUZA: 4s]\nSa svakim izdahom dozvoli sebi malo više prostora.\n[PAUZA: 5s]\nOstani u ovom trenutku, bez žurbe.";
const musicSample="Topla ambijentalna instrumentalna podloga, nežni klavirski tonovi, meki synth padovi, bez vokala, bez ritmičkih udara i naglih promena.";

function Range({label,value,min,max,step=1,suffix,onChange,disabled}:{label:string;value:number;min:number;max:number;step?:number;suffix:string;onChange:(v:number)=>void;disabled:boolean}){
  return <label className={s.range}><span>{label}<b>{value}{suffix}</b></span><input type="range" value={value} min={min} max={max} step={step} disabled={disabled} onChange={e=>onChange(Number(e.target.value))}/></label>;
}

export default function MeditationEditor({ready,owner,customer=false,pilot=null,onRecordingLockChange}:{ready:Ready;owner:string;customer?:boolean;pilot?:{credits:number|null;script:boolean;voice:boolean;music:boolean}|null;onRecordingLockChange?:(active:boolean)=>void}){
  const [pilotBalance,setPilotBalance]=useState<number|null>(pilot?.credits??null);
  const [pilotVoice,setPilotVoice]=useState<PilotVoiceId>("talia"),[pilotVoiceText,setPilotVoiceText]=useState(""),[pilotVoicePreview,setPilotVoicePreview]=useState<Track|null>(null);
  useEffect(()=>()=>{if(pilotVoicePreview)URL.revokeObjectURL(pilotVoicePreview.url);},[pilotVoicePreview]);
  const [topic,setTopic]=useState(""),[style,setStyle]=useState<string>(STYLES[0]),[suggestion,setSuggestion]=useState(""),[script,setScript]=useState(""),[pause,setPause]=useState(4);
  const [settings,setSettings]=useState<MixSettings>(DEFAULT_MIX),[code,setCode]=useState(""),[busy,setBusy]=useState(""),[status,setStatus]=useState(""),[error,setError]=useState("");
  const [musicPrompt,setMusicPrompt]=useState(musicSample),[musicDuration,setMusicDuration]=useState(customer?30:60),[music,setMusic]=useState<Track|null>(null),[imported,setImported]=useState<Track|null>(null);
  const [extendedMusic,setExtendedMusic]=useState<{url:string;seconds:number;blob:Blob}|null>(null);
  useEffect(()=>()=>{if(extendedMusic)URL.revokeObjectURL(extendedMusic.url);},[extendedMusic]);
  const [result,setResult]=useState<{url:string;seconds:number;rate:number;blob:Blob}|null>(null),[revision,setRevision]=useState(0),[resultRevision,setResultRevision]=useState(-1);
  const [voiceProgress,setVoiceProgress]=useState(0);
  const [narration,setNarration]=useState<{url:string;seconds:number;revision:number;blob:Blob}|null>(null);
  useEffect(()=>()=>{if(narration)URL.revokeObjectURL(narration.url);},[narration]);
  const locked=useRef(false),cancel=useRef(false),controller=useRef<AbortController|null>(null);
  const finalRef=useRef<HTMLTextAreaElement>(null),playerRef=useRef<HTMLAudioElement>(null);
  const speechCache=useRef(new Map<string,AudioBuffer>());
  const speechBlobs=useRef(new Map<string,Blob>());
  const [projectName,setProjectName]=useState(""),[activeProject,setActiveProject]=useState<{id:string;version:string}|null>(null);
  const [projects,setProjects]=useState<ProjectInfo[]>([]),[assets,setAssets]=useState<AssetInfo[]>([]),[storageNotice,setStorageNotice]=useState(""),[storageReady,setStorageReady]=useState(false);
  const [libraryPreview,setLibraryPreview]=useState<{id:string;url:string;name:string}|null>(null);
  const [assetName,setAssetName]=useState(""),[assetSource,setAssetSource]=useState<"music"|"extended"|"imported"|"narration"|"result">("music");
  useEffect(()=>()=>{if(libraryPreview)URL.revokeObjectURL(libraryPreview.url);},[libraryPreview]);
  useEffect(()=>{
    let live=true;
    Promise.all([listProjects(owner),listAssets(owner)]).then(([p,a])=>{if(live){setProjects(p);setAssets(a);setStorageReady(true);}}).catch(e=>{if(live)setStorageNotice(storageError(e));});
    return ()=>{live=false;};
  },[owner]);
  const [voiceOptions,setVoiceOptions]=useState<VoiceOptions>(DEFAULT_VOICE);
  const dictionary=usePronunciationDictionary(customer?owner:undefined);
  const dictionaryVersion=JSON.stringify(dictionary.rules);
  useEffect(()=>{setSegmentPreview(null);setRevision(v=>v+1);},[dictionaryVersion]);
  const [overrides,setOverrides]=useState<Record<string,string>>({});
  const [segmentChoice,setSegmentChoice]=useState(0);
  const [perSentence,setPerSentence]=useState(false);
  const [segmentDraft,setSegmentDraft]=useState<{id:string;value:string}|null>(null);
  const [segmentPreview,setSegmentPreview]=useState<{url:string;key:string;label:string}|null>(null);
  useEffect(()=>()=>{if(segmentPreview)URL.revokeObjectURL(segmentPreview.url);},[segmentPreview]);
  const recordingLock=useRef(false),[recordingActive,setRecordingActive]=useState(false);
  const disabled=Boolean(busy)||recordingActive,canPay=!customer&&code.length>=24&&code.length<=256;
  useEffect(()=>()=>{if(music)URL.revokeObjectURL(music.url);},[music]);
  useEffect(()=>()=>{if(imported)URL.revokeObjectURL(imported.url);},[imported]);
  useEffect(()=>()=>{if(result)URL.revokeObjectURL(result.url);},[result]);
  useEffect(()=>()=>controller.current?.abort(),[]);
  const dirty=()=>setRevision(v=>v+1);
  function updateScript(value:string){setScript(value);dirty();setVoiceProgress(0);}
  function mix<K extends keyof MixSettings>(key:K,value:MixSettings[K]){setSettings(old=>({...old,[key]:value}));dirty();}
  function applyPreset(preset:ProductionPreset,includeTiming:boolean,name:string){
    const next=applyProductionPreset(settings,preset,includeTiming);
    if(next.settings.musicBedSeconds!==settings.musicBedSeconds)setExtendedMusic(null);
    if(JSON.stringify(next.settings)!==JSON.stringify(settings)){setSettings(next.settings);dirty();}
    setPause(next.defaultPause);setError("");
    setStatus("Primenjen šablon: "+name+". Postojeći tekst i zvuk su zadržani; nije poslat AI zahtev.");
  }
  function begin(name:string){if(locked.current||recordingLock.current)return false;locked.current=true;cancel.current=false;controller.current=new AbortController();setBusy(name);setError("");setStatus("");return true;}
  function end(){locked.current=false;controller.current=null;setBusy("");}
  async function api(path:string,body:object){
    if(customer)throw new Error("AI generisanje za korisnike još nije aktivirano.");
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
  async function writePilot(){
    if(!customer||!pilot?.script||pilotBalance===null||pilotBalance<PILOT_SCRIPT_COST||!topic.trim()||topic.length>PILOT_TOPIC_LIMIT||!begin("AI test · pisanje meditacije"))return;
    try{
      const response=await fetch("/api/customer-script",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({requestId:crypto.randomUUID(),topic:topic.trim(),style}),cache:"no-store",signal:controller.current?.signal});
      const data=await response.json();
      setPilotBalance(typeof data.balance==="number"?data.balance:null);
      if(!response.ok)throw new Error(typeof data.error==="string"?data.error:"Proveri istoriju kredita pre novog pokušaja.");
      if(typeof data.script!=="string"||!data.script.trim())throw new Error("Nema teksta. Proveri istoriju kredita.");
      if(cancel.current)return;
      setSuggestion(data.script);setSuggestionFull(true);setStatus("Predlog je spreman. Pregledaj ga i dodaj u svoju skriptu.");
    }catch(e){setPilotBalance(null);report(e);}finally{end();}
  }
  async function generateCustomerVoice(){
    if(!customer||!pilot?.voice||pilotBalance===null||pilotBalance<PILOT_VOICE_COST||!stripPilotPauses(pilotVoiceText)||pilotVoiceText.length>PILOT_VOICE_LIMIT||!begin("AI test · generisanje glasa"))return;
    try{
      const response=await fetch("/api/customer-voice",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({requestId:crypto.randomUUID(),text:pilotVoiceText,voice:pilotVoice}),cache:"no-store",signal:controller.current?.signal});
      if(!response.ok){const data=await response.json().catch(()=>null);throw new Error(typeof data?.error==="string"?data.error:"Proveri istoriju kredita pre novog pokušaja.");}
      const balanceHeader=response.headers.get("X-Studio-Balance"),balance=Number(balanceHeader);
      if(balanceHeader===null||!Number.isSafeInteger(balance)||balance<0)throw new Error("Novo stanje kredita nije potvrđeno. Proveri istoriju.");
      setPilotBalance(balance);
      const blob=await response.blob();
      const buffer=await decodeAudio(await blob.arrayBuffer());
      if(cancel.current)return;
      setPilotVoicePreview({url:URL.createObjectURL(blob),name:"digital-soul-ai-"+pilotVoice+".mp3",buffer,blob});
      setStatus("AI glas je spreman. Preslušaj ga i izaberi Koristi kao naraciju za miks.");
    }catch(e){setPilotBalance(null);report(e);}finally{end();}
  }
  function useCustomerVoice(){
    if(disabled||!pilotVoicePreview)return;
    if(imported&&!window.confirm("Zameni postojeću naraciju ovim AI glasom?"))return;
    setImported({...pilotVoicePreview,url:URL.createObjectURL(pilotVoicePreview.blob)});dirty();
    setError("");setStatus("AI naracija je spremna za miks. Sačuvaj projekat ili zvuk u biblioteci.");
  }
  function copyPilotVoiceText(){
    const text=stripPilotPauses(script);
    if(!text||text.length>PILOT_VOICE_LIMIT){setError("Izaberi kraći deo skripte do 1000 znakova i nalepi ga u polje AI glasa.");return;}
    setPilotVoiceText(text);setError("");
  }
  function lockRecording(){if(locked.current||recordingLock.current)return false;recordingLock.current=true;setRecordingActive(true);onRecordingLockChange?.(true);setError("");setStatus("");playerRef.current?.pause();return true;}
  function unlockRecording(){recordingLock.current=false;setRecordingActive(false);onRecordingLockChange?.(false);}
  function acceptRecording(take:RecordedTake){setImported({...take,url:URL.createObjectURL(take.blob)});dirty();setStatus("Tvoj snimak je spreman za miks bez AI kredita. Sačuvaj projekat da ga zadržiš.");}
  async function upload(file:File|undefined,kind:"music"|"voice"){
    if(!file||!begin("Učitavanje zvuka"))return;
    try{if(file.size>80*1024*1024)throw new Error("Izaberi audio fajl do 80 MB.");const buffer=await decodeAudio(await file.arrayBuffer());if(buffer.duration>2100)throw new Error("Audio fajl je duži od 35 minuta.");if(cancel.current)return;const track={url:URL.createObjectURL(file),name:file.name,buffer,blob:file};if(kind==="music"){setMusic(track);setExtendedMusic(null);}else setImported(track);dirty();setStatus("Audio je učitan. Možeš da ga preslušaš i miksuješ.");}catch(e){report(e);}finally{end();}
  }
  async function acceptAmbient(blob:Blob,name:string,seconds:number){
    if(music&&!window.confirm("Zameni postojeću podlogu novim lokalnim ambijentom?"))throw new Error("Postojeća podloga je zadržana.");
    if(!begin("Lokalna podloga · priprema miksa"))throw new Error("Sačekaj da se završi trenutna radnja.");
    try{
      const buffer=await decodeAudio(await blob.arrayBuffer());
      if(cancel.current)throw new Error("Priprema je zaustavljena.");
      if(Math.abs(buffer.duration-seconds)>0.1)throw new Error("Podloga nije u potpunosti učitana.");
      setMusic({url:URL.createObjectURL(blob),name,buffer,blob});setExtendedMusic(null);
      setSettings(old=>({...old,musicRepeat:true}));dirty();setStatus("Lokalna podloga je spremna i ponavljaće se do kraja meditacije. Bez AI kredita.");
    }finally{end();}
  }
  async function generateCustomerMusic(){
    const cost=pilotMusicCost(musicDuration);
    if(!customer||!pilot?.music||pilotBalance===null||cost===null||pilotBalance<cost||!musicPrompt.trim()||musicPrompt.length>PILOT_MUSIC_LIMIT||disabled)return;
    if(music&&!window.confirm("Nova AI podloga troši "+cost+" testnih kredita i zameniće trenutnu muziku ako generisanje uspe. Nastavi?"))return;
    if(!begin("AI test · generisanje muzike"))return;
    try{
      const response=await fetch("/api/customer-music",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({requestId:crypto.randomUUID(),prompt:musicPrompt,seconds:musicDuration}),cache:"no-store",signal:controller.current?.signal});
      if(!response.ok){const data=await response.json().catch(()=>null);throw new Error(typeof data?.error==="string"?data.error:"Proveri istoriju kredita pre novog pokušaja.");}
      const balanceHeader=response.headers.get("X-Studio-Balance"),balance=Number(balanceHeader);
      if(balanceHeader===null||!Number.isSafeInteger(balance)||balance<0)throw new Error("Novo stanje kredita nije potvrđeno. Proveri istoriju.");
      setPilotBalance(balance);
      const blob=await response.blob();
      const buffer=await decodeAudio(await blob.arrayBuffer());
      if(cancel.current)return;
      setMusic({url:URL.createObjectURL(blob),name:"digital-soul-ai-podloga.mp3",buffer,blob});setExtendedMusic(null);dirty();
      setStatus("AI podloga je spremna za preslušavanje i miks. Produži je lokalno na 5 ili 10 minuta bez novih kredita.");
    }catch(e){setPilotBalance(null);report(e);}finally{end();}
  }
  async function generateMusic(){
    if(!ready.music||!canPay||!musicPrompt.trim()||!begin("Generisanje muzike"))return;
    try{const r=await api("/api/meditation",{action:"music",prompt:musicPrompt,seconds:musicDuration});const blob=await r.blob();const buffer=await decodeAudio(await blob.arrayBuffer());if(cancel.current)return;setMusic({url:URL.createObjectURL(blob),name:"digital-soul-ai-podloga.mp3",buffer,blob});setExtendedMusic(null);dirty();setStatus("AI podloga je spremna za preslušavanje i miks.");}catch(e){report(e);}finally{end();}
  }
  async function extendMusic(){
    if(!music||settings.musicBedSeconds===0||!begin("Lokalno produžavanje muzike"))return;
    try{
      const output=await renderMusicBed(music.buffer,settings.musicBedSeconds);
      if(cancel.current)return;
      setExtendedMusic({url:URL.createObjectURL(output.blob),seconds:output.seconds,blob:output.blob});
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
  const voiceBlock=customer&&!imported?"Snimi ili učitaj svoju naraciju za obradu.":voiceBlockReason({imported:Boolean(imported),scriptError,speechCount:speech.length,invalidCount:invalid.length,missingCount:missing,voiceReady:ready.voice,hasCode:canPay});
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
      const blob=await response.blob();
      const buffer=await decodeAudio(await blob.arrayBuffer());
      if(cancel.current)return;
      speechCache.current.set(key,buffer);speechBlobs.current.set(key,blob);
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
    if(customer)throw new Error("Najpre snimi ili učitaj naraciju.");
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
        const blob=await r.blob();
        buffer=await decodeAudio(await blob.arrayBuffer());
        if(cancel.current)throw new Error("Radnja je zaustavljena.");
        speechCache.current.set(segment.key,buffer);speechBlobs.current.set(segment.key,blob);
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
        setNarration({url:URL.createObjectURL(output.blob),seconds:output.seconds,revision,blob:output.blob});
        setStatus("Naracija je spremna. Preslušaj je ili napravi miks bez ponovnog generisanja neizmenjenih segmenata.");
      }else{
        setResult({url:URL.createObjectURL(output.blob),seconds:output.seconds,rate:output.rate,blob:output.blob});setResultRevision(revision);
        setStatus("Meditacija je spremna za preslušavanje i WAV izvoz.");
      }
    }catch(e){report(e);}finally{end();}
  }
  function stop(){if(busy.startsWith("Lokalno čuvanje"))return;cancel.current=true;controller.current?.abort();playerRef.current?.pause();setStatus("Zaustavljanje u toku. Već poslati zahtevi mogu biti naplaćeni.");}
  const speakerReady=ready.voice?"Povezan ključ i profil":"Čeka aktivaciju";
  const [suggestionFull,setSuggestionFull]=useState(false);
  function ask(mode:"full"|"continue"|"finish"|"rewrite"){void write(mode);}
  const applySuggestion=(replace:boolean)=>{const next=replace?suggestion:[script.trim(),suggestion].filter(Boolean).join("\n\n");if(next.length>MAX_SCRIPT){setError("Predlog i skripta zajedno premašuju 24.000 znakova. Skrati ih pre spajanja.");return;}updateScript(next);setSuggestion("");setStatus("Predlog je dodat u finalnu skriptu.");};
  function storedTrack(track:Track|null):SavedTrack|null{return track?{name:track.name,blob:track.blob,seconds:track.buffer.duration}:null;}
  async function refreshStorage(){
    const [p,a]=await Promise.all([listProjects(owner),listAssets(owner)]);setProjects(p);setAssets(a);setStorageReady(true);
  }
  function snapshot():ProjectSnapshot{
    return {topic,style,suggestion,suggestionFull,script,pause,settings,musicPrompt,musicDuration,voiceOptions,overrides,
      resolved:Object.fromEntries(segments.map(seg=>[seg.id,seg.spoken])),perSentence,
      music:storedTrack(music),imported:storedTrack(imported),
      extended:extendedMusic?{name:"Produžena podloga.wav",blob:extendedMusic.blob,seconds:extendedMusic.seconds}:null,
      narration:narration?{name:"Naracija.wav",blob:narration.blob,seconds:narration.seconds,current:narration.revision===revision}:null,
      result:result?{name:"Finalna meditacija.wav",blob:result.blob,seconds:result.seconds,rate:result.rate,current:resultRevision===revision}:null,
      speech:segments.flatMap(seg=>{const blob=speechBlobs.current.get(seg.key);return blob?[{key:seg.key,blob}]:[];})};
  }
  async function storeProject(copy=false){
    if(!projectName.trim()||unsavedDraft||!begin("Lokalno čuvanje projekta"))return;
    try{
      const id=copy||!activeProject?crypto.randomUUID():activeProject.id;
      const version=crypto.randomUUID();
      const name=projectName.trim();
      await saveProject(owner,{id,version,name,updatedAt:Date.now(),snapshot:snapshot()},copy?null:activeProject?.version??null);
      setActiveProject({id,version});setProjectName(name);setStorageNotice("Projekat je sačuvan zajedno sa dosadašnjim zvukom. Nisu potrošeni AI krediti.");
      await refreshStorage();
    }catch(e){setStorageNotice(storageError(e));}finally{end();}
  }
  async function decodedTrack(track:SavedTrack|null){
    if(!track)return null;
    const buffer=await decodeAudio(await track.blob.arrayBuffer());
    return {name:track.name,blob:track.blob,buffer};
  }
  async function openProject(id:string){
    if(!window.confirm("Otvori sačuvani projekat? Trenutne nesačuvane izmene neće biti prenete.")||!begin("Lokalno čuvanje · otvaranje projekta"))return;
    try{
      const project=await getProject(owner,id);if(!project)throw new Error("Projekat nije pronađen.");
      const p=project.snapshot;
      const musicDecoded=await decodedTrack(p.music),voiceDecoded=await decodedTrack(p.imported);
      const buffers=new Map<string,AudioBuffer>(),blobs=new Map<string,Blob>();
      for(const segment of p.speech){buffers.set(segment.key,await decodeAudio(await segment.blob.arrayBuffer()));blobs.set(segment.key,segment.blob);}
      // Restore the exact saved pronunciation if the shared dictionary was edited in the meantime.
      const restoredOverrides={...p.overrides};
      for(const [id,spoken] of Object.entries(p.resolved)){
        const original=JSON.parse(id)[1] as string;
        if(!(id in restoredOverrides)&&applyPronunciation(original,dictionary.rules)!==spoken)restoredOverrides[id]=spoken;
      }
      const makeTrack=(t:Awaited<ReturnType<typeof decodedTrack>>)=>t?{...t,url:URL.createObjectURL(t.blob)}:null;
      const nextRevision=revision+1;
      setTopic(p.topic);setStyle(p.style);setSuggestion(p.suggestion);setSuggestionFull(p.suggestionFull);setScript(p.script);setPause(p.pause);
      setSettings({...DEFAULT_MIX,...p.settings});setMusicPrompt(p.musicPrompt);setMusicDuration(p.musicDuration);setVoiceOptions(p.voiceOptions);
      setOverrides(restoredOverrides);setPerSentence(p.perSentence);selectSegment(0);setVoiceProgress(0);
      speechCache.current=buffers;speechBlobs.current=blobs;
      setMusic(makeTrack(musicDecoded));setImported(makeTrack(voiceDecoded));setPilotVoicePreview(null);setPilotVoiceText("");
      setExtendedMusic(p.extended?{...p.extended,url:URL.createObjectURL(p.extended.blob)}:null);
      setNarration(p.narration?{...p.narration,url:URL.createObjectURL(p.narration.blob),revision:p.narration.current?nextRevision:-1}:null);
      setResult(p.result?{...p.result,url:URL.createObjectURL(p.result.blob)}:null);
      setRevision(nextRevision);setResultRevision(p.result?.current?nextRevision:-1);
      setActiveProject({id:project.id,version:project.version});setProjectName(project.name);
      setStorageNotice("Projekat je otvoren, uključujući "+buffers.size+" sačuvanih glasovnih segmenata.");
    }catch(e){setStorageNotice(storageError(e));}finally{end();}
  }
  function newProject(){
    if(disabled||!window.confirm("Započni novi projekat? Pre toga sačuvaj sve što želiš da zadržiš."))return;
    setActiveProject(null);setProjectName("");setTopic("");setStyle(STYLES[0]);setSuggestion("");setSuggestionFull(false);setScript("");setPause(4);
    setSettings({...DEFAULT_MIX});setMusicPrompt(musicSample);setMusicDuration(customer?30:60);setVoiceOptions(DEFAULT_VOICE);
    setOverrides({});setPerSentence(false);selectSegment(0);setVoiceProgress(0);speechCache.current.clear();speechBlobs.current.clear();
    setMusic(null);setImported(null);setPilotVoicePreview(null);setPilotVoiceText("");setExtendedMusic(null);setNarration(null);setResult(null);setResultRevision(-1);dirty();setStatus("");setError("");setStorageNotice("Novi projekat je spreman.");
  }
  async function removeSaved(store:"projects"|"assets",id:string,name:string){
    if(!window.confirm('Obriši "'+name+'"? Ova radnja ne može da se poništi.')||!begin("Lokalno čuvanje · brisanje"))return;
    try{await deleteRecord(owner,store,id);if(store==="projects"&&activeProject?.id===id)setActiveProject(null);
      if(store==="assets"&&libraryPreview?.id===id)setLibraryPreview(null);
      await refreshStorage();setStorageNotice("Stavka je obrisana.");}
    catch(e){setStorageNotice(storageError(e));}finally{end();}
  }
  const assetChoices:{id:typeof assetSource;label:string;kind:AssetKind;track:SavedTrack|null}[]=[
    {id:"music",label:"Originalna podloga",kind:"music",track:storedTrack(music)},
    {id:"extended",label:"Produžena podloga",kind:"music",track:extendedMusic?{...extendedMusic,name:"Produžena podloga.wav"}:null},
    {id:"imported",label:"Snimljena / uvezena naracija",kind:"voice",track:storedTrack(imported)},
    {id:"narration",label:"Gotova naracija",kind:"voice",track:narration?{...narration,name:"Naracija.wav"}:null},
    {id:"result",label:"Finalni miks",kind:"mix",track:result?{...result,name:"Finalna meditacija.wav"}:null}
  ];
  const selectedAsset=assetChoices.find(a=>a.id===assetSource);
  async function storeAsset(){
    if(!selectedAsset?.track||!assetName.trim()||!begin("Lokalno čuvanje audio fajla"))return;
    try{const t=selectedAsset.track;await saveAsset(owner,{name:assetName.trim(),blob:t.blob,seconds:t.seconds,kind:selectedAsset.kind,id:crypto.randomUUID(),createdAt:Date.now()});
      setAssetName("");await refreshStorage();setStorageNotice("Audio je dodat u biblioteku bez novog AI zahteva.");}
    catch(e){setStorageNotice(storageError(e));}finally{end();}
  }
  async function useAsset(id:string,action:"preview"|"music"|"voice"){
    if(action==="music"&&music&&!window.confirm("Zameni trenutnu muzičku podlogu?"))return;
    if(action==="voice"&&!window.confirm("Koristi ovu naraciju umesto trenutnog glasa iz skripte?"))return;
    if(!begin("Lokalno čuvanje · učitavanje zvuka"))return;
    try{const asset=await getAsset(owner,id);if(!asset)throw new Error("Audio nije pronađen.");
      if(action==="preview")setLibraryPreview({id,url:URL.createObjectURL(asset.blob),name:asset.name+(asset.name.toLowerCase().endsWith(audioExtension(asset.blob.type))?"":audioExtension(asset.blob.type))});
      else{const buffer=await decodeAudio(await asset.blob.arrayBuffer());if(buffer.duration>2100)throw new Error("Audio je duži od 35 minuta.");
        const track={name:asset.name,buffer,blob:asset.blob,url:URL.createObjectURL(asset.blob)};
        if(action==="music"){setMusic(track);setExtendedMusic(null);}else{setImported(track);}
        dirty();setStorageNotice("Audio je učitan iz biblioteke, bez AI zahteva.");
      }
    }catch(e){setStorageNotice(storageError(e));}finally{end();}
  }
  const timelineVoices=imported?[{label:imported.name,buffer:imported.buffer}]:customer?[]:segments.map(seg=>({label:seg.original,buffer:speechCache.current.get(seg.key)}));
  let voiceIndex=0;
  const timelineParts:TimelinePart[]=imported?[{kind:"speech",seconds:imported.buffer.duration}]:customer?[]:parts.map(p=>{
    if(p.type==="silence")return {kind:"pause",seconds:p.seconds};
    const segment=segments[voiceIndex++],buffer=speechCache.current.get(segment.key);
    return {kind:"speech",seconds:buffer?.duration??Math.max(.5,segment.spoken.trim().split(/\s+/).filter(Boolean).length*60/105),estimated:!buffer};
  });
  const timeline=planMixTimeline(timelineParts,settings,music?.buffer.duration??0);
  const sizeLabel=(bytes:number)=>(bytes/1024/1024).toLocaleString("sr-RS",{maximumFractionDigits:1})+" MB";
  return <>
    <section className={s.card+" "+s.storage} id="my-projects">
      <div className={s.cardHead}><span className={s.icon}><FolderOpen size={21}/></span><div><h2>Moji projekti</h2><p>Sačuvaj tekst, podešavanja, postojeću muziku, glasovne segmente i gotove snimke.</p></div></div>
      <div className={s.storageBar}><label>Naziv projekta<input value={projectName} maxLength={100} disabled={disabled} onChange={e=>setProjectName(e.target.value)} placeholder="Npr. Meditacija za miran san"/></label><div className={s.row}><button className={s.primary} disabled={disabled||!storageReady||!projectName.trim()||unsavedDraft} onClick={()=>storeProject()}><Save size={16}/> {activeProject?"Sačuvaj izmene":"Sačuvaj projekat"}</button><button disabled={disabled||!storageReady||!activeProject||!projectName.trim()||unsavedDraft} onClick={()=>storeProject(true)}>Sačuvaj kao kopiju</button><button disabled={disabled} onClick={newProject}><Plus size={16}/> Novi projekat</button></div></div>
      {unsavedDraft&&<p className={s.small}>Najpre sačuvaj korekciju izgovora.</p>}
      <p className={s.small}>Sačuvano lokalno na ovom uređaju i adresi studija, ne u oblaku. Pre osvežavanja ili zatvaranja klikni Sačuvaj. Brisanje podataka pregledača može obrisati projekte; preuzmi važne audio fajlove kao rezervu. {!customer&&"Pristupni kod se ne čuva."}</p>
      <details className={s.inset}><summary className={s.detailsSummary}>Sačuvani projekti ({projects.length})</summary>
        {projects.length===0?<p>Nema sačuvanih projekata.</p>:<div className={s.savedList}>{projects.map(p=><div className={s.savedItem} key={p.id}><div><strong>{p.name}{activeProject?.id===p.id?" · otvoren":""}</strong><small>{new Date(p.updatedAt).toLocaleString("sr-RS")} · {formatTime(p.seconds)} · {sizeLabel(p.bytes)}</small></div><div className={s.row}><button disabled={disabled||!dictionary.loaded} onClick={()=>openProject(p.id)}>Otvori</button><button aria-label={"Obriši projekat "+p.name} disabled={disabled} onClick={()=>removeSaved("projects",p.id,p.name)}><Trash2 size={15}/></button></div></div>)}</div>}
      </details>
      <details className={s.inset} id="audio-library"><summary className={s.detailsSummary}><LibraryBig size={17}/> Moja audio biblioteka ({assets.length})</summary>
        <p>Sačuvaj postojeći zvuk za sledeću meditaciju. Ponovno korišćenje ne troši AI kredite.</p>
        <div className={s.storageBar}><label>Audio iz trenutnog projekta<select value={assetSource} disabled={disabled} onChange={e=>setAssetSource(e.target.value as typeof assetSource)}>{assetChoices.map(a=><option key={a.id} value={a.id}>{a.label}{a.track?" · "+formatTime(a.track.seconds):" · nema snimka"}</option>)}</select></label><label>Naziv u biblioteci<input value={assetName} maxLength={100} disabled={disabled} onChange={e=>setAssetName(e.target.value)} placeholder="Npr. Nežni klavir"/></label><button className={s.primary} disabled={disabled||!storageReady||!assetName.trim()||!selectedAsset?.track} onClick={storeAsset}><Save size={15}/> Dodaj u biblioteku</button></div>
        {assets.length===0?<p>Nema sačuvanog zvuka.</p>:<div className={s.savedList}>{assets.map(a=><div className={s.savedItem} key={a.id}><div><strong>{a.name}</strong><small>{a.kind==="music"?"Muzika":a.kind==="voice"?"Naracija":"Završni miks"} · {formatTime(a.seconds)} · {sizeLabel(a.bytes)}</small></div><div className={s.row}><button disabled={disabled} onClick={()=>useAsset(a.id,"preview")}>Preslušaj / preuzmi</button>{a.kind!=="mix"&&<button disabled={disabled} onClick={()=>useAsset(a.id,a.kind==="music"?"music":"voice")}>{a.kind==="music"?"Koristi kao podlogu":"Koristi kao naraciju"}</button>}<button aria-label={"Obriši audio "+a.name} disabled={disabled} onClick={()=>removeSaved("assets",a.id,a.name)}><Trash2 size={15}/></button></div></div>)}</div>}
        {libraryPreview&&<div className={s.track}><strong>{libraryPreview.name}</strong><audio key={libraryPreview.url} src={libraryPreview.url} controls preload="metadata"/><div className={s.row}><a href={libraryPreview.url} download={libraryPreview.name}><Download size={15}/> Preuzmi audio</a><button disabled={disabled} onClick={()=>setLibraryPreview(null)}>Zatvori</button></div></div>}
      </details>
      {storageNotice&&<p className={s.status} role="status">{storageNotice}</p>}
    </section>
    {!customer&&<section className={s.access} id="studio-access">
      <div><strong><Mic2 size={18}/> Marijanin glas</strong><small>{speakerReady} · privatni ElevenLabs profil</small></div>
      <div><label htmlFor="access">Privatni pristupni kod</label><input id="access" type="password" autoComplete="off" placeholder="Kod studija (ne API ključ)" value={code} minLength={24} maxLength={256} disabled={disabled} onChange={e=>setCode(e.target.value)}/></div>
      <div className={s.services}><span>AI pisanje: {ready.script?"podešeno":"nije podešeno"}</span><span>AI glas: {ready.voice?"podešeno":"nije podešeno"}</span><span>AI muzika: {ready.music?"ključ podešen":"nije podešeno"}</span></div>
    </section>}
    <p className={s.small}>{customer?"Besplatna beta: snimanje, sopstveni audio, efekti i WAV izvoz ne troše AI kredite. AI generisanje nije javno dostupno.":"AI zahtevi troše kredite na odgovarajućem servisu. Snimanje mikrofonom, učitavanje sopstvenog zvuka, obrada efekata i WAV izvoz rade lokalno bez API ključa. Projekat možeš sačuvati lokalno u odeljku Moji projekti."}</p>
    <div className={s.activity} aria-live="polite">{busy&&<span>{busy}…</span>}{!busy&&error&&<span role="alert" className={s.activityError}>{error}</span>}{!busy&&!error&&status&&<span>{status}</span>}{busy&&!busy.startsWith("Lokalno čuvanje")&&<button onClick={stop}>Zaustavi</button>}</div>
    <ProductionPresets owner={owner} settings={settings} pause={pause} disabled={disabled} apply={applyPreset}/>
    <div className={s.grid}>
      <section className={s.card}>
        <div className={s.cardHead}><span className={s.icon}><Sparkles size={21}/></span><div><h2>Tekst i naracija</h2><p>{customer?"Napiši tekst i snimi svoju naraciju.":"Napiši ili generiši meditaciju i odobri finalnu skriptu."}</p></div></div>
        <div className={s.formGrid}><label>Stil<select value={style} disabled={disabled} onChange={e=>setStyle(e.target.value)}>{STYLES.map(v=><option key={v}>{v}</option>)}</select></label><label>Ciljano trajanje<select value={settings.duration} disabled={disabled} onChange={e=>mix("duration",Number(e.target.value))}>{DURATIONS.map(v=><option key={v} value={v}>{v} min</option>)}</select></label></div>
        <div className={s.textTop}><label htmlFor="final-script">Tekst meditacije</label><button type="button" className={s.linkButton} disabled={disabled} onClick={()=>updateScript(sample)}>Ubaci primer</button></div>
        <textarea id="final-script" ref={finalRef} rows={10} value={script} maxLength={MAX_SCRIPT} disabled={disabled} onChange={e=>updateScript(e.target.value)} placeholder={customer?"Napiši tekst koji želiš da pročitaš tokom snimanja.":"Ovde napiši ili nalepi tekst. Upravo ovaj tekst će tvoj glas izgovoriti."}/>
        <p className={s.small}>{customer?"Tekst služi kao vodič za snimanje. Za miks koristi svoj snimak.":"Za generisanje glasa dovoljan je ovaj tekst i privatni pristupni kod. AI pisanje nije obavezno."}</p>
        <div className={s.quickActions}>
          <button className={s.primary} disabled={disabled||!voiceUsable||(!imported&&unsavedDraft)} onClick={()=>build("narration")}><AudioWaveform size={18}/>{customer||imported||speech.length>0&&missing===0?"Pripremi naraciju":"Generiši naraciju"}</button>
          {!customer&&<a href="#voice-settings">Podesi glas i izgovor</a>}<a href="#audio-timeline"><AudioWaveform size={16}/> Vremenska linija</a>
          {voiceBlock&&<p role="status" className={s.blockReason}>{voiceBlock}</p>}
          {!imported&&unsavedDraft&&<p className={s.blockReason}>Sačuvaj korekciju izgovora pre generisanja cele naracije.</p>}
          {!voiceBlock&&missing>0&&!imported&&<p className={s.small}>Potrebno: {missing} novih AI zahteva. Već sačuvani segmenti se koriste bez novih zahteva.</p>}
        </div>
        <MicrophoneRecorder disabled={Boolean(busy)} hasNarration={Boolean(imported)} lock={lockRecording} unlock={unlockRecording} accept={acceptRecording}/>
        {narration&&<div className={s.track}><p><Check size={15}/> Naracija bez muzike i efekata · {formatTime(narration.seconds)}</p>{narration.revision!==revision&&<p>Prikazan je prethodni snimak. Generiši naraciju ponovo da uključiš izmene.</p>}<audio key={narration.url} src={narration.url} controls preload="metadata"/><div className={s.row}><a href={narration.url} download="digital-soul-naracija.wav"><Download size={15}/> Preuzmi naraciju WAV</a></div></div>}
        {customer&&pilot?.script&&<details className={s.inset} open>
          <summary className={s.detailsSummary}><Sparkles size={17}/> Test AI pisanja · samo za tvoj nalog</summary>
          <p className={s.small}>Napiši meditaciju od oko 3 minuta pomoću OpenAI servisa. Svaki novi zahtev rezerviše {PILOT_SCRIPT_COST} internih testnih kredita i može trošiti stvarnu OpenAI kvotu. Ako zahtev ne uspe, rezervaciju proveravamo ručno.</p>
          <label>Tema meditacije<input value={topic} maxLength={PILOT_TOPIC_LIMIT} disabled={disabled} onChange={e=>setTopic(e.target.value)} placeholder="Npr. blag početak dana"/></label>
          <p>Raspoloživo: <strong>{pilotBalance===null?"nepotvrđeno":pilotBalance}</strong> kredita · <a href="/moj-plan">Stanje i istorija</a></p>
          <button className={s.primary} disabled={disabled||pilotBalance===null||pilotBalance<PILOT_SCRIPT_COST||!topic.trim()} onClick={writePilot}><Sparkles size={17}/> Generiši tekst · {PILOT_SCRIPT_COST} kredita</button>
          {pilotBalance===null&&<p className={s.small}>Proveri stanje u Moj plan i krediti; osveži studio pre novog zahteva.</p>}
          {suggestion&&<div className={s.suggestion}><label>AI predlog<textarea rows={8} value={suggestion} maxLength={MAX_SCRIPT} disabled={disabled} onChange={e=>setSuggestion(e.target.value)}/></label><div className={s.row}><button disabled={disabled} onClick={()=>{if(!script.trim()||window.confirm("Zameni postojeći tekst ovim predlogom?"))applySuggestion(true);}}>Koristi predlog</button><button disabled={disabled} onClick={()=>setSuggestion("")}>Odbaci</button></div></div>}
        </details>}
        {customer&&pilot?.voice&&<details className={s.inset} open>
          <summary className={s.detailsSummary}><Mic2 size={17}/> Test AI glasa · samo za tvoj nalog</summary>
          <p className={s.small}>Izaberi jedan od ponuđenih ElevenLabs AI glasova. Privatni klon Marijaninog glasa nije dostupan ovom alatu.</p>
          <label>AI glas<select value={pilotVoice} disabled={disabled} onChange={e=>setPilotVoice(e.target.value as PilotVoiceId)}>{PILOT_VOICES.map(v=><option key={v.id} value={v.id}>{v.label}</option>)}</select></label>
          <label>Tekst za AI glas<textarea rows={5} value={pilotVoiceText} maxLength={PILOT_VOICE_LIMIT} disabled={disabled} onChange={e=>setPilotVoiceText(e.target.value)} placeholder="Npr. Sada udahni polako. Dozvoli sebi da se opustiš."/></label>
          <div className={s.row}><button disabled={disabled||!script.trim()} onClick={copyPilotVoiceText}>Preuzmi tekst meditacije</button><span>{pilotVoiceText.length} / {PILOT_VOICE_LIMIT} znakova</span></div>
          <p className={s.small}>Oznake pauza uklanjamo iz teksta; precizno trajanje pauza nije deo ovog testa. Svaki zahtev košta {PILOT_VOICE_COST} internih testnih kredita i može trošiti stvarne ElevenLabs kredite. Neuspele zahteve proveravamo ručno.</p>
          <p>Raspoloživo: <strong>{pilotBalance===null?"nepotvrđeno":pilotBalance}</strong> kredita · <a href="/moj-plan">Stanje i istorija</a></p>
          <button className={s.primary} disabled={disabled||pilotBalance===null||pilotBalance<PILOT_VOICE_COST||!stripPilotPauses(pilotVoiceText)} onClick={generateCustomerVoice}><Sparkles size={17}/> Generiši AI glas · {PILOT_VOICE_COST} kredita</button>
          {pilotBalance===null&&<p className={s.small}>Proveri istoriju kredita i osveži studio pre novog zahteva.</p>}
          {pilotVoicePreview&&<div className={s.track}><p>{pilotVoicePreview.name} · {formatTime(pilotVoicePreview.buffer.duration)}</p><audio key={pilotVoicePreview.url} src={pilotVoicePreview.url} controls preload="metadata"/><div className={s.row}><button disabled={disabled} onClick={useCustomerVoice}>Koristi kao naraciju</button><a href={pilotVoicePreview.url} download={pilotVoicePreview.name}><Download size={15}/> Preuzmi MP3</a><button disabled={disabled} onClick={()=>setPilotVoicePreview(null)}>Ukloni pregled</button></div></div>}
        </details>}
        {!customer&&<>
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
        <div className={s.inset} id="voice-segment-correction">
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
        </>}
        <div className={s.inset}><h3><FileAudio size={17}/> Ili uvezi snimljenu naraciju</h3><p>{customer?"Izaberi sopstveni audio sa uređaja. Pauze iz teksta ne menjaju već snimljeni audio.":"Uvezeni glas koristi se umesto AI skripte. Pauze iz teksta ne menjaju već snimljen audio."}</p><label className={s.upload}><Upload size={17}/> Izaberi audio<input type="file" accept="audio/*" disabled={disabled} onChange={e=>{void upload(e.target.files?.[0],"voice");e.target.value="";}}/></label>{imported&&<><p>{imported.name} · {formatTime(imported.buffer.duration)}</p><audio src={imported.url} controls preload="metadata"/><div className={s.row}><a href={imported.url} download={imported.name}><Download size={15}/> Preuzmi snimak</a><button disabled={disabled} onClick={()=>{setImported(null);dirty();}}>Ukloni snimak</button></div></>}</div>
      </section>
      <div className={s.right}>
        <section className={s.card}>
          <div className={s.cardHead}><span className={s.icon}><Music2 size={21}/></span><div><h2>Muzička podloga</h2><p>{customer?"Učitaj muziku za koju imaš pravo korišćenja.":"Instrumentalna AI muzika ili tvoj postojeći audio."}</p></div></div>
          {customer&&pilot?.music&&<details className={s.inset} open>
            <summary className={s.detailsSummary}><Music2 size={17}/> Test AI muzike · samo za tvoj nalog</summary>
            <label>Opis instrumentalne podloge<textarea rows={4} value={musicPrompt} maxLength={PILOT_MUSIC_LIMIT} disabled={disabled} onChange={e=>setMusicPrompt(e.target.value)} placeholder="Npr. nežni klavir, topla ambijentalna muzika, bez vokala i naglih promena"/></label>
            <label>Trajanje AI originala<select value={musicDuration} disabled={disabled} onChange={e=>setMusicDuration(Number(e.target.value))}>{PILOT_MUSIC_DURATIONS.map(seconds=><option key={seconds} value={seconds}>{seconds===30?"30 sekundi":seconds===60?"1 minut":"2 minuta"} · {pilotMusicCost(seconds)} kredita</option>)}</select></label>
            <p className={s.small}>Ovo su interni testni krediti. Svako novo generisanje može trošiti stvarne ElevenLabs kredite; neuspele zahteve proveravamo ručno. Koristi opis originalne muzike, bez imena izvođača i postojećih pesama.</p>
            <p>Raspoloživo: <strong>{pilotBalance===null?"nepotvrđeno":pilotBalance}</strong> kredita · <a href="/moj-plan">Stanje i istorija</a></p>
            <button className={s.primary} disabled={disabled||pilotBalance===null||pilotMusicCost(musicDuration)===null||pilotBalance<(pilotMusicCost(musicDuration)??Infinity)||!musicPrompt.trim()} onClick={generateCustomerMusic}><Sparkles size={16}/> Generiši AI muziku · {pilotMusicCost(musicDuration)??"—"} kredita</button>
            {pilotBalance===null&&<p className={s.small}>Proveri istoriju i osveži studio pre novog zahteva.</p>}
            <p className={s.small}>Preuzmi original ispod, produži ga na 5 ili 10 minuta ili ga ponavljaj do kraja cele meditacije bez dodatnih AI kredita.</p>
          </details>}
          {!customer&&<>
          <label>Opis AI muzike<textarea rows={3} value={musicPrompt} maxLength={1200} disabled={disabled} onChange={e=>setMusicPrompt(e.target.value)}/></label>
          <label>Trajanje AI originala<select aria-label="Dužina AI originala" value={musicDuration} disabled={disabled} onChange={e=>setMusicDuration(Number(e.target.value))}><option value={30}>30 sekundi</option><option value={60}>1 minut</option><option value={120}>2 minuta</option></select></label><div className={s.row}><button className={s.primary} disabled={disabled||!ready.music||!canPay||!musicPrompt.trim()} onClick={generateMusic}><Sparkles size={16}/> Generiši AI muziku</button></div>{musicBlock&&<p className={s.blockReason}>{musicBlock}</p>}<p className={s.small}>AI generiše original od 30, 60 ili 120 sekundi. Ispod ga lokalno produži na 5 ili 10 minuta bez dodatnih AI kredita.</p></>}
          <details className={s.inset} id="local-ambient"><summary className={s.detailsSummary}><Music2 size={17}/> Digital Soul generator podloga · 0 kredita</summary><AmbientGenerator disabled={disabled} onUse={acceptAmbient}/></details>
          <label className={s.upload}><Upload size={17}/> Učitaj sopstvenu muziku<input type="file" accept="audio/*" disabled={disabled} onChange={e=>{void upload(e.target.files?.[0],"music");e.target.value="";}}/></label>
          {music&&<div className={s.track}><span>{music.name} · {formatTime(music.buffer.duration)}</span><audio src={music.url} controls preload="metadata"/><div className={s.row}><a href={music.url} download={music.name}><Download size={15}/> Preuzmi podlogu</a><button disabled={disabled} onClick={()=>{setMusic(null);setExtendedMusic(null);dirty();}}>Ukloni</button></div></div>}
          <div className={s.inset}>
            <h3><Music2 size={17}/> Trajanje i ponavljanje</h3>
            <label>Trajanje podloge<select value={settings.musicBedSeconds} disabled={disabled} onChange={e=>{mix("musicBedSeconds",Number(e.target.value) as 0|300|600);setExtendedMusic(null);}}><option value={0}>Originalno trajanje</option><option value={300}>5 minuta · lokalno</option><option value={600}>10 minuta · lokalno</option></select></label>
            <label className={s.check}><input type="checkbox" checked={settings.musicRepeat} disabled={disabled} onChange={e=>mix("musicRepeat",e.target.checked)}/> Ponavljaj podlogu do kraja meditacije</label>
            <p className={s.small}>{settings.musicRepeat?"Podloga se ponavlja dužim, blagim prelazima do stvarnog kraja meditacije. Pri ponavljanju se po potrebi preskaču tihi rubovi originala. Izabrano trajanje važi za poseban WAV izvoz, bez novog AI zahteva.":settings.musicBedSeconds?"Podloga traje do "+settings.musicBedSeconds/60+" minuta ili do kraja kraćeg miksa. Ostatak meditacije ostaje bez muzike.":"Originalna muzika svira samo jednom i završava se postepeno."}</p>
            <button disabled={disabled||!music||settings.musicBedSeconds===0} onClick={extendMusic}><AudioWaveform size={16}/> Napravi podlogu bez AI kredita</button>
            {!music&&<p className={s.small}>{customer&&!pilot?.music?"Najpre učitaj izvornu muziku.":"Najpre generiši ili učitaj izvornu muziku."}</p>}
            {extendedMusic&&<div className={s.track}><p><Check size={15}/> Lokalna podloga · {formatTime(extendedMusic.seconds)}</p><audio key={extendedMusic.url} src={extendedMusic.url} controls preload="metadata"/><div className={s.row}><a href={extendedMusic.url} download={`digital-soul-podloga-${Math.round(extendedMusic.seconds/60)}min.wav`}><Download size={15}/> Preuzmi produženu podlogu</a><button disabled={disabled} onClick={()=>setExtendedMusic(null)}>Ukloni produženi snimak</button></div></div>}
          </div>
          <div className={s.controls}><Range label="Jačina muzike" value={settings.musicLevel} min={0} max={60} suffix="%" onChange={v=>mix("musicLevel",v)} disabled={disabled}/><Range label="Postepeni ulaz" value={settings.fadeIn} min={0} max={20} suffix=" s" onChange={v=>mix("fadeIn",v)} disabled={disabled}/><Range label="Postepeni završetak" value={settings.fadeOut} min={0} max={30} suffix=" s" onChange={v=>mix("fadeOut",v)} disabled={disabled}/><label className={s.check}><input type="checkbox" checked={settings.duck} disabled={disabled} onChange={e=>mix("duck",e.target.checked)}/> Blago stišaj muziku tokom govora</label></div><p className={s.small}>Isključi ovo za potpuno ravnomernu jačinu podloge. Ako čuješ šum, prvo preslušaj originalnu muziku iznad — obrada ne uklanja šum koji je već snimljen u izvoru.</p>
        </section>
        <section className={s.card} id="production-controls">
          <div className={s.cardHead}><span className={s.icon}><SlidersHorizontal size={21}/></span><div><h2>Profesionalna obrada</h2><p>Podesi odnos glasa, prostora, muzike i tišine.</p></div></div>
          <div className={s.row}><a href="#production-presets"><SlidersHorizontal size={15}/> Izaberi produkcijski šablon</a></div>
          <details className={s.inset} id="equalizer">
            <summary className={s.detailsSummary}><SlidersHorizontal size={17}/> Ekvilajzer i čišćenje zvuka</summary>
            <p>Ne menjaju se originalni snimci. Efekti se primenjuju tek u sledećem finalnom miksu.</p>
            <h3>Glas</h3>
            <Range label="Niski tonovi · toplina" value={settings.voiceLow??0} min={-12} max={12} suffix=" dB" onChange={v=>mix("voiceLow",v)} disabled={disabled}/>
            <Range label="Srednji tonovi · jasnoća" value={settings.voiceMid??0} min={-12} max={12} suffix=" dB" onChange={v=>mix("voiceMid",v)} disabled={disabled}/>
            <Range label="Visoki tonovi · oštrina" value={settings.voiceHigh??0} min={-12} max={12} suffix=" dB" onChange={v=>mix("voiceHigh",v)} disabled={disabled}/>
            <label className={s.check}><input type="checkbox" checked={settings.voiceCleanup??false} disabled={disabled} onChange={e=>mix("voiceCleanup",e.target.checked)}/> Ublaži duboko brujanje i šum u pauzama</label>
            <label className={s.check}><input type="checkbox" checked={settings.voiceNormalize??false} disabled={disabled} onChange={e=>mix("voiceNormalize",e.target.checked)}/> Normalizuj vrhove glasa (najviše +6 dB)</label>
            <p className={s.small}>Ublažavanje šuma ne može vratiti izgubljene reči niti ukloniti šum preklopljen sa govorom.</p>
            <h3>Muzika</h3>
            <Range label="Niski tonovi" value={settings.musicLow??0} min={-12} max={12} suffix=" dB" onChange={v=>mix("musicLow",v)} disabled={disabled}/>
            <Range label="Srednji tonovi" value={settings.musicMid??0} min={-12} max={12} suffix=" dB" onChange={v=>mix("musicMid",v)} disabled={disabled}/>
            <Range label="Visoki tonovi" value={settings.musicHigh??0} min={-12} max={12} suffix=" dB" onChange={v=>mix("musicHigh",v)} disabled={disabled}/>
            <div className={s.row}><button disabled={disabled} onClick={()=>{setSettings(old=>({...old,voiceHigh:-4,musicHigh:-4}));dirty();}}>Mekši visoki tonovi</button><button disabled={disabled} onClick={()=>{setSettings(old=>({...old,voiceLow:0,voiceMid:0,voiceHigh:0,musicLow:0,musicMid:0,musicHigh:0,voiceCleanup:false,voiceNormalize:false}));dirty();}}>Vrati neutralan zvuk</button></div>
          </details>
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
    <Timeline plan={timeline} settings={settings} voices={timelineVoices} musicName={music?.name??null} musicBuffer={music?.buffer} imported={Boolean(imported)} disabled={disabled} player={playerRef} resultUrl={result?.url??null} currentResult={resultRevision===revision} onMix={mix}
      onPause={(index,seconds)=>{const updated=editPause(script,index,seconds);if(updated!==script)updateScript(updated);}}
      onVoice={index=>{if(unsavedDraft&&!window.confirm("Odbaci nesačuvanu korekciju izgovora?"))return;selectSegment(index);document.getElementById("voice-segment-correction")?.scrollIntoView({behavior:"smooth",block:"start"});}}/>
    <section className={s.output} id="final-mix">
      <div className={s.cardHead}><span className={s.icon}><AudioLines size={24}/></span><div><h2>Finalna meditacija</h2><p>{imported?"Snimljeni / uvezeni glas":customer?"Naracija nije učitana":`${speech.length} govornih segmenata · ${missing} novih AI zahteva`} · cilj najmanje {settings.duration} min</p></div></div>
      <p className={s.small}>Miks ne skraćuje sadržaj ako je naracija duža od cilja. Kraći snimak se dopunjava muzikom ili tišinom. {customer?"Obrada i izvoz ne troše AI kredite.":"Već generisani segmenti se ponovo koriste dok je stranica otvorena i kada sačuvaš pa otvoriš projekat. Izmene efekata ne šalju nove AI zahteve; promene modela, stila ili izgovora mogu zahtevati novi glas za pogođene segmente."}</p>
      <div className={s.row}>
        <button className={s.primary} disabled={disabled||!voiceUsable||(!imported&&unsavedDraft)} onClick={()=>build("mix")}><AudioWaveform size={18}/>{customer||imported||speech.length>0&&missing===0?"Obradi i napravi miks":"Generiši glas i napravi miks"}</button>
        {disabled&&!busy.startsWith("Lokalno čuvanje")&&<button onClick={stop}>Zaustavi</button>}
        {result&&<a className={s.primary} href={result.url} download="digital-soul-meditacija.wav"><Download size={18}/> {resultRevision===revision?"Preuzmi WAV":"Preuzmi prethodni WAV"}</a>}
      </div>
      {voiceBlock&&<p role="status" className={s.blockReason}>{voiceBlock} <a className={s.backToText} href={!canPay&&speech.length>0&&ready.voice?"#studio-access":"#final-script"}>{!canPay&&speech.length>0&&ready.voice?"Idi na kod":"Idi na tekst"}</a></p>}{!imported&&unsavedDraft&&<p className={s.blockReason}>Sačuvaj korekciju izgovora pre miksa.</p>}
      <div aria-live="polite">{busy&&<p className={s.status}>{busy}… {voiceProgress>0&&!imported?`(${voiceProgress}/${speech.length})`:""}</p>}{error&&<p role="alert" className={s.error}>{error}</p>}{status&&<p className={s.status}>{status}</p>}</div>
      {result&&<div className={s.track}><p><Check size={15}/> {formatTime(result.seconds)} · WAV PCM 16-bit · {result.rate/1000} kHz stereo</p>{resultRevision!==revision&&<p className={s.status}>Podešavanja su izmenjena. Obradi ponovo da bi novi miks uključio promene.</p>}<audio ref={playerRef} key={result.url} src={result.url} controls preload="metadata"/></div>}
    </section>
  </>;
}
