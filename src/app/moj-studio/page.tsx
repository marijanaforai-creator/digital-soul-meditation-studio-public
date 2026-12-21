import Link from "next/link";
import {redirect} from "next/navigation";
import {ArrowLeft,AudioWaveform,Mic2} from "lucide-react";
import {getAuthenticatedUser} from "@/lib/supabase/server";
import {pilotAvailable,voicePilotAvailable,musicPilotAvailable} from "@/lib/membership/pilot-server";
import {getMembership} from "@/lib/membership/server";
import {customerStorageScope} from "@/lib/membership/catalog";
import MeditationEditor from "../meditation-studio/meditation-editor";
import s from "../meditation-studio/studio.module.css";

export const dynamic="force-dynamic";
export const metadata={title:"Moj Meditation Studio — Digital Soul",robots:{index:false,follow:false}};
export default async function CustomerStudio(){
  const user=await getAuthenticatedUser();
  if(!user)redirect("/prijava");
  const script=pilotAvailable(user.id),voice=voicePilotAvailable(user.id),music=musicPilotAvailable(user.id);
  const pilot=script||voice||music?{credits:(await getMembership(user.id)).credits,script,voice,music}:null;
  return <main className={s.page}>
    <header className={s.header}><Link href="/radni-prostor"><ArrowLeft size={17}/> Radni prostor</Link><Link href="/moj-plan">Moj plan i krediti</Link><span><AudioWaveform size={22}/> Digital Soul Studio</span></header>
    <div className={s.wrap}>
      <div className={s.heading}><div className={s.overline}><Mic2 size={14}/> BESPLATNA BETA</div><h1>Moj Meditation <em>Studio</em></h1><p>Snimi svoj glas, dodaj muziku, obradi zvuk i preuzmi gotovu meditaciju. AI alati za korisnike biće uključeni nakon provere kredita i dozvola.</p></div>
      <MeditationEditor key={user.id} customer pilot={pilot} ready={{script:false,voice:false,music:false}} owner={customerStorageScope(user.id)}/>
    </div>
  </main>;
}
