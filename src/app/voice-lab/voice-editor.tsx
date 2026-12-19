"use client";

import { useEffect, useRef, useState } from "react";
import { AudioLines, Download, LockKeyhole, Sparkles } from "lucide-react";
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

  useEffect(() => () => { if (audioUrl) URL.revokeObjectURL(audioUrl); }, [audioUrl]);

  async function generate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ready || busyRef.current || !text.trim() || text.length > MAX_TEXT || code.length < 24) return;
    busyRef.current = true;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/voice", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-studio-access": code },
        body: JSON.stringify({ text: text.trim() }),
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
    } catch {
      setError("Veza je prekinuta. Proveri stanje u ElevenLabs pre ponavljanja zahteva.");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  return <section className={styles.panel}>
    {!ready && <div className={styles.locked}><LockKeyhole size={19}/><div><strong>Generisanje je trenutno zaključano</strong><p>Potrebno je završiti privatno podešavanje u Vercelu. Možeš da pripremiš tekst dok čekaš.</p></div></div>}
    <form onSubmit={generate} className={styles.form}>
      <div className={styles.textHeading}><label htmlFor="voice-text">Tekst za naraciju</label><button type="button" className={styles.sample} disabled={busy} onClick={() => setText(SAMPLE)}>Ubaci primer</button></div>
      <textarea id="voice-text" placeholder="Upiši ili nalepi tekst svoje meditacije..." value={text} disabled={busy} maxLength={MAX_TEXT} onChange={e => setText(e.target.value)} rows={9} required/>
      <div className={styles.counter}>{text.length} / {MAX_TEXT} znakova</div>
      <label htmlFor="studio-code">Privatni pristupni kod</label>
      <input id="studio-code" type="password" autoComplete="off" value={code} minLength={24} maxLength={256} disabled={!ready || busy} onChange={e => setCode(e.target.value)} placeholder="Tvoj privatni kod studija" required/>
      <small>Kod nije API ključ. Tekst se šalje ElevenLabs servisu; generisanje može potrošiti kredite.</small>
      <button type="submit" className={styles.generate} disabled={!ready || busy || !text.trim() || code.length < 24}><Sparkles size={18}/>{busy ? "Generišem audio..." : "Generiši glas"}</button>
      {error && <p role="alert" className={styles.error}>{error}</p>}
    </form>
    <div className={styles.result} aria-live="polite">
      <h2><AudioLines size={20}/> Preslušavanje i preuzimanje</h2>
      {audioUrl ? <><audio key={audioUrl} src={audioUrl} controls preload="metadata"/><a className={styles.download} href={audioUrl} download="digital-soul-glas.mp3"><Download size={16}/> Preuzmi MP3</a></> : <p>Audio će se pojaviti ovde nakon uspešnog generisanja.</p>}
    </div>
  </section>;
}
