import Link from "next/link";
import { redirect } from "next/navigation";
import { getAuthenticatedUser } from "@/lib/supabase/server";
import { isStudioOwner } from "@/lib/supabase/owner";
import type { Metadata } from "next";
import { ArrowLeft, AudioWaveform, Mic2, LockKeyhole } from "lucide-react";
import VoiceEditor from "./voice-editor";
import styles from "./voice-lab.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Voice Lab — Digital Soul Studio", robots: { index: false, follow: false } };

export default async function VoiceLab() {
  const user = await getAuthenticatedUser();
  if (!user) redirect("/prijava");
  if (!isStudioOwner(user.id)) redirect("/radni-prostor");
  const accessCode = process.env.STUDIO_OWNER_ACCESS_CODE;
  const voiceConfigured = /^[A-Za-z0-9_-]{8,80}$/.test(process.env.ELEVENLABS_VOICE_ID ?? "");
  const ready = process.env.VERCEL_ENV !== "production" && voiceConfigured && Boolean(process.env.ELEVENLABS_API_KEY && accessCode && accessCode.length >= 24 && accessCode.length <= 256);
  return <main className={styles.page}>
    <header className={styles.header}>
      <Link href="/radni-prostor" className={styles.back}><ArrowLeft size={17}/> Radni prostor</Link>
      <span className={styles.brand}><AudioWaveform size={22}/> Digital Soul Studio</span>
    </header>
    <div className={styles.workspace}>
      <div className={styles.heading}>
        <div className={styles.label}><LockKeyhole size={14}/> PRIVATNI STUDIO</div>
        <h1>Voice Lab</h1>
        <p>Pretvori svoj tekst u naraciju sopstvenim glasom i sačuvaj audio za buduće projekte.</p>
      </div>
      <div className={styles.columns}>
        <VoiceEditor ready={ready}/>
        <aside className={styles.panel}>
          <div className={styles.voiceMark}><Mic2 size={43} strokeWidth={1.2}/></div>
          <h2>Glas Marijane</h2>
          <p>Postojeći ElevenLabs klon glasa</p>
          <dl className={styles.details}>
            <div><dt>Glasovni profil</dt><dd>{voiceConfigured ? "Podešen" : "Nije podešen"}</dd></div>
            <div><dt>Model</dt><dd>Eleven v3 / v4</dd></div>
            <div><dt>Jezik</dt><dd>Srpski</dd></div>
            <div><dt>Format</dt><dd>MP3</dd></div>
            <div><dt>Generisanje</dt><dd>{ready ? "Privatni pristup" : "Zaključano"}</dd></div>
          </dl>
          <p className={styles.note}><LockKeyhole size={15}/> API ključ i Voice ID čuvaju se na serveru. Ovaj glas nije dostupan javnim korisnicima.</p>
        </aside>
      </div>
    </div>
  </main>;
}
