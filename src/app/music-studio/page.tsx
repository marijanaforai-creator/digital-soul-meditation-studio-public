import Link from "next/link";
import {redirect} from "next/navigation";
import {ArrowLeft,AudioWaveform,Music2} from "lucide-react";
import {getAuthenticatedUser} from "@/lib/supabase/server";
import {customerStorageScope} from "@/lib/membership/catalog";
import MusicWorkspace from "./music-workspace";
import s from "../meditation-studio/studio.module.css";
export const dynamic="force-dynamic";
export const metadata={title:"Music Studio — Digital Soul",robots:{index:false,follow:false}};
export default async function MusicStudio(){
  const user=await getAuthenticatedUser();
  if(!user)redirect("/prijava");
  return <main className={s.page}>
    <header className={s.header}><Link href="/radni-prostor"><ArrowLeft size={17}/> Radni prostor</Link><Link href="/moj-studio">Meditation Studio</Link><span><AudioWaveform size={22}/> Digital Soul Studio</span></header>
    <div className={s.wrap}>
      <div className={s.heading}><div className={s.overline}><Music2 size={14}/> MUSIC STUDIO</div><h1>Digital Soul <em>Music Generator</em></h1><p>Originalni sintetički ambijenti i zvučne podloge bez spoljnog servisa i bez AI kredita.</p></div>
      <MusicWorkspace owner={customerStorageScope(user.id)}/>
    </div>
  </main>;
}
