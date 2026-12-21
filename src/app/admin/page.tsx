import Link from "next/link";
import {redirect} from "next/navigation";
import {ArrowLeft,AudioWaveform,ShieldCheck} from "lucide-react";
import {getAuthenticatedUser} from "@/lib/supabase/server";
import {isStudioOwner} from "@/lib/supabase/owner";
import {adminAvailable} from "@/lib/membership/admin-server";
import AdminPanel from "./panel";
import s from "../meditation-studio/studio.module.css";
export const dynamic="force-dynamic";
export const metadata={title:"Administracija — Digital Soul",robots:{index:false,follow:false}};
export default async function AdminPage(){
  const user=await getAuthenticatedUser();
  if(!user)redirect("/prijava");
  if(!isStudioOwner(user.id))redirect("/radni-prostor");
  return <main className={s.page}>
    <header className={s.header}><Link href="/radni-prostor"><ArrowLeft size={17}/> Radni prostor</Link><span><AudioWaveform size={22}/> Digital Soul Studio</span></header>
    <div className={s.wrap}>
      <div className={s.heading}><div className={s.overline}><ShieldCheck size={16}/> PRIVATNA ADMINISTRACIJA</div><h1>Korisnici i <em>krediti</em></h1><p>Pregled naloga, testnih paketa, korekcija kredita i istorije promena.</p></div>
      {adminAvailable(user.id)?<AdminPanel/>:<section className={s.card}><h2>Administracija nije dostupna</h2><p>Otvori povezanu probnu verziju studija.</p></section>}
    </div>
  </main>;
}
