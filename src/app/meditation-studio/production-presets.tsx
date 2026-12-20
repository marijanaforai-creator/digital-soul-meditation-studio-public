"use client";
import {useEffect,useRef,useState} from "react";
import {Check,SlidersHorizontal,Save,Trash2,Moon,Sun,Wind,Heart,BookOpen,Focus,AudioLines,Sparkles} from "lucide-react";
import {PRODUCTION_PRESETS,captureProductionPreset,type MixSettings,type ProductionPreset} from "@/lib/meditation/audio";
import {listPresets,savePreset,deleteRecord,storageError,type SavedPreset} from "@/lib/meditation/storage";
import s from "./studio.module.css";

const icons=[AudioLines,Moon,Sparkles,Wind,Heart,BookOpen,Sun,Focus];
type Props={owner:string;settings:MixSettings;pause:number;disabled:boolean;apply:(preset:ProductionPreset,includeTiming:boolean,name:string)=>void};
export default function ProductionPresets({owner,settings,pause,disabled,apply}:Props){
  const [includeTiming,setIncludeTiming]=useState(false);
  const [name,setName]=useState(""),[saved,setSaved]=useState<SavedPreset[]>([]);
  const [ready,setReady]=useState(false),[saving,setSaving]=useState(false),[notice,setNotice]=useState(""),[error,setError]=useState("");
  const locked=useRef(false);
  useEffect(()=>{
    let live=true;
    listPresets(owner).then(items=>{if(live){setSaved(items);setReady(true);}}).catch(e=>{if(live)setError(storageError(e));});
    return ()=>{live=false;};
  },[owner]);
  async function refresh(){setSaved(await listPresets(owner));setReady(true);}
  async function save(){
    if(!name.trim()||disabled||locked.current)return;
    locked.current=true;setSaving(true);setError("");setNotice("");
    try{
      const clean=captureProductionPreset(settings,pause);
      await savePreset(owner,{id:crypto.randomUUID(),name:name.trim(),createdAt:Date.now(),...clean});
      setName("");setNotice("Lični šablon je sačuvan.");await refresh();
    }catch(e){setError(storageError(e));}finally{locked.current=false;setSaving(false);}
  }
  async function remove(preset:SavedPreset){
    if(disabled||locked.current||!window.confirm('Obriši šablon "'+preset.name+'"? Projekti i audio fajlovi neće biti obrisani.'))return;
    locked.current=true;setSaving(true);setError("");setNotice("");
    try{await deleteRecord(owner,"presets",preset.id);setNotice("Šablon je obrisan.");await refresh();}
    catch(e){setError(storageError(e));}finally{locked.current=false;setSaving(false);}
  }
  function choose(preset:ProductionPreset,templateName:string){
    if(disabled||saving)return;
    apply(preset,includeTiming,templateName);
    setNotice('Primenjen šablon: '+templateName+'. Ponovo napravi miks da preslušaš postavke.');setError("");
  }
  const blocked=disabled||saving;
  return <section id="production-presets" className={s.card+" "+s.productionPresets}>
    <div className={s.cardHead}><span className={s.icon}><SlidersHorizontal size={22}/></span><div><h2>Produkcijski šabloni</h2><p>Primeni gotova podešavanja glasa i muzike bez novog AI zahteva.</p></div></div>
    <label className={s.check}><input type="checkbox" checked={includeTiming} disabled={blocked} onChange={e=>setIncludeTiming(e.target.checked)}/> Primeni i ciljano trajanje, ponavljanje i položaj muzike</label>
    <p className={s.small}>Kada opcija nije uključena, postojeće trajanje meditacije, dužina produžene podloge i njen položaj ostaju isti. Tekst, izvori zvuka, generisani glas i već umetnute pauze se ne menjaju.</p>
    <div className={s.productionGrid}>
      {PRODUCTION_PRESETS.map((preset,i)=>{
        const Icon=icons[i];
        return <button key={preset.id} type="button" className={s.productionTile} disabled={blocked} onClick={()=>choose(preset,preset.name)}>
          <span className={s.productionTitle}><Icon size={19}/><strong>{preset.name}</strong></span>
          <span className={s.productionDesc}>{preset.description}</span>
          <span className={s.productionMeta}>Predlog {preset.settings.duration} min · brzina {preset.settings.speed}× · nova pauza {preset.defaultPause} s</span>
          <span className={s.productionAction}>Primeni postavke</span>
        </button>;
      })}
    </div>
    <details className={s.inset} id="personal-presets"><summary className={s.detailsSummary}>Moji šabloni ({saved.length})</summary>
      <p>Sačuvaj trenutne postavke zvuka i izabranu dužinu nove pauze. Šablon ne sadrži tekst, audio fajlove, lični glas ili pristupni kod.</p>
      <form className={s.storageBar} onSubmit={e=>{e.preventDefault();void save();}}><label>Naziv mog šablona<input value={name} maxLength={80} disabled={blocked} placeholder="Npr. Moj prepoznatljiv zvuk" onChange={e=>setName(e.target.value)}/></label><button className={s.primary} disabled={blocked||!ready||!name.trim()} type="submit"><Save size={16}/> Sačuvaj moj šablon</button></form>
      {saved.length===0?<p>Još nema ličnih šablona.</p>:<div className={s.savedList}>{saved.map(p=><div className={s.savedItem} key={p.id}><div><strong>{p.name}</strong><small>{p.settings.duration} min · brzina {p.settings.speed}× · muzika {p.settings.musicLevel}% · pauza {p.defaultPause} s</small></div><div className={s.row}><button type="button" disabled={blocked} onClick={()=>choose(p,p.name)}>Primeni</button><button type="button" aria-label={"Obriši šablon "+p.name} disabled={blocked} onClick={()=>remove(p)}><Trash2 size={16}/></button></div></div>)}</div>}
      <p className={s.small}>Lični šabloni se čuvaju u ovom pregledaču, odvojeno od projekata, na istoj adresi studija.</p>
    </details>
    {notice&&<p className={s.status} role="status"><Check size={15}/> {notice}</p>}
    {error&&<p className={s.error} role="alert">{error}</p>}
    <div className={s.row}><a href="#production-controls">Podesi ručno</a><a href="#final-mix">Idi na završni miks</a></div>
  </section>;
}
