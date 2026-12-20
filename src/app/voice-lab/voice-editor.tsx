"use client";

import { useEffect, useRef, useState } from "react";
import { AudioLines, Download, LockKeyhole, Sparkles } from "lucide-react";
import {VoiceControls,usePronunciationDictionary} from "@/components/voice-controls";
import {DEFAULT_VOICE,applyPronunciation,type VoiceOptions} from "@/lib/voice/pronunciation";
import styles from "./voice-lab.module.css";

const MAX_TEXT = 1000;
const SAMPLE = "Pronađi mirno mesto. Dopusti sebi da udahneš polako i duboko. Sa svakim izdahom otpusti napetost. Ovo je trenutak koji pripada samo tebi.";

export default function VoiceEditor({ ready }: { ready: boolean }) {
  const [text, setText] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [audioUrl, setAudioUrl] = useState("");
  const busyRef = useRef(false);
  const [voiceOptions,setVoiceOptions]=useState<VoiceOptions>(DEFAULT_VOICE);
  const dictionary=usePronunciationDictionary();
  const [manual,setManual]=useState<string|null>(null);
  const spokenText=manual??applyPronunciation(text,dictionary.rules);
  const [generatedDescription,setGeneratedDescription]=useState("");

  useEffect(() => () => { if (audioUrl) URL.revokeObjectURL(audioUrl); }, [audioUrl]);

  async function generate() {
    if (!ready || busyRef.current || !spokenText.trim() || spokenText.length > MAX_TEXT || code.length < 24) return;
    busyRef.current = true;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/voice", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-studio-access": code },
        body: JSON.stringify({ text: spokenText.trim(), ...voiceOptions }),
        cache: "no-store"
      });
      if (!response.ok) {
        const result = await response.json().catch(() => null);
        setError(typeof result?.error === "string" ? result.error : "Generisanje nije uspelo. Proveri stanje pre ponovnog pokušaja.");
        return;
      }
      const blob = await response.blob();
      if (!blob.type.startsWith("audio/") || !blob.size) {
        setError("Audio nije dostupan.");
        return;
      }
      setAudioUrl(URL.createObjectURL(blob));
      setGeneratedDescription(voiceOptions.model==="eleven_v4"?"Eleven v4":"Eleven v3");
    } catch {
      setError("Veza je prekinuta. Proveri stanje u ElevenLabs pre ponavljanja zahteva.");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  return <section className={styles.panel}>
    {!ready && <div className={styles.locked}><LockKeyhole size={19}/><div><strong>Generisanje je trenutno zaključano</strong><p>Potrebno je završiti privatno podešavanje u Vercelu. Možeš da pripremiš tekst dok čekaš.</p></div></div>}
    <form onSubmit={e=>e.preventDefault()} className={styles.form}>
      <div className={styles.textHeading}><label htmlFor="voice-text">Tekst za naraciju</label><button type="button" className={styles.sample} disabled={busy} onClick={() => {setText(SAMPLE);setManual(null);}}>Ubaci primer</button></div>
      <textarea id="voice-text" placeholder="Upiši ili nalepi tekst svoje meditacije..." value={text} disabled={busy} maxLength={MAX_TEXT} onChange={e => {setText(e.target.value);setManual(null);}} rows={9} required/>
      <div className={styles.counter}>{text.length} / {MAX_TEXT} znakova</div>
      <VoiceControls options={voiceOptions} onOptions={setVoiceOptions} dictionary={dictionary} disabled={busy}/>
      <div className={styles.correction}>
        <div className={styles.textHeading}><label htmlFor="spoken-text">Ispravi izgovor</label><button type="button" className={styles.sample} disabled={busy||manual===null} onClick={()=>setManual(null)}>Vrati rečnik</button></div>
        <textarea rows={4} id="spoken-text" value={spokenText} onChange={e=>setManual(e.target.value)} maxLength={MAX_TEXT} disabled={busy} placeholder="Ovde se pojavljuje tekst koji će glas izgovoriti."/>
        <small>Promeni samo način izgovora. Originalni tekst iznad ostaje isti. Rečnik se primenjuje automatski ako nema ručne izmene.</small>
        {spokenText.length>MAX_TEXT&&<p role="alert" className={styles.error}>Korekcije su produžile tekst preko 1000 znakova. Skrati izgovor.</p>}
      </div>
      <label htmlFor="studio-code">Privatni pristupni kod</label>
      <input id="studio-code" type="password" autoComplete="off" value={code} minLength={24} maxLength={256} disabled={!ready || busy} onChange={e => setCode(e.target.value)} placeholder="Tvoj privatni kod studija" required/>
      <small>Kod nije API ključ. Tekst se šalje ElevenLabs servisu; generisanje može potrošiti kredite.</small>
      <button type="button" onClick={()=>void generate()} className={styles.generate} disabled={!ready || busy || !spokenText.trim() || spokenText.length > MAX_TEXT || code.length < 24}><Sparkles size={18}/>{busy ? "Generišem audio..." : "Generiši glas"}</button>
      {error && <p role="alert" className={styles.error}>{error}</p>}
    </form>
    <div className={styles.result} aria-live="polite">
      <h2><AudioLines size={20}/> Preslušavanje i preuzimanje</h2>
      {audioUrl ? <><p>Poslednji generisani audio · {generatedDescription}</p><audio key={audioUrl} src={audioUrl} controls preload="metadata"/><a className={styles.download} href={audioUrl} download="digital-soul-glas.mp3"><Download size={16}/> Preuzmi MP3</a></> : <p>Audio će se pojaviti ovde nakon uspešnog generisanja.</p>}
    </div>
  </section>;
}
