"use client";
import {useEffect,useState,useId} from "react";
import {BookOpen,SlidersHorizontal,Plus,Trash2} from "lucide-react";
import {DICTIONARY_KEY,MAX_RULES,normalizeRule,sanitizeRules,upsertRule,type PronunciationRule,type VoiceOptions} from "@/lib/voice/pronunciation";
import s from "./voice-controls.module.css";

export function usePronunciationDictionary(scope?:string){
  const key=scope?DICTIONARY_KEY+":"+scope:DICTIONARY_KEY;
  const [rules,setRules]=useState<PronunciationRule[]>([]);
  const [loaded,setLoaded]=useState(false);
  const [persistent,setPersistent]=useState(true);
  useEffect(()=>{
    try{setRules(sanitizeRules(JSON.parse(localStorage.getItem(key)??"[]")));}catch{setPersistent(false);}
    setLoaded(true);
    const sync=(event:Event)=>{
      if(event instanceof StorageEvent&&event.key!==key)return;
      try{setRules(sanitizeRules(JSON.parse(localStorage.getItem(key)??"[]")));}catch{setPersistent(false);}
    };
    window.addEventListener("storage",sync);
    window.addEventListener("digital-soul-pronunciation-updated",sync);
    return ()=>{window.removeEventListener("storage",sync);window.removeEventListener("digital-soul-pronunciation-updated",sync);};
  },[key]);
  function update(next:PronunciationRule[]){
    setRules(next);
    try{localStorage.setItem(key,JSON.stringify(next));setPersistent(true);window.dispatchEvent(new Event("digital-soul-pronunciation-updated"));}catch{setPersistent(false);}
  }
  return {rules,update,loaded,persistent};
}
type Dictionary=ReturnType<typeof usePronunciationDictionary>;
export function VoiceControls({options,onOptions,dictionary,onDictionary,disabled}:{options:VoiceOptions;onOptions:(v:VoiceOptions)=>void;dictionary:Dictionary;onDictionary?:(r:PronunciationRule[])=>void;disabled:boolean}){
  const [word,setWord]=useState(""),[spoken,setSpoken]=useState(""),[notice,setNotice]=useState("");
  const id=useId();
  const add=()=>{
    const rule=normalizeRule(word,spoken);
    if(!rule){setNotice("Unesi reč ili izraz i način na koji želiš da bude izgovoren.");return;}
    const next=upsertRule(dictionary.rules,rule);
    if(!next.some(x=>x.word===rule.word&&x.spokenAs===rule.spokenAs)){setNotice("Rečnik je pun. Ukloni jednu stavku.");return;}
    dictionary.update(next);onDictionary?.(next);setWord("");setSpoken("");setNotice("Korekcija je sačuvana.");
  };
  function remove(index:number){const next=dictionary.rules.filter((_,i)=>i!==index);dictionary.update(next);onDictionary?.(next);setNotice("Korekcija je uklonjena.");}
  return <section className={s.panel}>
    <h3><SlidersHorizontal size={18}/> Podešavanje glasa</h3>
    <div className={s.grid}>
      <label>Model<select value={options.model} disabled={disabled} onChange={e=>onOptions({...options,model:e.target.value as VoiceOptions["model"]})}><option value="eleven_v3">Eleven v3</option><option value="eleven_v4">Eleven v4 · probaj</option></select></label>
      <label>Stabilnost<select value={options.stability} disabled={disabled} onChange={e=>onOptions({...options,stability:e.target.value as VoiceOptions["stability"]})}><option value="default">Podešavanje klona</option><option value="creative">Izražajna</option><option value="natural">Prirodna</option><option value="robust">Ujednačena</option></select></label>
      <label>Stil naracije<select value={options.delivery} disabled={disabled} onChange={e=>onOptions({...options,delivery:e.target.value as VoiceOptions["delivery"]})}><option value="default">Izvorni glas</option><option value="calm">Smireno</option><option value="gentle">Nežno</option><option value="slow">Polako</option></select></label>
    </div>
    <p className={s.hint}>Stil i naglasak su predlozi modelu; rezultat preslušaj. Eleven v4 zavisi od dostupnosti za tvoj klon. Ako ne radi, vrati v3.</p>
    <details className={s.details}>
      <summary><BookOpen size={16}/> Lični rečnik izgovora <span>{dictionary.rules.length}/{MAX_RULES}</span></summary>
      <p className={s.hint}>Upiši problematičnu reč i fonetsku zamenu. Možeš pokušati sa razdvojenim slogovima ili IPA zapisom /…/ ako znaš transkripciju. Originalna skripta se ne menja.</p>
      <div className={s.grid}><label htmlFor={id+"-word"}>Reč ili izraz<input id={id+"-word"} value={word} maxLength={80} disabled={disabled||!dictionary.loaded} onChange={e=>setWord(e.target.value)} placeholder="Originalna reč"/></label><label htmlFor={id+"-sound"}>Kako da se izgovori<input id={id+"-sound"} value={spoken} maxLength={160} disabled={disabled||!dictionary.loaded} onChange={e=>setSpoken(e.target.value)} placeholder="Fonetska zamena"/></label></div>
      <button type="button" className={s.action} onClick={add} disabled={disabled||!dictionary.loaded||!word.trim()||!spoken.trim()}><Plus size={15}/> Dodaj ili ažuriraj</button>
      {dictionary.rules.length>0&&<ul className={s.rules}>{dictionary.rules.map((rule,i)=><li key={rule.word}><div><strong>{rule.word}</strong><span>{rule.spokenAs}</span></div><div className={s.actions}><button type="button" disabled={disabled} onClick={()=>{setWord(rule.word);setSpoken(rule.spokenAs);setNotice("");}}>Izmeni</button><button type="button" aria-label={"Ukloni "+rule.word} disabled={disabled} onClick={()=>remove(i)}><Trash2 size={15}/></button></div></li>)}</ul>}
      <p className={s.hint}>{dictionary.persistent?"Rečnik se čuva lokalno, u ovom pregledaču, i koristi se u oba privatna studija.":"Lokalno čuvanje nije dostupno; izmene važe samo na ovoj stranici."}</p>
      {notice&&<p className={s.notice} role="status">{notice}</p>}
    </details>
  </section>;
}
