"use client";
import {useEffect,useMemo,useState,type RefObject,type CSSProperties} from "react";
import {AudioLines,Clock3,Music2,Pause,Play,SlidersHorizontal,ZoomIn,ZoomOut,Mic2,Volume2} from "lucide-react";
import {formatTime} from "@/lib/meditation/script";
import type {MixSettings,MixTimeline,TimelineClip} from "@/lib/meditation/audio";
import s from "./studio.module.css";

export type TimelineVoice={label:string;buffer?:AudioBuffer};
type Props={
  plan:MixTimeline;settings:MixSettings;voices:TimelineVoice[];musicName:string|null;musicBuffer?:AudioBuffer;
  imported:boolean;disabled:boolean;player:RefObject<HTMLAudioElement|null>;resultUrl:string|null;currentResult:boolean;
  onMix:<K extends keyof MixSettings>(key:K,value:MixSettings[K])=>void;
  onPause:(index:number,seconds:number)=>void;onVoice:(index:number)=>void;
};
type Selection={kind:"speech"|"pause";index:number}|{kind:"music"|"effects"};
const waveCache=new WeakMap<AudioBuffer,number[]>();
function waveform(buffer:AudioBuffer){
  const previous=waveCache.get(buffer);if(previous)return previous;
  const bins=64,values:number[]=[],data=buffer.getChannelData(0);
  for(let i=0;i<bins;i++){
    const start=Math.floor(data.length*i/bins),end=Math.floor(data.length*(i+1)/bins);
    let max=0;const stride=Math.max(1,Math.ceil((end-start)/240));
    for(let j=start;j<end;j+=stride)max=Math.max(max,Math.abs(data[j]));
    values.push(Math.max(0.04,max));
  }
  const peak=Math.max(...values,.1);
  const normalized=values.map(v=>Math.max(8,Math.round(v/peak*86)));
  waveCache.set(buffer,normalized);return normalized;
}
function Wave({buffer,width=100}:{buffer?:AudioBuffer;width?:number}){
  const bars=useMemo(()=>buffer?waveform(buffer):[],[buffer]);
  return bars.length?<span className={s.wave} style={{width:width+"%"}} aria-hidden="true">{bars.map((v,i)=><i key={i} style={{height:v+"%"}}/>)}</span>:null;
}
const percent=(seconds:number,duration:number)=>Math.max(0,Math.min(100,seconds/duration*100));
const precise=(seconds:number)=>seconds.toLocaleString("sr-RS",{maximumFractionDigits:2})+" s";
function position(start:number,end:number,duration:number):CSSProperties{
  return {left:percent(start,duration)+"%",width:Math.max(0,percent(end,duration)-percent(start,duration))+"%"};
}
function PauseEditor({seconds,disabled,onApply}:{seconds:number;disabled:boolean;onApply:(seconds:number)=>void}){
  const [draft,setDraft]=useState(String(Number(seconds.toFixed(2))));
  const value=Number(draft),valid=draft.trim()!==""&&Number.isFinite(value)&&value>=.25&&value<=60;
  return <form className={s.storageBar} onSubmit={e=>{e.preventDefault();if(valid&&!disabled)onApply(value);}}>
    <label>Trajanje izabrane pauze (s)<input type="number" min={.25} max={60} step="any" value={draft} disabled={disabled} onChange={e=>setDraft(e.target.value)}/></label>
    <button type="submit" className={s.primary} disabled={disabled||!valid||value===seconds}>Primeni pauzu</button>
  </form>;
}
export default function Timeline({plan,settings,voices,musicName,musicBuffer,imported,disabled,player,resultUrl,currentResult,onMix,onPause,onVoice}:Props){
  const [zoom,setZoom]=useState(1),[selected,setSelected]=useState<Selection|null>(null),[cursor,setCursor]=useState(0),[playing,setPlaying]=useState(false),[playError,setPlayError]=useState("");
  const {duration,clips,music,estimated}=plan;
  const displayDuration=Math.max(1,duration);
  const currentCursor=Math.min(cursor,duration);
  const selectedClip=selected&&(selected.kind==="speech"||selected.kind==="pause")?clips.find(c=>c.kind===selected.kind&&c.index===selected.index):undefined;
  const speechClips=clips.filter(c=>c.kind==="speech");
  const pauses=clips.filter(c=>c.kind==="pause");
  const hasEffects=settings.echo>0||settings.reverb>0&&settings.echo>-100;
  const canPlay=Boolean(resultUrl&&currentResult);
  useEffect(()=>{
    const audio=player.current;
    setPlaying(false);setPlayError("");
    if(!audio||!currentResult){audio?.pause();return;}
    const update=()=>{setCursor(audio.currentTime||0);setPlaying(!audio.paused&&!audio.ended);};
    update();
    const events=["timeupdate","play","pause","ended","seeked","loadedmetadata"] as const;
    for(const event of events)audio.addEventListener(event,update);
    return ()=>{for(const event of events)audio.removeEventListener(event,update);};
  },[player,resultUrl,currentResult]);
  function seek(seconds:number){
    const value=Math.max(0,Math.min(duration,seconds));
    setCursor(value);
    const audio=player.current;
    if(canPlay&&audio&&Number.isFinite(audio.duration))audio.currentTime=Math.min(audio.duration,value);
  }
  async function togglePlay(){
    const audio=player.current;if(!canPlay||!audio)return;
    try{setPlayError("");if(audio.paused){if(Number.isFinite(audio.duration))audio.currentTime=Math.min(audio.duration,currentCursor>=duration?0:currentCursor);await audio.play();}else audio.pause();}
    catch{setPlayError("Preslušavanje nije pokrenuto. Pokušaj ponovo ili koristi audio plejer ispod.");}
  }
  const choose=(clip:TimelineClip)=>{setSelected({kind:clip.kind,index:clip.index});seek(clip.start);};
  const isSelected=(clip:TimelineClip)=>selected?.kind===clip.kind&&"index" in selected&&selected.index===clip.index;
  return <section className={s.card+" "+s.timeline} id="audio-timeline">
    <div className={s.timelineHeading}>
      <div className={s.cardHead}><span className={s.icon}><AudioLines size={22}/></span><div><h2>Audio vremenska linija</h2><p>{speechClips.length===0?"Planirano trajanje":estimated?"Procenjeno trajanje do generisanja glasa":"Trajanje prema učitanom zvuku"} · {formatTime(duration)} · {speechClips.length} glasovnih segmenata · {pauses.length} pauza</p></div></div>
      <div className={s.row}><button type="button" disabled={zoom===1} onClick={()=>setZoom(z=>Math.max(1,z/2))} aria-label="Smanji prikaz"><ZoomOut size={16}/></button><span className={s.zoom}>{zoom}×</span><button type="button" disabled={zoom===8} onClick={()=>setZoom(z=>Math.min(8,z*2))} aria-label="Uvećaj prikaz"><ZoomIn size={16}/></button><button type="button" disabled={!canPlay||disabled} onClick={togglePlay}>{playing?<Pause size={16}/>:<Play size={16}/>} {playing?"Pauziraj":"Preslušaj miks"}</button></div>
    </div>
    <div className={s.timelineCursor}><Clock3 size={16}/><strong>{formatTime(currentCursor)} / {formatTime(duration)}</strong><input type="range" min={0} max={displayDuration} step={.1} value={currentCursor} aria-label="Pozicija na vremenskoj liniji" onChange={e=>seek(Number(e.target.value))}/></div>
    <p className={s.small}>{canPlay?"Klikni na vremensku skalu da preslušaš taj deo aktuelnog miksa.":"Prvo napravi aktuelni miks da bi vremenska linija mogla da ga reprodukuje."} {estimated?"Isprekidani blokovi glasa su procena; pune oblike dobijaš posle generisanja.":""}</p>
    {playError&&<p className={s.error}>{playError}</p>}
    {duration>2100&&<p className={s.error}>Procena prelazi ograničenje od 35 minuta. Smanji trajanje ili podeli projekat.</p>}
    <div className={s.timelineScroller}>
      <div className={s.timelineCanvas} style={{width:Math.max(700,700*zoom),minWidth:"100%"}}>
        <div className={s.timelineLabel}>Vreme</div>
        <div className={s.ruler} aria-label="Vremenska skala">
          {Array.from({length:7},(_,i)=>{
            const seconds=duration*i/6;
            return <button key={i} type="button" onClick={()=>seek(seconds)} style={{left:i/6*100+"%",transform:i===0?"none":i===6?"translateX(-100%)":"translateX(-50%)"}}>{formatTime(seconds)}</button>;
          })}
        </div>
        <div className={s.timelineLabel}><Mic2 size={15}/> Glas</div>
        <div className={s.timelineLane}>
          {speechClips.length===0&&<span className={s.laneEmpty}>Unesi tekst ili učitaj naraciju</span>}
          {speechClips.map(c=><button type="button" key={c.index} aria-label={(imported?"Uvezena naracija":"Glas "+(c.index+1))+" od "+formatTime(c.start)+" do "+formatTime(c.end)} title={voices[c.index]?.label} aria-pressed={isSelected(c)} className={s.clip+" "+s.voiceClip+(c.estimated?" "+s.estimatedClip:"")} style={position(c.start,c.end,displayDuration)} onClick={()=>choose(c)}><span>{imported?"Naracija":c.index+1}</span><Wave buffer={voices[c.index]?.buffer}/></button>)}
          <span className={s.playhead} style={{left:percent(currentCursor,displayDuration)+"%"}}/>
        </div>
        <div className={s.timelineLabel}><Music2 size={15}/> Muzika</div>
        <div className={s.timelineLane}>
          {music?<button type="button" aria-pressed={selected?.kind==="music"} title={musicName??"Podloga"} className={s.clip+" "+s.musicClip} style={position(music.start,music.end,displayDuration)} onClick={()=>{setSelected({kind:"music"});seek(music.start);}}><span>{musicName} {music.loop?" · ponavljanje":""}</span><Wave buffer={musicBuffer} width={musicBuffer?Math.min(100,musicBuffer.duration/music.seconds*100):100}/></button>:<span className={s.laneEmpty}>{musicName?"Izabrani interval ne pušta muziku":"Još nema podloge"}</span>}
          <span className={s.playhead} style={{left:percent(currentCursor,displayDuration)+"%"}}/>
        </div>
        <div className={s.timelineLabel}><Pause size={15}/> Pauze</div>
        <div className={s.timelineLane}>
          {settings.intro>0&&<span title={"Uvod "+settings.intro+" s"} className={s.introClip} style={position(0,settings.intro,displayDuration)}/>}
          {pauses.map(c=><button type="button" key={c.index} aria-label={"Pauza "+(c.index+1)+", "+precise(c.end-c.start)} aria-pressed={isSelected(c)} title={precise(c.end-c.start)} className={s.clip+" "+s.pauseClip} style={position(c.start,c.end,displayDuration)} onClick={()=>choose(c)}><span>{precise(c.end-c.start)}</span></button>)}
          {duration>plan.voiceEnd&&<span title="Završetak bez glasa" className={s.introClip} style={position(plan.voiceEnd,duration,displayDuration)}/>}
          <span className={s.playhead} style={{left:percent(currentCursor,displayDuration)+"%"}}/>
        </div>
        <div className={s.timelineLabel}><SlidersHorizontal size={15}/> Efekti</div>
        <div className={s.timelineLane}>
          {hasEffects&&speechClips.length>0?<button type="button" aria-pressed={selected?.kind==="effects"} className={s.clip+" "+s.effectClip} style={position(speechClips[0].start,Math.min(duration,speechClips[speechClips.length-1].end+Math.max(1,settings.decay)),displayDuration)} onClick={()=>setSelected({kind:"effects"})}><span>{[settings.reverb>0&&settings.echo>-100?"Reverb":null,settings.echo>0?"Echo":null].filter(Boolean).join(" + ")}</span></button>:<span className={s.laneEmpty}>Bez dodatih efekata na glas</span>}
          <span className={s.playhead} style={{left:percent(currentCursor,displayDuration)+"%"}}/>
        </div>
      </div>
    </div>
    <div className={s.timelinePanels}>
      <div className={s.inset}><h3><Clock3 size={16}/> Uredi glas i pauze</h3>
        {speechClips.length>0||pauses.length>0?<label>Izaberi segment<select value={selectedClip?selectedClip.kind+":"+selectedClip.index:""} onChange={e=>{const t=clips.find(c=>c.kind+":"+c.index===e.target.value);if(t)choose(t);else setSelected(null);}}><option value="">Izaberi glas ili pauzu</option>{clips.map(c=><option key={c.kind+":"+c.index} value={c.kind+":"+c.index}>{formatTime(c.start)} · {c.kind==="pause"?"Pauza "+(c.index+1)+" · "+precise(c.end-c.start):imported?"Uvezena naracija":"Glas "+(c.index+1)+" · "+(voices[c.index]?.label??"").slice(0,45)}</option>)}</select></label>:<p>Dodaj tekst ili zvuk da bi se pojavili segmenti.</p>}
        {selectedClip?.kind==="pause"&&<PauseEditor key={selectedClip.index+":"+Number((selectedClip.end-selectedClip.start).toFixed(2))} seconds={Number((selectedClip.end-selectedClip.start).toFixed(2))} disabled={disabled||imported} onApply={seconds=>onPause(selectedClip.index,seconds)}/>} 
        {selectedClip?.kind==="speech"&&<><p>{voices[selectedClip.index]?.label} · {selectedClip.estimated?"procena ":""}{precise(selectedClip.end-selectedClip.start)}</p>{!imported&&<button type="button" disabled={disabled} onClick={()=>onVoice(selectedClip.index)}>Otvori korekciju i preslušavanje glasa</button>}</>}
        <div className={s.formGrid}><label>Uvod bez glasa (s)<input type="number" min={0} max={30} value={settings.intro} disabled={disabled} onChange={e=>onMix("intro",Math.min(30,Math.max(0,Number(e.target.value)||0)))}/></label><label>Završetak bez glasa najmanje (s)<input type="number" min={0} max={60} value={settings.outro} disabled={disabled} onChange={e=>onMix("outro",Math.min(60,Math.max(0,Number(e.target.value)||0)))}/></label></div>
      </div>
      <div className={s.inset}><h3><Volume2 size={16}/> Položaj i jačina muzike</h3>
        <div className={s.formGrid}><label>Početak muzike (s)<input type="number" min={0} max={2100} step={.1} value={settings.musicStart??0} disabled={disabled} onChange={e=>onMix("musicStart",Math.min(2100,Math.max(0,Number(e.target.value)||0)))}/></label><label>Kraj muzike (s, 0 = automatski)<input type="number" min={0} max={2100} step={.1} value={settings.musicEnd??0} disabled={disabled} onChange={e=>onMix("musicEnd",Math.min(2100,Math.max(0,Number(e.target.value)||0)))}/></label></div>
        <div className={s.row}><button type="button" disabled={disabled||currentCursor>2100} onClick={()=>onMix("musicStart",Math.round(currentCursor*10)/10)}>Početak na kursoru</button><button type="button" disabled={disabled||currentCursor<=0||currentCursor>2100} onClick={()=>onMix("musicEnd",Math.round(currentCursor*10)/10)}>Kraj na kursoru</button><button type="button" disabled={disabled} onClick={()=>{onMix("musicStart",0);onMix("musicEnd",0);}}>Vrati automatski položaj</button></div>
        <label className={s.range}><span>Jačina muzike <b>{settings.musicLevel}%</b></span><input type="range" min={0} max={60} value={settings.musicLevel} disabled={disabled} onChange={e=>onMix("musicLevel",Number(e.target.value))}/></label>
        {musicName&&!music&&<p className={s.blockReason}>Muzika je izvan izabranog intervala. Promeni početak ili kraj da se čuje u miksu.</p>}
        <label className={s.range}><span>Jačina glasa <b>{settings.voiceLevel}%</b></span><input type="range" min={40} max={120} value={settings.voiceLevel} disabled={disabled} onChange={e=>onMix("voiceLevel",Number(e.target.value))}/></label>
        <p className={s.small}>Izmene položaja, pauza i jačine rade lokalno. Ponovo napravi miks da ih čuješ.</p>
      </div>
    </div>
    {selected?.kind==="effects"&&<div className={s.inset}><h3><SlidersHorizontal size={16}/> Obrada glasa</h3>
      <div className={s.formGrid}><label className={s.range}><span>Reverb <b>{settings.reverb}%</b></span><input type="range" min={0} max={40} value={settings.reverb} disabled={disabled} onChange={e=>onMix("reverb",Number(e.target.value))}/></label><label className={s.range}><span>Echo <b>{settings.echo}%</b></span><input type="range" min={-100} max={35} value={settings.echo} disabled={disabled} onChange={e=>onMix("echo",Number(e.target.value))}/></label></div>
      <p>Traka efekata označava područje obrade glasa i procenjeni odjek, ne zaseban zvučni zapis.</p></div>}
    <div className={s.row}><a href="#final-mix"><AudioLines size={16}/> Idi na završni miks</a></div>
  </section>;
}
