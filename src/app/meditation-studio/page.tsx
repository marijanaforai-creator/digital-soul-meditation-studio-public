import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, AudioWaveform, LockKeyhole } from "lucide-react";
import { getAuthenticatedUser } from "@/lib/supabase/server";
import { isStudioOwner } from "@/lib/supabase/owner";
import { meditationAvailability } from "@/lib/meditation/provider";
import MeditationEditor from "./meditation-editor";
import s from "./studio.module.css";

export const dynamic = "force-dynamic";
export const metadata = {title:"Meditation Studio — Digital Soul Studio",robots:{index:false,follow:false}};

export default async function MeditationStudio(){
  const user=await getAuthenticatedUser();
  if(!user)redirect("/prijava");
  if(!isStudioOwner(user.id))redirect("/radni-prostor");
  return <main className={s.page}>
    <header className={s.header}><Link href="/radni-prostor"><ArrowLeft size={17}/> Radni prostor</Link><span><AudioWaveform size={22}/> Digital Soul Studio</span></header>
    <div className={s.wrap}><div className={s.heading}><div className={s.overline}><LockKeyhole size={14}/> PRIVATNI STUDIO</div><h1>Meditation <em>Studio</em></h1><p>Od prve rečenice do završnog zvuka — napiši, snimi, miksuj i izvezi svoju meditaciju.</p></div>
      <MeditationEditor ready={meditationAvailability()} owner={user.id}/>
    </div>
  </main>;
}
