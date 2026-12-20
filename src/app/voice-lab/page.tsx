import Link from "next/link";
import { redirect } from "next/navigation";
import { getAuthenticatedUser } from "@/lib/supabase/server";
import { isStudioOwner } from "@/lib/supabase/owner";
import {meditationAvailability} from "@/lib/meditation/provider";
import type { Metadata } from "next";
import { ArrowLeft, AudioWaveform, LockKeyhole } from "lucide-react";
import LabWorkspace from "./lab-workspace";
import styles from "../meditation-studio/studio.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Voice Lab — Digital Soul Studio", robots: { index: false, follow: false } };

export default async function VoiceLab() {
  const user = await getAuthenticatedUser();
  if (!user) redirect("/prijava");
  if (!isStudioOwner(user.id)) redirect("/radni-prostor");
  return <main className={styles.page}>
    <header className={styles.header}>
      <Link href="/radni-prostor"><ArrowLeft size={17}/> Radni prostor</Link>
      <span><AudioWaveform size={22}/> Digital Soul Studio</span>
    </header>
    <div className={styles.wrap}>
      <div className={styles.heading}>
        <div className={styles.overline}><LockKeyhole size={14}/> PRIVATNI STUDIO · SAMO MARIJANA</div>
        <h1>Voice <em>Lab</em></h1>
        <p>Marijanin glas, meditacije i profesionalna audio obrada na jednom mestu.</p>
      </div>
      <LabWorkspace ready={meditationAvailability()} owner={user.id}/>
    </div>
  </main>;
}
