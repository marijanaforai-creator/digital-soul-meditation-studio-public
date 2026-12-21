"use client";
import {Music2} from "lucide-react";
import {saveAsset} from "@/lib/meditation/storage";
import AmbientGenerator from "../meditation-studio/ambient-generator";
import s from "../meditation-studio/studio.module.css";
export default function MusicWorkspace({owner}:{owner:string}){
  async function saveForMeditation(blob:Blob,name:string,seconds:number){
    await saveAsset(owner,{id:crypto.randomUUID(),kind:"music",name,blob,seconds,createdAt:Date.now()});
  }
  return <section className={s.card}>
    <div className={s.cardHead}><span className={s.icon}><Music2 size={21}/></span><div><h2>Kreiraj zvučnu atmosferu</h2><p>Izaberi gotov ambijent ili kombinuj slojeve. Sve se generiše na tvom uređaju.</p></div></div>
    <AmbientGenerator onUse={saveForMeditation} useLabel="Sačuvaj u audio biblioteci"/>
    <div className={s.row}><a href="/moj-studio#audio-library">Otvori moju audio biblioteku</a></div>
    <p className={s.small}>U Meditation Studio izaberi sačuvanu podlogu i uključi ponavljanje do kraja meditacije. Biblioteka je dostupna na ovom uređaju i u ovom pregledaču. Za drugi uređaj preuzmi WAV i učitaj ga u studiju.</p>
  </section>;
}
